import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { appleMetadata } from "../build/apple-metadata";
import { version } from "../package.json";

test("Apple builds share the package version and use the workflow's build number", () => {
	const local = appleMetadata("unknown", "https://example.org");
	const cloud = appleMetadata("abcdef0", "https://example.org", "9382");
	assert.equal(local.MARKETING_VERSION, version.replace(/^(\d+\.\d+\.\d+)\.(\d+)$/, "$1$2"));
	assert.equal(cloud.MARKETING_VERSION, local.MARKETING_VERSION);
	assert.equal(cloud.CURRENT_PROJECT_VERSION, "9382");
	assert.equal(cloud.YTTWEAK_COMMIT_URL, "https://example.org/commit/abcdef0");
	assert.equal(local.YTTWEAK_COMMIT_URL, "https://example.org");
	for (const invalid of ["", "0", "-1", "1\nBAD = YES", "3.0.0"])
		assert.throws(() => appleMetadata("abcdef0", "", invalid), /build number/);
});

test("both Apple targets inherit version and build settings from the project", () => {
	const project = readFileSync("apple-app/YouTweakExtension.xcodeproj/project.pbxproj", "utf8");
	assert.equal(project.match(/baseConfigurationReference = \w+ \/\* Build\.xcconfig \*\//g)?.length, 2);
	assert.doesNotMatch(project, /\b(MARKETING_VERSION|CURRENT_PROJECT_VERSION|CONFIGURATION_BUILD_DIR|DSTROOT) =/);
	for (const target of ["YouTweak", "YouTweakExtension"]) {
		const plist = readFileSync("apple-app/" + target + "/Info.plist", "utf8");
		assert.match(plist, /<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
		assert.match(plist, /<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);
	}
});
