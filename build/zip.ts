import { readFileSync } from "node:fs";
import { crc32, deflateRawSync } from "node:zlib";

// Deterministic ZIP32 for extension builds. Leave timestamps and optional fields zeroed.
export function createZip(root: string, files: string[]) {
	if (files.length >= 0xffff) throw Error("Too many files for ZIP32");
	const entries: Buffer[] = [];
	const directory: Buffer[] = [];
	let offset = 0;
	let directorySize = 0;

	for (const file of files.toSorted()) {
		const name = Buffer.from(file);
		const data = readFileSync(root + "/" + file);
		const deflated = deflateRawSync(data, { level: 9 });
		const store = deflated.length >= data.length;
		const payload = store ? data : deflated;

		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4); // ZIP 2.0
		if (name.length !== file.length) local.writeUInt16LE(0x0800, 6); // UTF-8
		local.writeUInt16LE(store ? 0 : 8, 8);
		local.writeUInt32LE(crc32(data), 14);
		local.writeUInt32LE(payload.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(name.length, 26);
		entries.push(local, name, payload);

		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		// The version needed through the extra field length are identical in both headers.
		local.copy(central, 6, 4, 30);
		central.writeUInt32LE(offset, 42);
		directory.push(central, name);
		offset += local.length + name.length + payload.length;
		directorySize += central.length + name.length;
	}

	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(directorySize, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...entries, ...directory, end]);
}
