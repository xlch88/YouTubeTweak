import { createHash, verify } from "node:crypto";
import { crc32, inflateRawSync } from "node:zlib";

// crx3 emits length-delimited protobuf fields and a single RSA proof.
function fields(message: Buffer) {
	let pos = 0;
	function varint() {
		let value = 0;
		for (let shift = 0; shift < 32; shift += 7) {
			const byte = message.readUInt8(pos++);
			value += (byte & 127) * 2 ** shift;
			if (byte < 128) return value;
		}
		throw Error("Invalid CRX3 varint");
	}
	const values: Record<number, Buffer> = {};
	while (pos < message.length) {
		const tag = varint(),
			id = tag >>> 3,
			size = varint();
		if ((tag & 7) !== 2 || values[id] || pos + size > message.length) throw Error("Invalid CRX3 field");
		values[id] = message.subarray(pos, pos + size);
		pos += size;
	}
	return values;
}

function verifyCrx(file: Buffer) {
	if (file.toString("ascii", 0, 4) !== "Cr24" || file.readUInt32LE(4) !== 3) throw Error("Expected a signed CRX3");
	const start = 12 + file.readUInt32LE(8);
	const header = fields(file.subarray(12, start));
	const { 1: key, 2: signature } = fields(header[2]);
	const fingerprint = createHash("sha256").update(key).digest();
	if (
		fingerprint.toString("hex") !== "bdfaef7a05e1e5a1c427b9c1a0418c369ab7ead15ae699d1d19c32e8fae2cb47" ||
		!fields(header[10000])[1].equals(fingerprint.subarray(0, 16))
	)
		throw Error("Unexpected release signing key");
	const size = Buffer.alloc(4);
	size.writeUInt32LE(header[10000].length);
	const zip = file.subarray(start);
	if (
		!verify(
			"sha256",
			Buffer.concat([Buffer.from("CRX3 SignedData\0"), size, header[10000], zip]),
			{ key, format: "der", type: "spki" },
			signature,
		)
	)
		throw Error("Invalid CRX3 signature");
	return zip;
}

export function verifyArtifact(file: Buffer, kind: string, version: string, asset?: { size: number; digest: string; state: string }) {
	if (
		asset &&
		(asset.state !== "uploaded" ||
			asset.size !== file.length ||
			asset.digest !== "sha256:" + createHash("sha256").update(file).digest("hex"))
	)
		throw Error("Release size, state or SHA-256 mismatch: " + kind);
	if (kind === "chrome") file = verifyCrx(file);
	const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
	if (end < 0 || end + 22 + file.readUInt16LE(end + 20) !== file.length || file.readUInt32LE(0) !== 0x04034b50)
		throw Error("Invalid ZIP archive");
	let offset = file.readUInt32LE(end + 16);
	const metadata =
		kind === "sources"
			? "package.json"
			: kind === "ios"
				? "Payload/YouTweak.app/PlugIns/YouTweakExtension.appex/manifest.json"
				: "manifest.json";
	let manifest;
	for (let i = 0; i < file.readUInt16LE(end + 10); i++) {
		if (file.readUInt32LE(offset) !== 0x02014b50) throw Error("Corrupt ZIP directory");
		const length = file.readUInt16LE(offset + 28);
		const name = file.toString("utf8", offset + 46, offset + 46 + length).replaceAll("\\", "/");
		if (name !== "src/assets/public.pem" && /(^|\/)(\.secret|\.env(\.|$)|stores\.json|\.npmrc|[^/]+\.(pem|p8|p12|key)$)/i.test(name))
			throw Error("Sensitive file in " + kind + ": " + name);
		const local = file.readUInt32LE(offset + 42);
		if (
			file.readUInt32LE(local) !== 0x04034b50 ||
			file.toString("utf8", local + 30, local + 30 + file.readUInt16LE(local + 26)).replaceAll("\\", "/") !== name
		)
			throw Error("Invalid ZIP entry");
		const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
		const bytes = file.subarray(start, start + file.readUInt32LE(offset + 20));
		const method = file.readUInt16LE(offset + 10);
		if (method !== 0 && method !== 8) throw Error("Unsupported ZIP method");
		const raw = method === 8 ? inflateRawSync(bytes, { maxOutputLength: 64 * 1024 * 1024 }) : bytes;
		if (crc32(raw) !== file.readUInt32LE(offset + 16) || raw.length !== file.readUInt32LE(offset + 24))
			throw Error("Corrupt entry: " + name);
		if (/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(raw.toString("latin1"))) throw Error("Private key in " + kind + ": " + name);
		if (name === metadata) {
			if (manifest) throw Error("Duplicate " + metadata);
			manifest = JSON.parse(raw.toString());
			if (manifest.version !== version) throw Error("Invalid " + kind + " " + metadata + " or version mismatch");
			if (kind === "chrome") {
				const id = createHash("sha256")
					.update(Buffer.from(manifest.key, "base64"))
					.digest("hex")
					.slice(0, 32)
					.replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
				if (id !== "malfbchbmmlhkjjbepjodfkmnbngckoi") throw Error("Wrong Chrome extension ID");
			}
		}
		offset += 46 + length + file.readUInt16LE(offset + 30) + file.readUInt16LE(offset + 32);
	}
	if (!manifest || offset !== end) throw Error("Invalid ZIP or missing " + metadata);
	return manifest;
}
