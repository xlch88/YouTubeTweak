import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { app, appleClient } from "./apple-api.mjs";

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

export function releaseMessage(release, states) {
	const { version, date, changes } = release;
	const sections = [
		"## 🎉 YouTube Tweak v" + version,
		date + "　·　[GitHub Release](https://github.com/xlch88/YouTubeTweak/releases/tag/v" + version + ")",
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
		const elapsed = reviewTime(states[p], now);
		return "| [" + name + "](" + links[p] + ") | " + status + (elapsed ? " · " + elapsed : "") + " |";
	});
	sections.push("---", ["| 📦 Install & update | Status |", "| :--- | :--- |", ...rows].join("\n"));
	return sections.join("\n\n");
}

async function sendTelegram(token, chatId, text, rich = false, messageId) {
	const method = messageId ? "editMessageText" : rich ? "sendRichMessage" : "sendMessage";
	const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
		method: "POST",
		redirect: "error",
		signal: AbortSignal.timeout(20000),
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(
			rich
				? { chat_id: chatId, message_id: messageId, rich_message: { markdown: text } }
				: { chat_id: chatId, text, link_preview_options: { is_disabled: true } },
		),
	}).catch(() => {
		throw Error("Telegram request failed");
	});
	const message = await response.json();
	if (messageId && response.status === 400 && message.description?.includes("message is not modified")) return messageId;
	const id = message.result?.message_id;
	if (
		!message.ok ||
		!Number.isSafeInteger(id) ||
		id <= 0 ||
		(messageId && id !== messageId) ||
		String(message.result.chat.id) !== String(chatId)
	)
		throw Error("Telegram " + method + " failed: " + response.status);
	console.log(method, id);
	return id;
}

export async function deliverRelease({ release, states, alerts, records, save, post }) {
	const tag = "v" + release.version;
	const key = "store-channel/" + tag;
	const message = records.get(key);
	const markdown = releaseMessage(release, states);
	const complete = platforms.every((p) => ["PUBLISHED", "public", "READY_FOR_DISTRIBUTION"].includes(states[p].state));
	const failures = platforms.filter((p) => states[p].state === "UNAVAILABLE");
	if (!message || !failures.length)
		try {
			const previous = message?.description.match(/^([1-9]\d*) (active|final)$/);
			if (message && !previous) throw Error("Check the existing announcement receipt before retrying");
			const messageId = previous ? Number(previous[1]) : undefined;
			if (!messageId) await save(key, "sending");
			const id = await post(markdown, true, messageId);
			const receipt = id + (complete ? " final" : " active");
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
	const repo = "https://api.github.com/repos/xlch88/YouTubeTweak";
	const headers = env.GH_TOKEN ? { Authorization: "Bearer " + env.GH_TOKEN } : {};
	const release = await (await request(repo + "/releases/latest", { headers })).json();
	const tag = release.tag_name;
	if (!/^v\d+\.\d+\.\d+$/.test(tag) || release.draft || release.prerelease) throw Error("Expected a stable release");
	console.log(tag, mode || "dry run");
	const { sha, statuses } = await (await request(repo + "/commits/" + tag + "/status?per_page=100", { headers })).json();
	const records = new Map(statuses.filter((s) => s.state === "success").map((s) => [s.context, s]));
	const channel = records.get("store-channel/" + tag);
	if (
		live &&
		channel?.description.endsWith(" final") &&
		platforms.every((p) => records.get("store-notified/" + tag + "/" + p)?.description.startsWith("sent "))
	)
		return console.log("All notifications sent");
	const { releases } = JSON.parse(await readFile("changelog.json", "utf8"));
	const entry = releases.find((r) => "v" + r.version === tag);
	if (!entry) throw Error("Missing release notes for " + tag);
	const alerts = new Map();
	const stores = env.GITHUB_ACTIONS ? {} : JSON.parse(await readFile(".secret/stores.json", "utf8"));
	const checks = (await (await request(repo + "/commits/" + sha + "/check-runs?filter=all&per_page=100", { headers })).json()).check_runs;
	async function saveStatus(context, description) {
		const response = await request(repo + "/statuses/" + sha, {
			method: "POST",
			headers,
			body: JSON.stringify({ state: "success", context, description }),
		});
		return (await response.json()).created_at;
	}
	let apple;
	const states = await monitor(
		tag.slice(1),
		new Set(),
		{
			checks,
			allowPartial: live,
			firstSeen: async (platform) => {
				const context = "store-approved/" + tag + "/" + platform;
				const existing = records.get(context);
				if (existing || !live) return existing?.created_at;
				if (records.has("store-notified/" + tag + "/" + platform)) return;
				if (!channel) return;
				return saveStatus(context, "First detected approval or publication");
			},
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
		},
		async (platform, result, elapsed) => {
			const text =
				"✅ " +
				(platform.endsWith("OS") ? "YouTweak" : "YouTube Tweak") +
				" " +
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
		await deliverRelease({
			release: entry,
			states,
			alerts,
			records,
			save: saveStatus,
			post: (text, rich, id) => sendTelegram(env.TG_TOKEN, rich ? env.TG_CHANNEL_ID : env.TG_ALERT_CHAT_ID, text, rich, id),
		});
	} else {
		const preview = releaseMessage(entry, states);
		if (!mode) return console.log(preview);
		const { token, chatId } = JSON.parse(await readFile(".secret/telegram.json", "utf8"));
		await sendTelegram(token, chatId, preview, true);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
