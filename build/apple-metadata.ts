import { version } from "../package.json";

export function appleMetadata(commit: string, repository: string, cloudBuild?: string) {
	const match = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(version);
	if (!match) throw Error("Invalid Apple package version: " + version);
	const [, major, minor, patch, revision = ""] = match;
	// Keep the existing local numbering convention for four-component extension versions.
	const build = cloudBuild ?? String(+major * 1000 + +minor * 100 + +patch * 10 + Number(revision));
	if (!/^[1-9]\d*$/.test(build)) throw Error("Invalid Apple build number: " + build);
	return {
		MARKETING_VERSION: major + "." + minor + "." + patch + revision,
		CURRENT_PROJECT_VERSION: build,
		YTTWEAK_BUILD_DATE:
			new Intl.DateTimeFormat("sv-SE", {
				timeZone: "Asia/Shanghai",
				dateStyle: "short",
				timeStyle: "medium",
				hour12: false,
			}).format(new Date()) + " +08:00",
		YTTWEAK_COMMIT_ID: commit,
		YTTWEAK_COMMIT_URL: commit === "unknown" ? repository : repository + "/commit/" + commit,
	};
}
