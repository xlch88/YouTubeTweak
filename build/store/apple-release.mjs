import { createPrivateKey } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { appId, app, appleClient } from "./apple-api.mjs";

const workflow = "/ciWorkflows/A4654F82-5DF6-45A5-89C0-B44C83E2D8BC";
const platforms = ["IOS", "MAC_OS"];
const submitted = new Set([
	"WAITING_FOR_REVIEW",
	"IN_REVIEW",
	"ACCEPTED",
	"PENDING_APPLE_RELEASE",
	"PROCESSING_FOR_DISTRIBUTION",
	"READY_FOR_DISTRIBUTION",
	"REPLACED_WITH_NEW_VERSION",
]);

export function checkNotes(version, tag, release, locales) {
	if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag) || tag !== "v" + version || release.version !== version)
		throw Error("Check release tag, package version and Apple notes version");
	const { notes } = release;
	if (Object.keys(notes).length !== locales.length || new Set(Object.values(notes)).size !== locales.length)
		throw Error("Unexpected or duplicate Apple release notes");
	for (const locale of locales) {
		const text = notes[locale];
		if (typeof text !== "string" || !text.trim() || text.length > 4000 || /youtube|NEED_TRANSLATE/i.test(text))
			throw Error("Invalid Apple notes: " + locale);
	}
}

export async function findBuilds(api, tag, sha, version) {
	const runs = await api(workflow + "/buildRuns?include=sourceBranchOrTag&sort=-number&limit=100");
	const matches = runs.data.filter(
		(r) =>
			r.attributes.sourceCommit?.commitSha === sha &&
			!r.attributes.isPullRequestBuild &&
			runs.included?.some(
				(ref) => ref.id === r.relationships.sourceBranchOrTag.data?.id && ref.attributes.canonicalName === "refs/tags/" + tag,
			),
	);
	if (!matches.length) return;
	if (matches.length !== 1) throw Error("Ambiguous Xcode Cloud runs for " + tag);
	const run = matches[0].attributes;
	if (run.executionProgress !== "COMPLETE") return;
	if (run.completionStatus !== "SUCCEEDED" || !Number.isSafeInteger(run.number))
		throw Error("Xcode Cloud failed: " + run.completionStatus);
	const result = await api("/builds?filter[app]=" + appId + "&filter[version]=" + run.number + "&include=preReleaseVersion&limit=20");
	const builds = {};
	for (const build of result.data) {
		const info = result.included?.find((i) => i.id === build.relationships.preReleaseVersion.data?.id)?.attributes;
		const a = build.attributes;
		if (
			!info ||
			!platforms.includes(info.platform) ||
			info.version !== version ||
			a.version !== String(run.number) ||
			builds[info.platform]
		)
			throw Error("Ambiguous or mismatched Apple build");
		if (a.processingState === "PROCESSING") return;
		if (a.processingState !== "VALID" || a.expired || a.usesNonExemptEncryption !== false)
			throw Error(info.platform + " build invalid or export compliance requires attention");
		builds[info.platform] = build;
	}
	if (platforms.every((p) => builds[p])) return builds;
}

export async function plansFor(api, version) {
	const versions = await api(app + "/appStoreVersions?include=build&limit=100");
	const plans = [];
	for (const platform of platforms) {
		const rows = versions.data.filter((v) => v.attributes.platform === platform);
		const matches = rows.filter((v) => v.attributes.versionString === version);
		if (matches.length > 1) throw Error(platform + " duplicate versions");
		const current = matches[0];
		const state = current?.attributes.appVersionState;
		console.log(platform, version, state ?? "NEW");
		if (submitted.has(state)) continue;
		if (current && !["PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW"].includes(state))
			throw Error(platform + " requires manual review: " + state);
		const live = rows.find((v) => v.attributes.appVersionState === "READY_FOR_DISTRIBUTION");
		if (
			!live ||
			version.localeCompare(live.attributes.versionString, "en", { numeric: true }) <= 0 ||
			rows.some(
				(v) => v !== current && !["READY_FOR_DISTRIBUTION", "REPLACED_WITH_NEW_VERSION"].includes(v.attributes.appVersionState),
			)
		)
			throw Error(platform + " has a conflicting version");
		plans.push({ platform, current, copyright: live.attributes.copyright });
	}
	if (!plans.length) return plans;
	const reviews = await api(app + "/reviewSubmissions?include=items,appStoreVersionForReview&limit=100");
	for (const plan of plans) {
		const active = reviews.data.filter((r) => r.attributes.platform === plan.platform && r.attributes.state !== "COMPLETE");
		if (!active.length) continue;
		const [draft] = active;
		const count = draft.relationships.items.data.length;
		if (
			active.length !== 1 ||
			draft.attributes.state !== "READY_FOR_REVIEW" ||
			count > 1 ||
			(count && (!plan.current || draft.relationships.appStoreVersionForReview.data?.id !== plan.current.id))
		)
			throw Error(plan.platform + " has an unrelated review submission");
		plan.draft = draft;
	}
	return plans;
}

