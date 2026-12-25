import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pkg from "../../package.json" with { type: "json" };

function checkLocale(expected, actual, path) {
	if (typeof expected === "string") {
		if (typeof actual !== "string" || (expected.trim() && !actual.trim())) throw Error("Missing translation: " + path);
	} else if (expected && typeof expected === "object") {
		for (const [key, value] of Object.entries(expected)) checkLocale(value, actual?.[key], path + "." + key);
	}
}

function checkMetadata() {
	const dir = "src/assets/i18n/";
	const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
	const source = JSON.parse(readFileSync(dir + "zh-CN.json", "utf8"));
	const english = JSON.parse(readFileSync(dir + "en-US.json", "utf8"));
	for (const file of files) {
		const data = JSON.parse(readFileSync(dir + file, "utf8"));
		if (JSON.stringify(data).includes("NEED_TRANSLATE")) throw Error(file + " contains NEED_TRANSLATE");
		checkLocale(source, data, file);
		// The fallback locale needs to cover keys introduced in any locale, including keys absent from zh-CN.
		checkLocale(data, english, "en-US.json (from " + file + ")");
	}
	console.log(files.length, "locales checked");
	const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
	const { releases, sources } = JSON.parse(readFileSync("changelog.json", "utf8"));
	const { version, date, changes } = releases[0];
	if ([lock.version, lock.packages[""].version, version].some((v) => v !== pkg.version)) throw Error("Version mismatch");
	for (const [locale, headings] of Object.entries({
		en: { updated: "Updated", added: "Added", fixed: "Fixed" },
		"zh-CN": { updated: "更新", added: "添加", fixed: "修复" },
		ja: { updated: "更新", added: "追加", fixed: "修正" },
	})) {
		const lines = ["[" + version + "] - " + date];
		for (const [group, entries] of Object.entries(changes[locale])) {
			if (!entries.length) continue;
			if (!headings[group]) throw Error("Unknown changelog section " + group);
			lines.push("### " + headings[group], ...entries.map(({ scope, text }) => "- **" + scope + ":** " + text));
		}
		const section = readFileSync(sources[locale], "utf8").split(/^## /m)[1];
		if (
			section
				?.split(/\r?\n/)
				.filter((line) => line.trim())
				.join("\n") !== lines.join("\n")
		)
			throw Error("Latest section differs from changelog.json in " + sources[locale]);
	}
}

export function requirePreflight(runs, sha, baseline) {
	const latest = runs
		.filter(
			(run) =>
				run.head_branch === "main" &&
				run.head_sha === sha &&
				run.event === "workflow_dispatch" &&
				run.display_title === "Preflight against " + baseline,
		)
		.sort((a, b) => b.run_number - a.run_number)[0];
	if (!latest || latest.status !== "completed" || latest.conclusion !== "success")
		throw Error("Successful main preflight required for " + sha + " against " + baseline + " " + (latest?.html_url ?? ""));
	console.log("Verified preflight", latest.html_url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (process.argv[2] === "--gate") {
		const sha = process.argv[3];
		if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("Expected full candidate SHA");
		const api = (path) => JSON.parse(execFileSync("gh", ["api", "repos/xlch88/YouTweak/" + path], { encoding: "utf8" }));
		const baseline = api("releases/latest").tag_name;
		const runs = api(
			"actions/workflows/release-preflight.yml/runs?event=workflow_dispatch&branch=main&head_sha=" + sha + "&per_page=100",
		);
		requirePreflight(runs.workflow_runs, sha, baseline);
	} else checkMetadata();
}
