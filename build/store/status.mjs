const repo = "https://github.com/xlch88/YouTubeTweak";
const labels = {
	PUBLISHED: "✅ Live",
	public: "✅ Live",
	READY_FOR_DISTRIBUTION: "✅ Live",
	WAITING_FOR_REVIEW: "Waiting for review",
	"awaiting-review": "Waiting for review",
	PENDING_REVIEW: "Pending",
	IN_REVIEW: "In review",
	STAGED: "Approved",
	NOT_SUBMITTED: "Not submitted",
	NO_MATCHING_REVISION: "Not listed",
	NO_MATCHING_VERSION: "Not listed",
	NOT_LIVE: "Not live yet",
};

function utc(value) {
	return value == null ? "—" : new Date(value).toISOString().slice(0, 16).replace("T", " ");
}

export function statusFiles(release, states, packages, records, readme, detail, now = Date.now()) {
	const tag = release.tag_name;
	const path = "releases/" + tag + ".md";
	const previous = readme.match(/^## Latest · \[(v\d+\.\d+\.\d+)\]/m)?.[1];
	if (readme && (!previous || previous.localeCompare(tag, "en", { numeric: true }) > 0)) throw Error("Unexpected status branch version");
	const rows = [];
	let live = 0;
	for (const [platform, { state, submittedAt, reviewedAt }] of Object.entries(states)) {
		if (state === "UNAVAILABLE") throw Error("Incomplete store status");
		const status =
			platform === "Edge" && state === "PENDING_REVIEW"
				? "Submitted · not live yet"
				: (labels[state] ?? state.replaceAll("_", " ").toLowerCase());
		if (status === "✅ Live") live++;
		const observed = reviewedAt ?? records.get("store-notified/" + tag + "/" + platform)?.created_at;
		const end = observed ? (platform === "Firefox" && reviewedAt ? "" : "≤ ") + utc(observed) : "—";
		const minutes = Math.floor((Date.parse(observed) - Date.parse(submittedAt)) / 60000);
		const duration = minutes >= 0 ? (minutes >= 60 ? Math.floor(minutes / 60) + "h " : "") + (minutes % 60) + "m" : "—";
		rows.push(`| ${platform} | ${status} | ${utc(submittedAt)} | ${end} | ${duration} |`);
	}
	const summary = [
		`**${live}/5 stores live** · Released ${utc(release.published_at)} UTC · [GitHub Release](${repo}/releases/tag/${tag})`,
		"",
		"| Store | Status | Submitted (UTC) | Approved or live by (UTC) | Elapsed to confirmation |",
		"| --- | --- | --- | --- | --- |",
		...rows,
		"",
		"≤ marks the first confirmation available to the monitor. Edge tracks the public listing.",
	];
	const downloads = [];
	for (const [name, file, status, submitted] of [
		["iOS (IPA)", packages.ipa, "Unsigned · self-sign before installing"],
		[
			"macOS (DMG)",
			packages.dmg?.name,
			{ Accepted: "✅ Notarized", "In Progress": "Notarizing" }[packages.dmg?.status] ?? "Notarization failed",
			packages.dmg?.submittedAt,
		],
	]) {
		if (!file) continue;
		const asset = release.assets.find((a) => a.name === file);
		const link = status === "Notarization failed" ? name : `[${name}](${repo}/releases/download/${tag}/${file})`;
		downloads.push(`| ${link} | ${status} | ${utc(asset.created_at)} | ${utc(submitted)} |`);
	}
	if (downloads.length)
		summary.push("", "| Download | Status | Uploaded (UTC) | Notary submission (UTC) |", "| --- | --- | --- | --- |", ...downloads);
	const history = readme.split("## Release history\n")[1] ?? "";
	const index = previous === tag ? history : `\n- [${tag}](${path}) · ${utc(release.published_at).slice(0, 10)}\n` + history.trimStart();
	const root = [
		"# YouTube Tweak · Release status",
		"",
		`## Latest · [${tag}](${path})`,
		"",
		...summary,
		"",
		"## Release history",
		index,
	].join("\n");
	if (root === readme) return {};
	const marker = "## Observations (UTC)";
	const events = detail.split(marker)[1] ?? "\n\n| Observed | Platform | Status |\n| --- | --- | --- |\n";
	const changes = [...rows, ...downloads]
		.filter((row) => !detail.includes(row))
		.map((row) => {
			const [, name, status] = row.split("|");
			return `| ${utc(now)} |${name.replace(/\[([^\]]+)\]\([^)]+\)/, "$1")}|${status}|\n`;
		});
	return {
		"README.md": root,
		[path]: [
			`# YouTube Tweak ${tag}`,
			"",
			"[Latest status](../README.md) · Tracking stops when a newer version is released.",
			"",
			...summary,
			"",
			marker + events + changes.join(""),
		].join("\n"),
	};
}

export async function publishStatus(release, states, packages, records, headers) {
	const branch = "heads/release-status";
	async function api(path, body, optional = false, method = body ? "POST" : "GET") {
		const response = await fetch("https://api.github.com/repos/xlch88/YouTubeTweak/" + path, {
			headers,
			method,
			body: JSON.stringify(body),
			redirect: "error",
			signal: AbortSignal.timeout(20000),
		});
		if (optional && response.status === 404) return;
		if (!response.ok) throw Error(path + " HTTP " + response.status);
		return response.json();
	}
	const head = (await api("git/ref/" + branch, undefined, true))?.object.sha;
	const read = async (path, optional = false) => {
		if (!head) return "";
		const file = await api("contents/" + path + "?ref=" + head, undefined, optional);
		return file ? Buffer.from(file.content, "base64").toString("utf8") : "";
	};
	const readme = await read("README.md");
	const detail = await read("releases/" + release.tag_name + ".md", !readme.includes("[" + release.tag_name + "]"));
	const files = statusFiles(release, states, packages, records, readme, detail);
	if (!files["README.md"]) return console.log("Release status unchanged");
	const tree = await api("git/trees", {
		base_tree: head && (await api("git/commits/" + head)).tree.sha,
		tree: Object.entries(files).map(([path, content]) => ({ path, content, mode: "100644", type: "blob" })),
	});
	const commit = await api("git/commits", {
		message: "Update release status for " + release.tag_name,
		tree: tree.sha,
		parents: head ? [head] : [],
	});
	if (head) await api("git/refs/" + branch, { sha: commit.sha, force: false }, false, "PATCH");
	else await api("git/refs", { ref: "refs/" + branch, sha: commit.sha });
	console.log("Updated release-status", commit.sha);
}
