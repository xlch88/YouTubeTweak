import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createManifest, devScripts, extensionTarget } from "../build/manifest";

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
		const scripts = manifest.content_scripts!;
		assert.deepEqual(
			scripts.map((s) => s.world),
			["ISOLATED", "MAIN"],
		);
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
		assert.equal(mv2.content_scripts?.length, 2);
		assert.equal(mv2.content_scripts?.[1].css, undefined);
		assert.ok(!mv2.permissions.includes("scripting"));
		assert.ok(!mv2.permissions.includes("tabs"));
	}
});
