import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findCloudRun, releaseClient } from "./apple-release.mjs";

export async function downloadExports(api, tag, sha, directory) {
	const run = await findCloudRun(api, tag, sha);
	if (
		!run ||
		run.attributes.executionProgress !== "COMPLETE" ||
		run.attributes.completionStatus !== "SUCCEEDED" ||
		!Number.isSafeInteger(run.attributes.number)
	)
		throw Error("No successful matching Xcode Cloud build");
	const actions = await api("/ciBuildRuns/" + run.id + "/actions");
	for (const platform of ["iOS", "macOS"]) {
		const matches = actions.data.filter(
			(a) => a.attributes.name === "Archive - " + platform && a.attributes.completionStatus === "SUCCEEDED",
		);
		if (matches.length !== 1) throw Error("Expected one successful archive for " + platform);
		const artifacts = await api("/ciBuildActions/" + matches[0].id + "/artifacts");
		const exports = artifacts.data
			.map((a) => a.attributes)
			.filter((a) =>
				platform === "iOS"
					? a.fileType === "ARCHIVE_EXPORT" && a.fileName.endsWith(" " + tag.slice(1) + " app-store.zip")
					: a.fileType === "ARCHIVE" && a.fileName.endsWith(".xcarchive.zip"),
			);
		if (exports.length !== 1) throw Error("Missing or ambiguous Xcode Cloud export for " + platform);
		const { downloadUrl, fileSize } = exports[0];
		const url = new URL(downloadUrl);
		if (url.protocol !== "https:" || !url.hostname.endsWith(".icloud-content.com")) throw Error("Unexpected Apple download host");
		// Never send the App Store Connect JWT to the storage service or log the signed URL.
		const response = await fetch(url, { signal: AbortSignal.timeout(120000) }).catch(() => {
			throw Error("Apple download failed for " + platform);
		});
		if (!response.ok) throw Error(platform + " download failed: HTTP " + response.status);
		const data = Buffer.from(await response.arrayBuffer());
		if (data.length !== fileSize || data.readUInt32LE() !== 0x04034b50) throw Error("Invalid archive for " + platform);
		await writeFile(directory + (platform === "iOS" ? "/ios.zip" : "/mac.zip"), data, { flag: "wx" });
	}
	return run.attributes.number;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const { version } = JSON.parse(await readFile("package.json", "utf8"));
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Expected stable version");
	const tag = "v" + version;
	const sha = execFileSync("git", ["rev-list", "-n", "1", tag], { encoding: "utf8" }).trim();
	const env = process.env;
	if (
		env.GITHUB_ACTIONS &&
		(env.GITHUB_REF !== "refs/tags/" + tag ||
			env.GITHUB_REPOSITORY !== "xlch88/YouTubeTweak" ||
			execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() !== sha)
	)
		throw Error("Unexpected release ref");
	const api = await releaseClient();
	await mkdir(".output", { recursive: true });
	const base = ".output/apple-" + version;
	const directory = env.GITHUB_ACTIONS ? base : await mkdtemp(base + "-");
	if (env.GITHUB_ACTIONS) await mkdir(directory);
	const build = await downloadExports(api, tag, sha, directory);
	console.log(tag, sha, "Xcode Cloud #" + build);
	execFileSync(process.platform === "win32" ? "python" : "python3", ["build/store/apple-package.py", directory, version, String(build)], {
		stdio: "inherit",
	});
}
