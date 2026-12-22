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

export async function releaseClient(apply = false) {
	const env = process.env;
	const credentials =
		env.GITHUB_ACTIONS === "true"
			? {
					issuer: env.ASC_ISSUER_ID,
					keyId: env.ASC_KEY_ID,
					key: createPrivateKey({ key: Buffer.from(env.ASC_PRIVATE_KEY_BASE64, "base64"), type: "pkcs8", format: "der" }),
				}
			: JSON.parse(await readFile(".secret/apple-release.json", "utf8"));
	return appleClient(credentials, apply);
}

export async function findBuilds(api, tag, sha, version) {
	const latest = await findCloudRun(api, tag, sha);
	if (latest) return checkRun(api, latest, tag, version);
}

export async function startCloudBuild(api, tag, sha, wait = delay) {
	// Reuse the run on submission retries, including a failed run awaiting manual rebuild.
	if (await findCloudRun(api, tag, sha)) return;
	const repo = await api(workflow + "/repository");
	let tags;
	for (let attempt = 0; ; attempt++) {
		const refs = await api("/scmRepositories/" + repo.data.id + "/gitReferences?limit=100");
		tags = refs.data.filter(
			({ attributes }) => attributes.kind === "TAG" && !attributes.isDeleted && attributes.canonicalName === "refs/tags/" + tag,
		);
		if (tags.length === 1) break;
		if (tags.length > 1) throw Error("Expected one active Xcode Cloud tag for " + tag);
		if (attempt >= 20) throw Error("Timed out waiting for Xcode Cloud to sync tag " + tag);
		console.log(`Waiting for Xcode Cloud to sync tag ${tag}, retry ${attempt + 1}/20 in 30s`);
		await wait(30000);
		if (await findCloudRun(api, tag, sha)) return;
	}
	const run = await api("/ciBuildRuns", "POST", {
		type: "ciBuildRuns",
		relationships: {
			workflow: { data: { type: "ciWorkflows", id: workflow.split("/").at(-1) } },
			sourceBranchOrTag: { data: { type: "scmGitReferences", id: tags[0].id } },
		},
	});
	console.log("Requested Xcode Cloud build for", tag, run.data.id);
}

export async function findCloudRun(api, tag, sha) {
	const runs = await api(workflow + "/buildRuns?include=sourceBranchOrTag&sort=-number&limit=100");
	const matches = runs.data.filter(
		(r) =>
			r.attributes.sourceCommit?.commitSha === sha &&
			!r.attributes.isPullRequestBuild &&
			runs.included?.some(
				(ref) => ref.id === r.relationships.sourceBranchOrTag.data?.id && ref.attributes.canonicalName === "refs/tags/" + tag,
			),
	);
	if (!matches.length) {
		console.log("Waiting for Xcode Cloud", tag, sha);
		return;
	}
	// Apple marks rebuilds but doesn't identify their parent run.
	matches.sort((a, b) => a.attributes.number - b.attributes.number);
	const latest = matches.at(-1);
	for (let i = 1; i < matches.length; i++) {
		const prev = matches[i - 1].attributes;
		const next = matches[i].attributes;
		if (
			!["GIT_REF_CHANGE", "MANUAL"].includes(matches[0].attributes.startReason) ||
			next.startReason !== "MANUAL_REBUILD" ||
			!(next.number > prev.number) ||
			prev.executionProgress !== "COMPLETE" ||
			!["FAILED", "ERRORED", "CANCELED"].includes(prev.completionStatus) ||
			!(Date.parse(next.createdDate) >= Date.parse(prev.finishedDate))
		)
			throw Error("Ambiguous Xcode Cloud runs for " + tag + ": " + matches.map((r) => r.attributes.number).join(", "));
	}
	return latest;
}

async function checkRun(api, latest, tag, version) {
	const run = latest.attributes;
	const link = latest.id ? "https://api.appstoreconnect.apple.com/v1/ciBuildRuns/" + latest.id : "";
	if (latest.id) console.log("Browser link (run locally): node build/store/apple-release.mjs --build-url " + latest.id);
	console.log("Xcode Cloud", tag, "#" + run.number, run.startReason, run.executionProgress, run.completionStatus ?? "", link);
	if (run.executionProgress !== "COMPLETE") return;
	if (run.completionStatus !== "SUCCEEDED" || !Number.isSafeInteger(run.number))
		throw Error("Xcode Cloud failed: #" + run.number + " " + run.completionStatus + " " + link);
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
		builds[info.platform] = build;
	}
	for (const platform of platforms)
		console.log(platform, version, "#" + run.number, builds[platform]?.attributes.processingState ?? "waiting for upload");
	for (const [platform, build] of Object.entries(builds)) {
		const a = build.attributes;
		if (a.processingState === "PROCESSING") continue;
		if (a.processingState !== "VALID" || a.expired || a.usesNonExemptEncryption !== false)
			throw Error(platform + " build invalid or export compliance requires attention " + link);
	}
	if (platforms.every((p) => builds[p]?.attributes.processingState === "VALID")) return builds;
}

