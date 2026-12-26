import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { crc32, inflateRawSync } from "node:zlib";
import { createManifest, devScripts, extensionTarget } from "../build/manifest";
import { createZip } from "../build/zip";

test("ZIP entries are deterministic and readable through the central directory", (t) => {
	mkdirSync(".output", { recursive: true });
	const root = mkdtempSync(".output/zip-test-");
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const files = { "empty.txt": "", "图标.txt": "abc".repeat(500) };
	for (const [name, text] of Object.entries(files)) writeFileSync(root + "/" + name, text);
	const zip = createZip(root, Object.keys(files));
	assert.deepEqual(zip, createZip(root, Object.keys(files).reverse()));
	const end = zip.length - 22;
	assert.equal(zip.readUInt32LE(end), 0x06054b50);
	assert.equal(zip.readUInt16LE(end + 10), 2);
	let pos = zip.readUInt32LE(end + 16);
	assert.equal(pos + zip.readUInt32LE(end + 12), end);
	for (const [name, text] of Object.entries(files)) {
		assert.equal(zip.readUInt32LE(pos), 0x02014b50);
		const local = zip.readUInt32LE(pos + 42);
		assert.equal(zip.readUInt32LE(local), 0x04034b50);
		assert.deepEqual(zip.subarray(local + 4, local + 30), zip.subarray(pos + 6, pos + 32));
		const length = zip.readUInt16LE(pos + 28);
		assert.equal(zip.toString("utf8", pos + 46, pos + 46 + length), name);
		assert.equal(zip.readUInt16LE(pos + 8), name === "empty.txt" ? 0 : 0x0800);
		assert.equal(zip.readUInt16LE(pos + 10), text ? 8 : 0);
		const start = local + 30 + length;
		const data = zip.subarray(start, start + zip.readUInt32LE(pos + 20));
		assert.equal((text ? inflateRawSync(data) : data).toString(), text);
		assert.equal(zip.readUInt32LE(pos + 16), crc32(text));
		pos += 46 + length;
	}
	assert.equal(pos, end);
});

for (const browser of ["chrome", "edge", "firefox", "safari"] as const) {
	test(browser + " release keeps its identity, host scope and startup scripts", () => {
		const target = extensionTarget(browser);
		const manifest = createManifest(target);
		const chromium = browser === "chrome" || browser === "edge";
		assert.equal(manifest.manifest_version, chromium ? 3 : 2);
		assert.equal(target.outDir, ".output/" + browser + (chromium ? "-mv3" : "-mv2"));
		assert.equal(target.branding.isSafari, browser === "safari");
		assert.deepEqual(
			Object.keys(manifest.icons).map(Number),
			browser === "safari" ? [16, 32, 48, 64, 128, 256, 512, 1024] : [16, 32, 48, 64, 128],
		);
		assert.equal(manifest.browser_specific_settings.gecko.id, "youtubetweak@dark495.me");
		if (browser === "edge") assert.equal(manifest.key, undefined);
		else {
			const id = createHash("sha256")
				.update(Buffer.from(manifest.key!, "base64"))
				.digest("hex")
				.slice(0, 32)
				.replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));
			assert.equal(id, "malfbchbmmlhkjjbepjodfkmnbngckoi");
		}
		assert.deepEqual(manifest.permissions, chromium ? ["storage", "fontSettings"] : ["storage", "*://*.youtube.com/*"]);
		assert.equal(manifest.content_security_policy, undefined);
		assert.equal(manifest.commands, undefined);
		assert.deepEqual(
			manifest.background,
			chromium ? { service_worker: "background.js" } : { persistent: false, scripts: ["background.js"] },
		);
		if ("action" in manifest) {
			assert.ok(chromium);
			assert.deepEqual(manifest.host_permissions, ["*://*.youtube.com/*"]);
			assert.deepEqual(manifest.action, { default_popup: "popup.html" });
		} else {
			assert.equal(manifest.browser_action.default_popup, "popup.html");
			assert.equal(manifest.browser_action.default_title, browser === "safari" ? "YouTweak" : undefined);
		}
		const scripts = [...manifest.content_scripts!];
		if (browser === "safari") {
			const loader = scripts.shift()!;
			assert.deepEqual(loader.js, ["metronome.js"]);
			assert.deepEqual(loader.matches, ["https://www.youtube.com/*"]);
			assert.equal(loader.world, "MAIN");
			assert.equal(loader.all_frames, false);
			assert.equal(loader.run_at, "document_start");
			assert.equal(manifest.web_accessible_resources, undefined);
		}
		assert.deepEqual(
			scripts.map((s) => s.world),
			["ISOLATED", "MAIN"],
		);
		assert.deepEqual(scripts[1].js, ["content-scripts/mainWorld.js"]);
		assert.deepEqual(scripts[1].css, ["content-scripts/mainWorld.css"]);
		for (const script of scripts) {
			assert.deepEqual(script.matches, ["*://*.youtube.com/*"]);
			assert.deepEqual(script.exclude_matches, ["*://*.youtube.com/live_chat*"]);
			assert.equal(script.all_frames, true);
			assert.equal(script.run_at, "document_start");
		}
	});
}

test("development uses one registration per world, with no tabs permission", () => {
	const origin = "http://localhost:3000";
	const dev = createManifest(extensionTarget("chrome", true), origin);
	assert.equal(dev.content_scripts, undefined);
	assert.ok(dev.permissions.includes("scripting"));
	assert.ok(!dev.permissions.includes("tabs"));
	const release = createManifest(extensionTarget("chrome")).content_scripts!;
	assert.equal(devScripts.length, release.length);
	for (const [i, script] of devScripts.entries()) {
		assert.deepEqual(script.js, release[i].js);
		assert.deepEqual(script.matches, release[i].matches);
		assert.deepEqual(script.excludeMatches, release[i].exclude_matches);
		assert.equal(script.world, release[i].world);
		assert.equal(script.runAt, release[i].run_at);
		assert.equal(script.allFrames, release[i].all_frames);
	}
	for (const browser of ["firefox", "safari"] as const) {
		const mv2 = createManifest(extensionTarget(browser, true), origin);
		assert.equal(mv2.background.persistent, browser === "firefox");
		assert.equal(mv2.content_scripts?.length, browser === "safari" ? 3 : 2);
		assert.equal(mv2.content_scripts?.[1].css, undefined);
		assert.ok(!mv2.permissions.includes("scripting"));
		assert.ok(!mv2.permissions.includes("tabs"));
	}
});
