import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { join, basename } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { releaseClient } from "./apple-release.mjs";
import { downloadExport } from "./apple-download.mjs";
import { notarize } from "./apple-notary.mjs";

export function matchingAsset(assets, name, digest) {
	const matches = assets.filter((a) => a.name === name);
	if (!matches.length) return false;
	if (matches.length !== 1 || matches[0].state !== "uploaded" || matches[0].digest !== "sha256:" + digest)
		throw Error("Conflicting or incomplete Release asset: " + name);
	return true;
}

export async function publishAsset({ file, digest, list, upload, wait = delay }) {
	const name = basename(file);
	for (let attempt = 0; attempt < 4; attempt++) {
		if (attempt) await wait(2000 * 2 ** (attempt - 1));
		if (matchingAsset(await list(), name, digest)) return;
		if (attempt === 3) throw Error("Upload not confirmed: " + name);
		try {
			await upload(file);
		} catch {
			console.warn("Checking Release before retrying", name);
		}
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const env = process.env;
	const { version } = JSON.parse(readFileSync("package.json", "utf8"));
	const tag = "v" + version;
	const platform = process.argv[2];
	const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
	const sha = git("rev-parse", "HEAD");
	if (
		env.GITHUB_ACTIONS !== "true" ||
		env.GITHUB_REPOSITORY !== "xlch88/YouTubeTweak" ||
		env.GITHUB_REF !== "refs/tags/" + tag ||
		!/^v\d+\.\d+\.\d+$/.test(tag) ||
		git("rev-list", "-n", "1", tag) !== sha ||
		!["iOS", "macOS"].includes(platform)
	)
		throw Error("Unexpected release ref or platform");
	git("merge-base", "--is-ancestor", sha, "origin/main");
	const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
	const list = () => {
		const release = JSON.parse(gh("release", "view", tag, "--json", "assets,tagName,isDraft,isPrerelease,publishedAt"));
		if (release.tagName !== tag || release.isDraft || release.isPrerelease || !release.publishedAt)
			throw Error("Expected published stable release");
		return release.assets;
	};
	list();
	const api = await releaseClient(platform === "macOS");
	// Do not pass Apple signing material to Python, gh or curl.
	delete env.ASC_PRIVATE_KEY_BASE64;
	const directory = mkdtempSync(join(env.RUNNER_TEMP, "apple-"));
	const build = await downloadExport(api, tag, sha, directory, platform, env.RECOVERY_RUN);
	console.log(tag, sha, "Xcode Cloud #" + build, platform);
	execFileSync("python3", ["-B", "build/store/apple-package.py", directory, version, String(build), platform, sha], { stdio: "inherit" });
	const name = "youtube-tweak-" + version + (platform === "macOS" ? "-macos.dmg" : "-ios-unsigned.ipa");
	const file = join(directory, name);
	const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
	console.log(name, digest);
	const exists = matchingAsset(list(), name, digest);
	if (platform === "macOS") {
		const repo = "repos/" + env.GITHUB_REPOSITORY;
		const context = "store-notary/" + tag;
		const { statuses, total_count } = JSON.parse(gh("api", repo + "/commits/" + sha + "/status?per_page=100"));
		if (total_count > statuses.length) throw Error("Incomplete notary status history");
		const receipt = statuses.find((s) => s.context === context);
		if (receipt && (!receipt.description || !["pending", "success"].includes(receipt.state))) throw Error("Unexpected notary receipt");
		const previous = receipt?.state === "success" ? receipt.description : undefined;
		if (exists && !previous) throw Error("Existing DMG lacks a notarization receipt");
		const id = await notarize({
			api,
			file,
			digest,
			tag,
			previous,
			pending: receipt?.state === "pending" ? receipt.description : undefined,
			retryDigest: env.GITHUB_EVENT_NAME === "workflow_dispatch" && env.GITHUB_RUN_ATTEMPT === "1" ? env.RETRY_DIGEST : undefined,
			record(state, description) {
				gh(
					"api",
					repo + "/statuses/" + sha,
					"-X",
					"POST",
					"--silent",
					"-f",
					"state=" + state,
					"-f",
					"context=" + context,
					"-f",
					"description=" + description,
				);
			},
		});
		console.log("Notary submission", id);
	}
	if (!exists) await publishAsset({ file, digest, list, upload: (path) => gh("release", "upload", tag, path) });
	console.log("Verified Release asset", name);
}
