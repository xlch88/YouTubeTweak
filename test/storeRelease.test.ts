import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { releaseNotes } from "../build/store/release.ts";
import { verifyArtifact } from "../build/store/artifact.ts";
import pkg from "../package.json" with { type: "json" };

test("Release notes include only the current heading and all three languages", () => {
	const result = releaseNotes(pkg.version);
	assert(result.startsWith("## [" + pkg.version + "] - "));
	assert.equal(result.match(/^## /gm)?.length, 1);
	assert.equal(result.split("\n\n---\n\n").length, 4);
	for (const text of ["https://t.me/YTTweak", "Developer ID", "unsigned IPA", "edge://extensions", "CRX", "Firefox ZIP"])
		assert(result.includes(text));
	assert(!result.includes("archiving only"));
	assert.throws(() => releaseNotes("0.0.0"), /Expected/);
});

function archive(path: string, content: string) {
	const name = Buffer.from(path),
		raw = Buffer.from(content);
	const local = Buffer.alloc(30),
		central = Buffer.alloc(46),
		end = Buffer.alloc(22);
	local.writeUInt32LE(0x04034b50);
	local.writeUInt16LE(name.length, 26);
	central.writeUInt32LE(0x02014b50);
	central.writeUInt32LE(crc32(raw), 16);
	central.writeUInt32LE(raw.length, 20);
	central.writeUInt32LE(raw.length, 24);
	central.writeUInt16LE(name.length, 28);
	end.writeUInt32LE(0x06054b50);
	end.writeUInt16LE(1, 10);
	end.writeUInt32LE(local.length + name.length + raw.length, 16);
	return Buffer.concat([local, name, raw, central, name, end]);
}

test("Check package version, GitHub digest and archive integrity before publishing", () => {
	const zip = archive("manifest.json", '{"version":"4.0.0"}');
	const asset = { size: zip.length, state: "uploaded", digest: "sha256:" + createHash("sha256").update(zip).digest("hex") };
	verifyArtifact(zip, "edge", "4.0.0", asset);
	assert.throws(() => verifyArtifact(zip, "chrome", "4.0.0"), /CRX3/);
	assert.throws(() => verifyArtifact(zip, "edge", "4.0.1"), /version mismatch/);
	assert.throws(() => verifyArtifact(zip, "edge", "4.0.0", { ...asset, digest: "bad" }), /SHA-256/);
	zip[45] ^= 1;
	assert.throws(() => verifyArtifact(zip, "edge", "4.0.0"), /Corrupt/);
});

test("Reject secrets in sources even with harmless file names", () => {
	for (const name of [".secret/stores.json", "path\\AuthKey_test.p8", "dir/.env.local", "credentials.pem"])
		assert.throws(() => verifyArtifact(archive(name, ""), "sources", "4.0.0"), /Sensitive/);
	assert.throws(() => verifyArtifact(archive("notes.txt", "-----BEGIN " + "PRIVATE KEY-----"), "sources", "4.0.0"), /Private key/);
});
