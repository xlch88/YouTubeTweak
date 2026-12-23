import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { verifyArtifact } from "./artifact.ts";

const targets = {
	chrome: ["chrome-mv3", "chrome.crx"],
	edge: ["edge-mv3", "edge.zip"],
	firefox: ["firefox-mv2", "firefox.zip"],
	safari: ["safari-mv2", "ios-unsigned.ipa"],
};

// Match patterns within a rule are sets. Keep each rule intact so moving a
// resource or changing its exclusions cannot disappear in a flattened union.
function canonical(value) {
	if (Array.isArray(value)) return [...new Set(value.map(canonical))].sort();
	if (value && typeof value === "object")
		return Object.fromEntries(
			Object.keys(value)
				.sort()
				.map((key) => [key, canonical(value[key])]),
		);
	return value;
}

function permissions(manifest) {
	if (![2, 3].includes(manifest.manifest_version)) throw Error("Unsupported manifest version");
	const fields = {
		manifest_version: manifest.manifest_version,
		permissions: manifest.permissions ?? [],
		optional_permissions: manifest.optional_permissions ?? [],
		host_permissions: manifest.host_permissions ?? [],
		optional_host_permissions: manifest.optional_host_permissions ?? [],
		content_scripts: (manifest.content_scripts ?? []).map(({ js, css, ...scope }) => scope),
		web_accessible_resources: manifest.web_accessible_resources ?? [],
		content_security_policy: manifest.content_security_policy,
		externally_connectable: manifest.externally_connectable,
	};
	return Object.fromEntries(
		Object.entries(fields).map(([key, value]) => {
			const items = value == null ? [] : Array.isArray(value) ? value : [value];
			return [key, [...new Set(items.map((item) => JSON.stringify(canonical(item))))].sort()];
		}),
	);
}

export function manifestDiff(before, after) {
	const old = permissions(before);
	const changes = [];
	for (const [field, values] of Object.entries(permissions(after))) {
		for (const item of old[field]) if (!values.includes(item)) changes.push("- " + field + " " + item);
		for (const item of values) if (!old[field].includes(item)) changes.push("+ " + field + " " + item);
	}
	return changes;
}

export function auditPermissions(directory, output, version, baseline) {
	const release = JSON.parse(readFileSync(join(directory, "release.json"), "utf8"));
	if (release.isDraft !== false || release.isPrerelease !== false || release.tagName !== baseline)
		throw Error("Expected the published stable release " + baseline);
	const report = {};
	for (const [browser, [folder, suffix]] of Object.entries(targets)) {
		const name = baseline.slice(1) + "-" + suffix;
		const assets = release.assets.filter((asset) => asset.name === "youtweak-" + name || asset.name === "youtube-tweak-" + name);
		if (assets.length !== 1) throw Error("Missing or duplicate baseline asset: " + name);
		const before = verifyArtifact(readFileSync(join(directory, assets[0].name)), suffix.split(/[.-]/)[0], baseline.slice(1), assets[0]);
		const after = JSON.parse(readFileSync(join(output, folder, "manifest.json"), "utf8"));
		if (after.version !== version) throw Error("Unexpected candidate version for " + browser);
		report[browser] = manifestDiff(before, after);
	}
	return report;
}

export function reviewDigest(report, baseline, sha) {
	if (!Object.values(report).some((changes) => changes.length)) return "";
	return createHash("sha256").update(JSON.stringify({ baseline, sha, report })).digest("hex");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [, , directory, baseline] = process.argv;
	const { version } = JSON.parse(readFileSync("package.json", "utf8"));
	const report = auditPermissions(directory, ".output", version, baseline);
	const sha = process.env.GITHUB_SHA;
	const digest = reviewDigest(report, baseline, sha);
	const lines = ["## Manifest review · " + baseline + " → v" + version, "", "Commit " + sha];
	for (const [browser, changes] of Object.entries(report)) {
		lines.push("", "### " + browser, "", "~~~diff", ...(changes.length ? changes : ["No changes"]), "~~~");
	}
	if (digest)
		lines.push(
			"",
			"Review store permission justifications, host access and privacy disclosures before approving.",
			"",
			"Review digest: " + digest,
		);
	const summary = lines.join("\n") + "\n";
	console.log(summary);
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
	if (process.env.REPLAY !== "true" && digest !== (process.env.REVIEWED_DIFF || "").trim())
		throw Error("Review the report with the release owner and rerun with the matching reviewed_diff.");
}
