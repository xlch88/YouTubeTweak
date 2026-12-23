import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { app, appleClient } from "./apple-api.mjs";
import { publishStatus } from "./status.mjs";

import { chromeClient } from "./chrome.ts";
import { amoClient } from "./amo.ts";

const edge = "eebgfpfoggpnfolkknkdkbjkbejdoedg";
const approved = new Set(["PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE", "PROCESSING_FOR_DISTRIBUTION", "READY_FOR_DISTRIBUTION"]);
const platforms = ["Chrome", "Edge", "Firefox", "iOS", "macOS"];

async function request(url, options) {
	const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error", ...options });
	if (!response.ok) throw Error("HTTP " + response.status);
	return response;
}

export function submissionTime(checks, platform, tag) {
	const name = platform.toLowerCase() + " " + tag + " submission";
	return checks
		.filter(
			(c) =>
				c.app?.slug === "github-actions" &&
				c.conclusion === "success" &&
				(c.name === name || c.name === "browsers / " + name) &&
				Date.parse(c.completed_at) > 0,
		)
		.map((c) => c.completed_at)
		.sort()[0];
}

export async function monitor(version, done, clients, notify) {
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Expected a stable version");
	let appleVersions, appleReviews;
	const failed = [];
	const states = {};
	for (const platform of platforms) {
		if (done.has(platform)) continue;
		try {
			let state, result, submittedAt, reviewedAt;
			if (platform === "Chrome" || platform === "Edge") submittedAt = submissionTime(clients.checks ?? [], platform, "v" + version);
			switch (platform) {
				case "Chrome": {
					const status = await clients.chrome();
					const { publishedItemRevisionStatus: published, submittedItemRevisionStatus: submitted } = status;
					if (!published && !submitted) throw Error("No Chrome revisions");
					const revision = [published, submitted].find((r) => r?.distributionChannels?.some((c) => c.crxVersion === version));
					state = revision ? revision.state : "NO_MATCHING_REVISION";
					if (state === "PUBLISHED") result = "已上架";
					if (state === "STAGED") result = "审核通过，待发布";
					break;
				}
				case "Edge": {
					const item = await (
						await request("https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/" + edge + "?hl=en-US&gl=US")
					).json();
					if (item.crxId !== edge || !item.version) throw Error("Unexpected Edge listing");
					if (item.version === version) {
						state = "PUBLISHED";
						result = "已上架";
					} else {
						state =
							submittedAt && item.version.localeCompare(version, "en", { numeric: true }) < 0 ? "PENDING_REVIEW" : "NOT_LIVE";
					}
					break;
				}
				case "Firefox": {
					const record = (await clients.firefox()).find((v) => v.version === version && v.channel === "listed");
					submittedAt = record?.file?.created;
					reviewedAt = record?.reviewed;
					state = record ? (record.is_disabled ? "disabled" : record.file?.status) : "NO_MATCHING_VERSION";
					if (state === "public") result = "审核通过";
					break;
				}
				default: {
					appleVersions ??= clients.apple(
						app +
							"/appStoreVersions?filter[versionString]=" +
							version +
							"&fields[appStoreVersions]=versionString,platform,appVersionState",
					);
					const record = (await appleVersions).data.find(
						({ attributes: a }) => a.versionString === version && a.platform === (platform === "iOS" ? "IOS" : "MAC_OS"),
					);
					state = record ? record.attributes.appVersionState : "NOT_SUBMITTED";
					if (record?.id) {
						appleReviews ??= clients.apple(app + "/reviewSubmissions?include=appStoreVersionForReview&limit=50");
						submittedAt = (await appleReviews).data
							.filter((s) => s.relationships.appStoreVersionForReview.data?.id === record.id && s.attributes.submittedDate)
							.map((s) => s.attributes.submittedDate)
							.sort()
							.at(-1);
					}
					if (approved.has(state)) result = "审核通过";
				}
			}
			if (!state) throw Error("Unexpected store response");
			console.log(platform, state);
			if (result && platform !== "Firefox") reviewedAt = await clients.firstSeen?.(platform);
			states[platform] = { state, submittedAt, reviewedAt };
			if (result) await notify(platform, result, reviewTime(states[platform]));
		} catch (error) {
			console.error(platform, error.message);
			failed.push(platform);
		}
	}
	if (failed.length) {
		if (!clients.allowPartial) throw Error("Check failed for " + failed.join(", "));
		for (const p of failed) states[p] = { state: "UNAVAILABLE" };
	}
	return states;
}