export async function submit(api, plans, builds, { version, notes }) {
	// Check both platforms before changing either one.
	for (const { platform, current } of plans) {
		const bound = current?.relationships.build.data?.id;
		if (bound && bound !== builds[platform].id) throw Error(platform + " already has a different build");
	}
	for (const plan of plans) {
		const { platform, current, copyright } = plan;
		const build = { type: "builds", id: builds[platform].id };
		const relationships = { build: { data: build } };
		const attributes = { releaseType: "AFTER_APPROVAL" };
		let target = current;
		if (!target) {
			target = (
				await api("/appStoreVersions", "POST", {
					type: "appStoreVersions",
					attributes: { ...attributes, platform, versionString: version, copyright },
					relationships: { ...relationships, app: { data: { type: "apps", id: appId } } },
				})
			).data;
		} else if (!current.relationships.build.data || current.attributes.releaseType !== attributes.releaseType) {
			await api("/appStoreVersions/" + current.id, "PATCH", { type: "appStoreVersions", id: current.id, attributes, relationships });
		}
		const path = "/appStoreVersions/" + target.id;
		const listing = await api(path + "/appStoreVersionLocalizations?limit=100");
		if (
			listing.data.length !== Object.keys(notes).length ||
			!listing.data.some((l) => l.attributes.locale === "en-US") ||
			listing.data.some(
				(l) => !Object.hasOwn(notes, l.attributes.locale) || !l.attributes.description?.trim() || !l.attributes.supportUrl,
			)
		)
			throw Error(platform + " check inherited localizations");
		for (const loc of listing.data) {
			const whatsNew = notes[loc.attributes.locale];
			if (loc.attributes.whatsNew === whatsNew) continue;
			const saved = await api("/appStoreVersionLocalizations/" + loc.id, "PATCH", {
				type: loc.type,
				id: loc.id,
				attributes: { whatsNew },
			});
			if (saved.data.attributes.whatsNew !== whatsNew) throw Error("Failed to verify " + loc.attributes.locale);
		}
		const check = (await api(path + "?include=build")).data;
		if (
			check.relationships.build.data?.id !== build.id ||
			check.attributes.releaseType !== "AFTER_APPROVAL" ||
			check.attributes.versionString !== version ||
			check.attributes.platform !== platform
		)
			throw Error("Version verification failed: " + platform);
		plan.target = target;
	}
	for (const plan of plans) {
		const { platform, target } = plan;
		const draft =
			plan.draft ??
			(
				await api("/reviewSubmissions", "POST", {
					type: "reviewSubmissions",
					attributes: { platform },
					relationships: { app: { data: { type: "apps", id: appId } } },
				})
			).data;
		const path = "/reviewSubmissions/" + draft.id;
		if (!plan.draft?.relationships.items.data.length) {
			await api("/reviewSubmissionItems", "POST", {
				type: "reviewSubmissionItems",
				relationships: {
					reviewSubmission: { data: { type: "reviewSubmissions", id: draft.id } },
					appStoreVersion: { data: { type: "appStoreVersions", id: target.id } },
				},
			});
		}
		const items = (await api(path + "/items?include=appStoreVersion")).data;
		if (
			items.length !== 1 ||
			items[0].relationships.appStoreVersion?.data?.id !== target.id ||
			items[0].attributes.state !== "READY_FOR_REVIEW"
		)
			throw Error("Check submission items: " + platform);
		plan.path = path;
	}
	for (const { platform, path, target } of plans) {
		await api(path, "PATCH", { type: "reviewSubmissions", id: path.split("/").pop(), attributes: { submitted: true } });
		const result = (await api("/appStoreVersions/" + target.id)).data.attributes;
		console.log(platform, version, builds[platform].attributes.version, result.appVersionState, result.releaseType);
		if (!submitted.has(result.appVersionState) || result.releaseType !== "AFTER_APPROVAL")
			throw Error("Review not confirmed, check App Store Connect before retrying");
	}
}

async function main() {
	const {
		values: { tag, sha, check, apply },
	} = parseArgs({
		options: { tag: { type: "string" }, sha: { type: "string" }, check: { type: "boolean" }, apply: { type: "boolean" } },
	});
	const { version } = JSON.parse(await readFile("package.json", "utf8"));
	const release = JSON.parse(await readFile("build/store/apple-notes.json", "utf8"));
	const locales = Object.keys(JSON.parse(await readFile("build/store/apple-subtitles.json", "utf8")));
	checkNotes(version, tag, release, locales);
	console.log(tag, locales.length, "Apple translations validated");
	if (check) return;
	const env = process.env;
	if (
		apply &&
		(env.GITHUB_ACTIONS !== "true" ||
			env.GITHUB_REF !== "refs/tags/" + tag ||
			env.GITHUB_REPOSITORY !== "xlch88/YouTubeTweak" ||
			!/^[a-f0-9]{40}$/.test(sha))
	)
		throw Error("Expected release tag workflow");
	const credentials =
		env.GITHUB_ACTIONS === "true"
			? {
					issuer: env.ASC_ISSUER_ID,
					keyId: env.ASC_KEY_ID,
					key: createPrivateKey({ key: Buffer.from(env.ASC_PRIVATE_KEY_BASE64, "base64"), type: "pkcs8", format: "der" }),
				}
			: JSON.parse(await readFile(".secret/apple-release.json", "utf8"));
	const api = await appleClient(credentials, apply);
	const plans = await plansFor(api, version);
	if (!plans.length || !apply) return;
	const deadline = Date.now() + 90 * 60 * 1000;
	for (;;) {
		if (Date.now() >= deadline) throw Error("Timed out waiting for both Xcode Cloud builds");
		const builds = await findBuilds(api, tag, sha, version);
		if (builds) {
			await submit(api, await plansFor(api, version), builds, release);
			break;
		}
		console.log("Waiting for Xcode Cloud and App Store processing", tag, sha);
		await delay(60000);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
