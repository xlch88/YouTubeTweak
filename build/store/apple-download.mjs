import { setTimeout as delay } from "node:timers/promises";
import { writeFile } from "node:fs/promises";
import { findCloudRun } from "./apple-release.mjs";

export async function downloadExport(api, tag, sha, directory, platform, recoveryId, wait = delay) {
	let run;
	if (recoveryId) {
		if (platform !== "macOS" || !/^[0-9a-f-]{36}$/i.test(recoveryId)) throw Error("Invalid recovery run");
		const { data, included } = await api("/ciBuildRuns/" + recoveryId + "?include=sourceBranchOrTag,workflow,product");
		if (
			data.id.toLowerCase() !== recoveryId.toLowerCase() ||
			data.attributes.sourceCommit?.commitSha !== sha ||
			data.attributes.isPullRequestBuild ||
			!included.some((i) => i.type === "ciProducts" && i.id.toUpperCase() === "66C3EF87-5039-4A5E-B706-B5FCFFF1E58E") ||
			!included.some((i) => i.type === "ciWorkflows" && i.id.toLowerCase() === "8114b8ca-11c6-4ce6-a567-a60889ac7e37") ||
			!included.some((i) => i.type === "scmGitReferences" && i.attributes.canonicalName === "refs/tags/" + tag)
		)
			throw Error("Expected DMG Recovery for the same product, tag and commit");
		run = data;
	} else run = await findCloudRun(api, tag, sha);
	if (
		!run ||
		run.attributes.executionProgress !== "COMPLETE" ||
		run.attributes.completionStatus !== "SUCCEEDED" ||
		!Number.isSafeInteger(run.attributes.number)
	)
		throw Error("No successful matching Xcode Cloud build");
	const actions = await api("/ciBuildRuns/" + run.id + "/actions");
	const matches = actions.data.filter(
		(a) =>
			a.attributes.actionType === "ARCHIVE" &&
			a.attributes.name === "Archive - " + platform &&
			a.attributes.completionStatus === "SUCCEEDED",
	);
	if (matches.length !== 1) throw Error("Expected one successful archive for " + platform);
	for (let attempt = 0; attempt < 4; attempt++) {
		if (attempt) await wait(3000 * 2 ** (attempt - 1));
		const artifacts = await api("/ciBuildActions/" + matches[0].id + "/artifacts");
		const exports = artifacts.data
			.map((a) => a.attributes)
			.filter((a) =>
				platform === "iOS"
					? a.fileType === "ARCHIVE_EXPORT" && a.fileName.endsWith(" " + tag.slice(1) + " app-store.zip")
					: a.fileType === "ARCHIVE" && a.fileName.endsWith(".xcarchive.zip"),
			);
		if (!exports.length && attempt < 3) continue;
		if (exports.length !== 1) throw Error("Missing or ambiguous Xcode Cloud export for " + platform);
		const { downloadUrl, fileSize } = exports[0];
		const url = new URL(downloadUrl);
		if (url.protocol !== "https:" || !url.hostname.endsWith(".icloud-content.com")) throw Error("Unexpected Apple download host");
		// Refresh signed URLs on retries. Do not log them or forward the Apple JWT.
		const data = await fetch(url, { signal: AbortSignal.timeout(120000), redirect: "error" })
			.then(async (res) => (res.ok ? Buffer.from(await res.arrayBuffer()) : null))
			.catch(() => null);
		if (!data || data.length !== fileSize || data.length < 4 || data.readUInt32LE() !== 0x04034b50) continue;
		await writeFile(directory + (platform === "iOS" ? "/ios.zip" : "/mac.zip"), data, { flag: "wx" });
		return run.attributes.number;
	}
	throw Error("Failed to download a complete " + platform + " archive after 4 attempts");
}