export function reviewTime({ state, submittedAt, reviewedAt }, now = Date.now()) {
	const pending = ["PENDING_REVIEW", "WAITING_FOR_REVIEW", "IN_REVIEW", "awaiting-review"].includes(state);
	const end = reviewedAt ? Date.parse(reviewedAt) : pending ? now : NaN;
	const minutes = Math.floor((end - Date.parse(submittedAt)) / 60000);
	if (!Number.isFinite(minutes) || minutes < 10) return "";
	const hours = Math.floor(minutes / 60);
	return (hours >= 24 ? Math.floor(hours / 24) + "d" : "") + (hours ? (hours % 24) + "h" : "") + (minutes % 60) + "m";
}

export async function packageStatus(assets, receipt, apple) {
	const result = {};
	for (const asset of assets) {
		if (asset.name.endsWith(".ipa")) {
			result.ipa = asset.name;
			continue;
		}
		const match = receipt?.description.match(/^([a-f0-9-]{36}) ([a-f0-9]{64})$/i);
		if (!match || asset.digest !== "sha256:" + match[2]) throw Error("DMG does not match notarization receipt");
		const { data } = await apple("/notary/v2/submissions/" + match[1]);
		const { status, createdDate } = data.attributes;
		if (data.id !== match[1] || !["Accepted", "Invalid", "Rejected", "In Progress"].includes(status))
			throw Error("Unexpected notarization response");
		result.dmg = { name: asset.name, status, submittedAt: createdDate };
	}
	return result;
}

