import assert from "node:assert/strict";
import { test } from "node:test";
const { manifestDiff, reviewDigest } = await import(new URL("../build/store/permissions.mjs", import.meta.url).href);
const { requirePreflight } = await import(new URL("../build/store/preflight.mjs", import.meta.url).href);

test("Manifest review ignores ordering and bundle names but retains scope and permission changes", () => {
	const before = { manifest_version: 3, permissions: ["storage", "tabs"], content_scripts: [{ matches: ["a", "b"], js: ["old.js"] }] };
	const after = { manifest_version: 3, permissions: ["tabs", "storage"], content_scripts: [{ matches: ["b", "a"], js: ["new.js"] }] };
	assert.deepEqual(manifestDiff(before, after), []);
	const changes = manifestDiff(before, {
		...after,
		permissions: ["fontSettings", "storage"],
		host_permissions: ["<all_urls>"],
		optional_permissions: ["downloads"],
		optional_host_permissions: ["https://example.com/*"],
		content_scripts: [{ matches: ["a", "b"], exclude_matches: ["a"] }],
	});
	for (const value of [
		'- permissions "tabs"',
		'+ permissions "fontSettings"',
		'+ host_permissions "<all_urls>"',
		'+ optional_permissions "downloads"',
		'+ optional_host_permissions "https://example.com/*"',
	])
		assert(changes.includes(value));
	assert.match(changes.join("\n"), /exclude_matches/);
	const mv2 = { manifest_version: 2, permissions: ["*://*.youtube.com/*"] };
	assert.deepEqual(manifestDiff(mv2, { manifest_version: 2 }), ['- permissions "*://*.youtube.com/*"']);
});

test("Permission review binds resource scopes, commit and baseline", () => {
	const before = {
		manifest_version: 3,
		web_accessible_resources: [
			{ matches: ["a"], resources: ["1"] },
			{ matches: ["b"], resources: ["2"] },
		],
	};
	const changes = manifestDiff(before, {
		manifest_version: 3,
		web_accessible_resources: [
			{ matches: ["a"], resources: ["2"] },
			{ matches: ["b"], resources: ["1"] },
		],
	});
	assert.equal(changes.length, 4);
	const digest = reviewDigest({ chrome: changes }, "v1", "sha");
	assert.equal(reviewDigest({ chrome: [] }, "v1", "sha"), "");
	assert.notEqual(digest, reviewDigest({ chrome: changes }, "v2", "sha"));
	assert.notEqual(digest, reviewDigest({ chrome: changes }, "v1", "new"));
	assert.notEqual(digest, reviewDigest({ chrome: changes.slice(1) }, "v1", "sha"));
});

test("Only the latest completed main preflight for the exact commit and baseline can authorize a tag", () => {
	const run = {
		head_branch: "main",
		head_sha: "sha",
		event: "workflow_dispatch",
		display_title: "Preflight against v1",
		run_number: 1,
		status: "completed",
		conclusion: "success",
		html_url: "test",
	};
	requirePreflight([run], "sha", "v1");
	for (const patch of [
		{ head_branch: "other" },
		{ head_sha: "old" },
		{ display_title: "Replay against v1" },
		{ display_title: "Preflight against v0" },
		{ event: "push" },
	])
		assert.throws(() => requirePreflight([{ ...run, ...patch }], "sha", "v1"));
	for (const patch of [{ status: "in_progress" }, { conclusion: "failure" }])
		assert.throws(() => requirePreflight([run, { ...run, ...patch, run_number: 2 }], "sha", "v1"));
});
