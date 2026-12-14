import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const password = process.env.DEVELOPER_ID_P12_PASSWORD;
const version = process.argv[2];
const mode = process.argv[3];
if (!password || !/^\d+\.\d+\.\d+$/.test(version) || !["save", "restore"].includes(mode))
	throw Error("Expected version, password and save/restore");
const file = ".output/apple-" + version + "/YouTweak.dmg";
const backup = ".output/YouTweak-" + version + ".dmg.enc";
const key = hkdfSync("sha256", password, version, "YouTweak notary checkpoint", 32);
if (mode === "save") {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	await writeFile(backup, Buffer.concat([iv, cipher.update(await readFile(file)), cipher.final(), cipher.getAuthTag()]), { flag: "wx" });
} else {
	const bytes = await readFile(backup);
	const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
	cipher.setAuthTag(bytes.subarray(-16));
	await writeFile(file, Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]), { flag: "wx" });
}