export function releaseMessage(release, states, replacedBy) {
	const { version, date, changes } = release;
	const sections = [
		"## 🎉 YouTweak v" + version,
		date + "　·　[GitHub Release](https://github.com/xlch88/YouTweak/releases/tag/v" + version + ")",
	];
	for (const [locale, title, headings] of [
		["en", "English · Release notes", { added: "✨ Added", updated: "Improved", fixed: "🛠️ Fixed" }],
		["zh-CN", "简体中文 · 更新日志", { added: "✨ 新增", updated: "改进", fixed: "🛠️ 修复" }],
		["ja", "日本語 · 更新内容", { added: "✨ 追加", updated: "改善", fixed: "🛠️ 修正" }],
	]) {
		const notes = [];
		for (const [key, heading] of Object.entries(headings)) {
			const items = changes[locale]?.[key];
			if (items?.length) notes.push("### " + heading, items.map(({ scope, text }) => "- **" + scope + "** " + text).join("\n"));
		}
		if (!notes.length) throw Error("Missing release notes for " + locale);
		sections.push(`<details${locale === "en" ? " open" : ""}><summary>**${title}**</summary>\n\n${notes.join("\n\n")}\n\n</details>`);
	}
	if (replacedBy && platforms.every((p) => states[p].state === "SUPERSEDED")) {
		sections.push(
			"---",
			`This release has been superseded by [${replacedBy}](https://github.com/xlch88/YouTweak/releases/tag/${replacedBy}).`,
		);
		return sections.join("\n\n");
	}
	const safari = "https://apps.apple.com/app/id6788401713";
	const links = {
		Chrome: "https://chromewebstore.google.com/detail/malfbchbmmlhkjjbepjodfkmnbngckoi",
		Edge: "https://microsoftedge.microsoft.com/addons/detail/" + edge,
		Firefox: "https://addons.mozilla.org/firefox/addon/youtube-tweak/",
		iOS: safari,
		macOS: safari,
	};
	const labels = {
		PUBLISHED: "✅ Live",
		public: "✅ Live",
		READY_FOR_DISTRIBUTION: "✅ Live",
		PENDING_REVIEW: "⏳ Pending",
		WAITING_FOR_REVIEW: "⏳ Pending",
		IN_REVIEW: "🔎 In review",
		"awaiting-review": "⏳ Pending",
		REJECTED: "❌ Rejected",
		rejected: "❌ Rejected",
		NOT_SUBMITTED: "📝 Draft",
		STAGED: "✅ Approved",
		NOT_LIVE: "⏳ Not live yet",
	};
	const now = Date.now();
	const rows = platforms.map((p) => {
		const { state } = states[p];
		const status = labels[state] ?? (approved.has(state) ? labels.STAGED : "—");
		const name = p.endsWith("OS") ? "Safari · " + p : p;
		if (state === "SUPERSEDED") return "| " + name + " | Cancelled |";
		const elapsed = reviewTime(states[p], now);
		return "| [" + name + "](" + links[p] + ") | " + status + (elapsed ? " · " + elapsed : "") + " |";
	});
	const { ipa, dmg } = release.packages ?? {};
	const download = "https://github.com/xlch88/YouTweak/releases/download/v" + version + "/";
	if (ipa) rows.push("| [iOS (unsigned)](" + download + ipa + ") | Sign before installing |");
	if (dmg) {
		const name = "[macOS (DMG)](" + download + dmg.name + ")";
		if (dmg.status === "Accepted") rows.push("| " + name + " | ✅ Notarized |");
		else if (dmg.status === "In Progress" && !replacedBy) {
			const elapsed = reviewTime({ state: "IN_REVIEW", submittedAt: dmg.submittedAt }, now);
			rows.push("| " + name + " | ⏳ Notarizing" + (elapsed ? " · " + elapsed : "") + " |");
		} else if (dmg.status === "In Progress") rows.push("| macOS (DMG) | Superseded |");
		else rows.push("| macOS (DMG) | ❌ Notarization failed |");
	}
	sections.push("---", ["| 📦 Install & update | Status |", "| :--- | :--- |", ...rows].join("\n"));
	return sections.join("\n\n");
}

export async function closePreviousRelease({ release, replacedBy, records, readStates, edit, save }) {
	const tag = "v" + release.version;
	const key = "store-channel/" + tag;
	const receipt = records.get(key)?.description;
	if (!receipt || /^[1-9]\d* (final( [\d,]+)?|superseded)$/.test(receipt)) return;
	const active = receipt.match(/^([1-9]\d*) active$/);
	if (!active) throw Error("Check previous announcement receipt for " + tag);
	const states = await readStates();
	for (const p of platforms) {
		const { state } = states[p];
		if (state === "UNAVAILABLE") throw Error("Cannot confirm " + tag + " " + p);
		if (["PUBLISHED", "public", "STAGED"].includes(state) || approved.has(state)) continue;
		const passed =
			records.has("store-approved/" + tag + "/" + p) ||
			records.get("store-notified/" + tag + "/" + p)?.description.startsWith("sent ");
		states[p] = { state: passed ? "STAGED" : "SUPERSEDED" };
	}
	await edit(releaseMessage(release, states, replacedBy), Number(active[1]));
	await save(key, active[1] + " superseded");
}