const reviewing = new Set(["WAITING_FOR_REVIEW", "IN_REVIEW"]);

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
		const other = rows.filter(
			(v) => v !== current && !["READY_FOR_DISTRIBUTION", "REPLACED_WITH_NEW_VERSION"].includes(v.attributes.appVersionState),
		);
		const previous = other[0];
		if (
			!live ||
			version.localeCompare(live.attributes.versionString, "en", { numeric: true }) <= 0 ||
			other.length > 1 ||
			(previous &&
				(current ||
					!reviewing.has(previous.attributes.appVersionState) ||
					!previous.relationships?.build?.data?.id ||
					!/^\d+\.\d+\.\d+$/.test(previous.attributes.versionString) ||
					version.localeCompare(previous.attributes.versionString, "en", { numeric: true }) <= 0))
		)
			throw Error(platform + " has a conflicting version");
		plans.push({ platform, current, previous, copyright: live.attributes.copyright });
	}
	if (!plans.length) return plans;
	const reviews = await api(app + "/reviewSubmissions?include=items,appStoreVersionForReview&limit=100");
	for (const plan of plans) {
		const active = reviews.data.filter((r) => r.attributes.platform === plan.platform && r.attributes.state !== "COMPLETE");
		if (!active.length && !plan.previous) continue;
		const [draft] = active;
		if (plan.previous) {
			if (
				active.length !== 1 ||
				!reviewing.has(draft.attributes.state) ||
				draft.relationships.items.data.length !== 1 ||
				draft.relationships.appStoreVersionForReview.data?.id !== plan.previous.id
			)
				throw Error(plan.platform + " cannot safely replace the previous review");
			console.log(
				plan.platform,
				"will replace",
				plan.previous.attributes.versionString,
				draft.attributes.state,
				"after both builds are valid",
			);
			plan.review = draft;
			continue;
		}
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

async function listingFor(api, id, notes, platform) {
	const listing = await api("/appStoreVersions/" + id + "/appStoreVersionLocalizations?limit=100");
	const locales = new Set(listing.data.map((l) => l.attributes.locale));
	if (
		locales.size !== Object.keys(notes).length ||
		!locales.has("en-US") ||
		listing.data.some(
			(l) => !Object.hasOwn(notes, l.attributes.locale) || !l.attributes.description?.trim() || !l.attributes.supportUrl,
		)
	)
		throw Error(platform + " check inherited localizations");
	return listing.data;
}

export async function submit(api, plans, builds, { version, notes }, wait = delay) {
	// Check both platforms before changing either one.
	for (const { platform, current, previous } of plans) {
		const bound = current?.relationships.build.data?.id;
		if (bound && bound !== builds[platform].id) throw Error(platform + " already has a different build");
		if (previous) {
			if (!platforms.every((p) => builds[p]?.id && builds[p].attributes.processingState === "VALID"))
				throw Error("Both builds must be valid before withdrawal");
			await listingFor(api, previous.id, notes, platform);
		}
	}
	for (const plan of plans) {
		const { platform, previous, review } = plan;
		if (!previous) continue;
		const path = "/reviewSubmissions/" + review.id;
		const { data: items } = await api(path + "/items?include=appStoreVersion");
		if (items.length !== 1 || items[0].relationships.appStoreVersion?.data?.id !== previous.id)
			throw Error(platform + " review contents changed");
		console.log(platform, "withdrawing", previous.attributes.versionString, "for", version);
		await api(path, "PATCH", { type: "reviewSubmissions", id: review.id, attributes: { canceled: true } });
		for (let attempt = 0; ; attempt++) {
			const { data: old } = await api("/appStoreVersions/" + previous.id + "?include=build");
			if (
				old.attributes.platform !== platform ||
				old.attributes.versionString !== previous.attributes.versionString ||
				(old.relationships.build.data && old.relationships.build.data.id !== previous.relationships.build.data.id)
			)
				throw Error(platform + " previous version changed during withdrawal");
			if (old.attributes.appVersionState === "DEVELOPER_REJECTED" && (await api(path)).data.attributes.state === "COMPLETE") break;
			if (attempt >= 60) throw Error(platform + " withdrawal not confirmed, check App Store Connect");
			await wait(5000);
		}
	}
	for (const plan of plans) {
		const { platform, current, copyright } = plan;
		const build = { type: "builds", id: builds[platform].id };
		const relationships = { build: { data: build } };
		const attributes = { releaseType: "AFTER_APPROVAL" };
		// Apple keeps the editable version and its localized screenshots after withdrawal.
		let target = current ?? plan.previous;
		if (!target) {
			target = (
				await api("/appStoreVersions", "POST", {
					type: "appStoreVersions",
					attributes: { ...attributes, platform, versionString: version, copyright },
					relationships: { ...relationships, app: { data: { type: "apps", id: appId } } },
				})
			).data;
		} else if (plan.previous || !target.relationships.build.data || target.attributes.releaseType !== attributes.releaseType) {
			if (plan.previous) attributes.versionString = version;
			await api("/appStoreVersions/" + target.id, "PATCH", { type: "appStoreVersions", id: target.id, attributes, relationships });
		}
		const path = "/appStoreVersions/" + target.id;
		for (const loc of await listingFor(api, target.id, notes, platform)) {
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
		for (let attempt = 0; ; attempt++) {
			const result = (await api("/appStoreVersions/" + target.id)).data.attributes;
			console.log(platform, version, builds[platform].attributes.version, result.appVersionState, result.releaseType);
			if (result.releaseType !== "AFTER_APPROVAL") throw Error(platform + " release type changed");
			if (submitted.has(result.appVersionState)) break;
			if (attempt >= 12 || !["READY_FOR_REVIEW", "PREPARE_FOR_SUBMISSION"].includes(result.appVersionState))
				throw Error(platform + " review not confirmed, check App Store Connect before retrying");
			await wait(5000);
		}
	}
}

async function main() {
	const {
		values: { tag, sha, check, apply, replay, "build-url": buildId },
	} = parseArgs({
		options: {
			tag: { type: "string" },
			sha: { type: "string" },
			check: { type: "boolean" },
			replay: { type: "boolean" },
			apply: { type: "boolean" },
			"build-url": { type: "string" },
		},
	});
	// The web URL contains the team issuer. Keep it out of public workflow logs.
	if (buildId !== undefined) {
		if (process.env.CI || process.env.GITHUB_ACTIONS || apply || !/^[a-f0-9-]{36}$/i.test(buildId))
			throw Error("Expected local build UUID");
		const credentials = JSON.parse(await readFile(".secret/apple-release.json", "utf8"));
		const api = await appleClient(credentials);
		const run = (await api("/ciBuildRuns/" + buildId + "?include=product,workflow")).data;
		if ("/ciWorkflows/" + run.relationships.workflow.data.id !== workflow) throw Error("Unexpected workflow");
		console.log(
			"https://appstoreconnect.apple.com/teams/" +
				credentials.issuer +
				"/xcode-cloud/products/" +
				run.relationships.product.data.id +
				"/builds/" +
				buildId +
				"/summary",
		);
		return;
	}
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
	const api = await releaseClient(apply);
	const plans = await plansFor(api, version);
	if (replay) {
		const versions = await api(app + "/appStoreVersions?include=build&limit=100");
		const ids = platforms.map(
			(platform) =>
				versions.data.find((v) => v.attributes.platform === platform && v.attributes.versionString === version)?.relationships.build
					.data?.id,
		);
		const runs = await api(workflow + "/buildRuns?include=sourceBranchOrTag&sort=-number&limit=100");
		const build = versions.included?.find((b) => b.id === ids[0]);
		const run = runs.data.find((r) => String(r.attributes.number) === build?.attributes.version);
		if (!run || run.attributes.isPullRequestBuild) throw Error("No matching historical Xcode Cloud build");
		const builds = await checkRun(api, run, "read-only replay", version);
		if (!builds || platforms.some((p, i) => builds[p].id !== ids[i])) throw Error("Apple build linkage mismatch");
		return;
	}
	if (!plans.length || !apply) return;
	await startCloudBuild(api, tag, sha);
	const deadline = Date.now() + 90 * 60 * 1000;
	for (;;) {
		if (Date.now() >= deadline) throw Error("Timed out waiting for both Xcode Cloud builds");
		const builds = await findBuilds(api, tag, sha, version);
		if (builds) {
			await submit(api, await plansFor(api, version), builds, release);
			break;
		}
		const remaining = deadline - Date.now();
		console.log("Build wait remaining:", Math.max(0, Math.ceil(remaining / 60000)), "min");
		await delay(Math.min(60000, remaining));
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