export async function sendTelegram(token, chatId, text, rich = false, messageId, wait = delay) {
	const method = messageId ? "editMessageText" : rich ? "sendRichMessage" : "sendMessage";
	const body = JSON.stringify(
		rich
			? { chat_id: chatId, message_id: messageId, rich_message: { markdown: text } }
			: { chat_id: chatId, text, link_preview_options: { is_disabled: true } },
	);
	const backoff = [2000, 5000, 10000];
	let remainingWait = 120000;
	for (let attempt = 0; ; attempt++) {
		let response, message, failure;
		try {
			response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
				method: "POST",
				redirect: "error",
				signal: AbortSignal.timeout(20000),
				headers: { "Content-Type": "application/json" },
				body,
			});
			message = await response.json();
		} catch (error) {
			// The URL contains the bot token. Never log or propagate raw fetch or JSON errors.
			const code = error?.cause?.code ?? error?.code;
			failure = ["TimeoutError", "AbortError", "TypeError", "SyntaxError"].includes(error?.name) ? error.name : "RequestError";
			if (typeof code === "string" && /^(E[A-Z0-9]+|UND_ERR_[A-Z_]+)$/.test(code)) failure += " " + code;
		}
		if (
			messageId &&
			response?.status === 400 &&
			typeof message?.description === "string" &&
			message.description.includes("message is not modified")
		)
			return messageId;
		if (response?.ok && !failure) {
			const id = message?.result?.message_id;
			if (
				message?.ok !== true ||
				!Number.isSafeInteger(id) ||
				id <= 0 ||
				(messageId && id !== messageId) ||
				String(message.result.chat?.id) !== String(chatId)
			)
				throw Error("Telegram " + method + " returned an invalid receipt");
			console.log(method, id);
			return id;
		}

		// A new post may already have reached Telegram. Only an explicit rate-limit rejection is safe to repeat.
		const retryAfter = message?.parameters?.retry_after;
		let ms;
		if (
			response?.status === 429 &&
			message?.ok === false &&
			message.error_code === 429 &&
			Number.isSafeInteger(retryAfter) &&
			retryAfter > 0
		)
			ms = retryAfter * 1000;
		else if (messageId && (!response || response.ok || response.status >= 500)) ms = backoff[attempt];
		const reason = [response && "HTTP " + response.status, failure].filter(Boolean).join(" ");
		if (!ms || attempt >= backoff.length || ms > remainingWait) throw Error("Telegram " + method + " failed: " + reason);
		remainingWait -= ms;
		console.warn("Telegram", method, reason, "retry", attempt + 1, "in", ms, "ms");
		await wait(ms);
	}
}

function releaseComplete(release, states) {
	return (
		!release.packageError &&
		release.packages?.dmg?.status !== "In Progress" &&
		platforms.every((p) => ["PUBLISHED", "public", "READY_FOR_DISTRIBUTION"].includes(states[p].state))
	);
}

export async function deliverRelease({ release, states, alerts, records, save, post }) {
	const tag = "v" + release.version;
	const key = "store-channel/" + tag;
	const message = records.get(key);
	const markdown = releaseMessage(release, states);
	const complete = releaseComplete(release, states);
	const failures = platforms.filter((p) => states[p].state === "UNAVAILABLE");
	if (release.packageError) failures.push("notarization");
	if (!message || !failures.length)
		try {
			const previous = message?.description.match(/^([1-9]\d*) (active|final( [\d,]+)?)$/);
			if (message && !previous) throw Error("Check the existing announcement receipt before retrying");
			const messageId = previous ? Number(previous[1]) : undefined;
			if (!messageId) await save(key, "sending");
			const id = await post(markdown, true, messageId);
			const receipt = id + (complete ? " final" + (release.assetKey || "") : " active");
			if (message?.description !== receipt) await save(key, receipt);
		} catch (error) {
			console.error("Announcement:", error.message);
			failures.push("announcement");
		}
	for (const [platform, text] of alerts) {
		const context = "store-notified/" + tag + "/" + platform;
		const receipt = records.get(context);
		if (receipt && receipt.description !== "sending") continue;
		try {
			if (receipt) throw Error("Check the existing alert receipt before retrying");
			await save(context, "sending");
			const id = await post(text, false);
			await save(context, "sent " + id);
		} catch (error) {
			console.error(platform, error.message);
			failures.push(platform);
		}
	}
	if (failures.length) throw Error("Telegram delivery needs attention: " + failures.join(", "));
}

async function main() {
	const env = process.env;
	const mode = process.argv[2];
	if (process.argv.length > 3 || (mode && !["--notify", "--test"].includes(mode))) throw Error("Use --notify or --test");
	const live = mode === "--notify";
	if (
		live &&
		(!env.GITHUB_ACTIONS ||
			env.GITHUB_REF !== "refs/heads/main" ||
			!env.TG_TOKEN ||
			!env.TG_CHANNEL_ID ||
			!env.TG_ALERT_CHAT_ID ||
			env.TG_CHANNEL_ID === env.TG_ALERT_CHAT_ID ||
			!env.GH_TOKEN)
	)
		throw Error("Check main workflow and notification secrets");
	const repo = "https://api.github.com/repos/xlch88/YouTweak";
	const headers = env.GH_TOKEN ? { Authorization: "Bearer " + env.GH_TOKEN } : {};
	const release = await (await request(repo + "/releases/latest", { headers })).json();
	const tag = release.tag_name;
	if (!/^v\d+\.\d+\.\d+$/.test(tag) || release.draft || release.prerelease) throw Error("Expected a stable release");
	console.log(tag, mode || "dry run");
	async function receipts(ref) {
		const { sha, statuses, total_count } = await (await request(repo + "/commits/" + ref + "/status?per_page=100", { headers })).json();
		if (total_count > statuses.length) throw Error("Incomplete status history for " + ref);
		const records = new Map(statuses.filter((s) => s.state === "success").map((s) => [s.context, s]));
		return { sha, records };
	}
	const { sha, records } = await receipts(tag);
	const previousKey = "store-previous/" + tag;
	const channel = records.get("store-channel/" + tag);
	function packagesFor(r) {
		const version = r.tag_name.slice(1);
		const names = ["youtweak-", "youtube-tweak-"].flatMap((prefix) => [
			prefix + version + "-ios-unsigned.ipa",
			prefix + version + "-macos.dmg",
		]);
		return r.assets.filter((a) => a.state === "uploaded" && names.includes(a.name));
	}
	const assets = packagesFor(release);
	const assetKey = assets.length
		? " " +
			assets
				.map((a) => a.id)
				.sort()
				.join(",")
		: "";
	if (
		live &&
		records.has(previousKey) &&
		channel?.description.endsWith(" final" + assetKey) &&
		records.get("store-markdown/" + tag)?.description === "final" + assetKey &&
		platforms.every((p) => records.get("store-notified/" + tag + "/" + p)?.description.startsWith("sent "))
	)
		return console.log("All notifications sent");
	const { releases } = JSON.parse(await readFile("changelog.json", "utf8"));
	const entry = releases.find((r) => "v" + r.version === tag);
	if (!entry) throw Error("Missing release notes for " + tag);
	const alerts = new Map();
	const stores = env.GITHUB_ACTIONS ? {} : JSON.parse(await readFile(".secret/stores.json", "utf8"));
	async function checksFor(commit) {
		return (await (await request(repo + "/commits/" + commit + "/check-runs?filter=all&per_page=100", { headers })).json()).check_runs;
	}
	async function saveStatus(context, description, commit = sha) {
		const response = await request(repo + "/statuses/" + commit, {
			method: "POST",
			headers,
			body: JSON.stringify({ state: "success", context, description }),
		});
		return (await response.json()).created_at;
	}
	let apple;
	const clients = {
		chrome: async () => (await chromeClient(stores.chrome)).fetchStatus(),
		firefox: () => amoClient(stores.firefox).listedVersions(),
		apple: async (path) => {
			apple ??= await appleClient(
				env.GITHUB_ACTIONS
					? {
							issuer: env.ASC_ISSUER_ID,
							keyId: env.ASC_KEY_ID,
							key: Buffer.from(env.ASC_PRIVATE_KEY_BASE64, "base64"),
						}
					: JSON.parse(await readFile(".secret/apple.json", "utf8")),
			);
			return apple(path);
		},
	};
	entry.assetKey = assetKey;
	try {
		entry.packages = await packageStatus(assets, records.get("store-notary/" + tag), clients.apple);
	} catch (error) {
		if (!live) throw error;
		console.error("Notarization:", error.message);
		entry.packageError = true;
	}
	const states = await monitor(
		tag.slice(1),
		new Set(),
		{
			...clients,
			checks: await checksFor(sha),
			allowPartial: live,
			firstSeen: async (platform) => {
				const context = "store-approved/" + tag + "/" + platform;
				const existing = records.get(context);
				if (existing || !live) return existing?.created_at;
				if (records.has("store-notified/" + tag + "/" + platform)) return;
				if (!channel) return;
				return saveStatus(context, "First detected approval or publication");
			},
		},
		async (platform, result, elapsed) => {
			const text =
				"✅ YouTweak " +
				tag +
				" · " +
				platform +
				" " +
				result +
				(elapsed ? " · " + elapsed : "") +
				"\n" +
				release.html_url;
			alerts.set(platform, text);
		},
	);
	if (live) {
		let statusError;
		if (!entry.packageError && !Object.values(states).some((s) => s.state === "UNAVAILABLE")) {
			try {
				await publishStatus(release, states, entry.packages, records, headers);
				if (releaseComplete(entry, states) && records.get("store-markdown/" + tag)?.description !== "final" + assetKey)
					await saveStatus("store-markdown/" + tag, "final" + assetKey);
			} catch (error) {
				statusError = error;
				console.error("Release status:", error.message);
			}
		}
		await deliverRelease({
			release: entry,
			states,
			alerts,
			records,
			save: saveStatus,
			post: (text, rich, id) => sendTelegram(env.TG_TOKEN, rich ? env.TG_CHANNEL_ID : env.TG_ALERT_CHAT_ID, text, rich, id),
		});
		if (statusError) throw statusError;
		if (records.has(previousKey)) return;
		const published = await (await request(repo + "/releases?per_page=100", { headers })).json();
		const previous = published
			.filter(
				(r) =>
					!r.draft &&
					!r.prerelease &&
					/^v\d+\.\d+\.\d+$/.test(r.tag_name) &&
					r.published_at < release.published_at &&
					r.tag_name.localeCompare(tag, "en", { numeric: true }) < 0,
			)
			.sort((a, b) => b.published_at.localeCompare(a.published_at))[0];
		if (!previous) return saveStatus(previousKey, "No previous release");
		const oldTag = previous.tag_name;
		const old = await receipts(oldTag);
		if (old.records.has("store-channel/" + oldTag)) {
			const prior = releases.find((r) => "v" + r.version === oldTag);
			if (!prior) throw Error("Missing release notes for " + oldTag);
			await closePreviousRelease({
				release: prior,
				replacedBy: tag,
				records: old.records,
				readStates: async () => {
					prior.packages = await packageStatus(packagesFor(previous), old.records.get("store-notary/" + oldTag), clients.apple);
					const previousClients = {
						...clients,
						checks: await checksFor(old.sha),
						firstSeen: (p) => old.records.get("store-approved/" + oldTag + "/" + p)?.created_at,
					};
					return monitor(prior.version, new Set(), previousClients, () => {});
				},
				edit: (text, id) => sendTelegram(env.TG_TOKEN, env.TG_CHANNEL_ID, text, true, id),
				save: (context, description) => saveStatus(context, description, old.sha),
			});
		}
		await saveStatus(previousKey, oldTag);
	} else {
		const preview = releaseMessage(entry, states);
		if (!mode) return console.log(preview);
		const { token, chatId } = JSON.parse(await readFile(".secret/telegram.json", "utf8"));
		await sendTelegram(token, chatId, preview, true);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
