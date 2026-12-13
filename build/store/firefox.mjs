import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { amoClient } from "./amo.ts";
import { storeDescription } from "./description.mjs";

const guid = "youtubetweak@dark495.me";
const endpoint = "addons/addon/" + encodeURIComponent(guid) + "/";
const languages = {
	de: "de-DE",
	"en-US": "en-US",
	"es-ES": "es-ES",
	fa: "fa-IR",
	fr: "fr-FR",
	it: "it-IT",
	ja: "ja-JP",
	ko: "ko-KR",
	"pt-BR": "pt-BR",
	ru: "ru-RU",
	tr: "tr-TR",
	uk: "uk-UA",
	vi: "vi-VN",
	"zh-CN": "zh-CN",
	"zh-TW": "zh-TW",
};
const hash = (data) => createHash("sha256").update(data).digest("hex");
const ids = (previews) =>
	previews
		.map((p) => p.id)
		.sort((a, b) => a - b)
		.join(",");
// AMO renders plain URLs as outgoing links and strips ZWNJ and emoji variation selectors.
const listingText = (value) =>
	value
		?.replace(/[\r\u200c\ufe0f]/g, "")
		.trim()
		.replace(
			/<a href="https:\/\/prod\.outgoing\.prod\.webservices\.mozgcp\.net\/v1\/[a-f0-9]+\/([^"]+)" rel="nofollow">([^<]+)<\/a>/g,
			(link, target, label) => (decodeURIComponent(target) === label ? label : link),
		);
const matches = (actual, expected) => Object.entries(expected).every(([key, value]) => listingText(actual?.[key]) === listingText(value));
async function readOptional(file) {
	try {
		return JSON.parse(await readFile(file, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return;
		throw error;
	}
}

async function previewFile(preview) {
	const url = new URL(preview.image_url);
	if (url.origin !== "https://addons.mozilla.org" || !url.pathname.startsWith("/user-media/previews/full/"))
		throw Error("Unexpected AMO preview host or path");
	const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
	if (!response.ok) throw Error("Preview " + preview.id + " HTTP " + response.status);
	const data = Buffer.from(await response.arrayBuffer());
	await sharp(data).resize(1, 1).toBuffer();
	return data;
}

async function pixelHash(data) {
	const { data: pixels, info } = await sharp(data).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	if (info.width !== 1280 || info.height !== 800) throw Error("Expected 1280x800 preview");
	return hash(pixels);
}

export async function updateFirefox(options, root = resolve(".output/web-store-info"), client, download = previewFile) {
	const { apply, replace, verify, text, images } = options;
	if ((text && images) || (replace && (!apply || text)) || (apply && verify)) throw Error("Incompatible Firefox options");
	if (!client) client = amoClient((await readOptional(process.env.STORE_CONFIG_PATH || ".secret/stores.json"))?.firefox);
	if (client.extensionId !== guid) throw Error("Unexpected Firefox add-on GUID");
	async function api(path, method = "GET", data) {
		const multipart = data instanceof FormData;
		const response = await client.request(path, {
			method,
			signal: AbortSignal.timeout(45000),
			headers: data && !multipart ? { "Content-Type": "application/json" } : {},
			body: multipart ? data : JSON.stringify(data),
		});
		if (!response.ok)
			throw Error("AMO " + method + " " + path + " HTTP " + response.status + " " + (await response.text()).slice(0, 350));
		if (response.status !== 204) return response.json();
	}
	const user = await api("accounts/profile/");
	async function readAddon() {
		const a = await api(endpoint);
		if (
			a.guid !== guid ||
			a.slug !== "youtube-tweak" ||
			a.id !== 2953695 ||
			!user.id ||
			!a.authors.some((author) => author.id === user.id) ||
			a.default_locale !== "zh-CN" ||
			a.is_disabled
		)
			throw Error("Unexpected add-on, owner or default locale");
		return a;
	}
	let addon = await readAddon();
	const descriptions = {},
		captions = Array.from({ length: 5 }, () => ({})),
		files = [];
	for (const [lang, locale] of Object.entries(languages)) {
		if (!images) descriptions[lang] = await storeDescription(root, locale);
		if (!text) {
			const lines = JSON.parse(await readFile(resolve(root, "firefox", locale + ".json"), "utf8"));
			if (
				!Array.isArray(lines) ||
				lines.length !== 5 ||
				lines.some((s) => !s?.trim() || s.length > 255 || s.includes("NEED_TRANSLATE"))
			)
				throw Error("Invalid captions " + lang);
			lines.forEach((line, i) => (captions[i][lang] = line.trim()));
		}
	}
	if (!text)
		for (let i = 1; i <= 5; i++) {
			const data = await readFile(resolve(root, "firefox", i + ".png"));
			const m = await sharp(data).metadata();
			if (m.format !== "png" || m.hasAlpha || m.channels !== 3 || m.depth !== "uchar") throw Error("Bad Firefox PNG " + i);
			const pixels = await pixelHash(data);
			if (files.some((f) => f.pixels === pixels)) throw Error("Duplicate Firefox screenshot " + i);
			files.push({ data, pixels });
		}
	const changes = Object.keys(descriptions).filter((lang) => !matches(addon.description, { [lang]: descriptions[lang] }));
	const statePath = resolve(root, "firefox-draft.json");
	const fingerprint = hash(JSON.stringify(files.map((f) => f.pixels)));
	let state = await readOptional(statePath);
	const save = async () => {
		await writeFile(statePath + ".tmp", JSON.stringify(state, null, 2) + "\n");
		await rename(statePath + ".tmp", statePath);
	};
	if (!text && state) {
		if (state.guid !== guid || ids(addon.previews) !== ids([...state.old, ...state.added]) || state.pending)
			throw Error("Remote previews or pending operation require manual inspection");
		if (state.fingerprint !== fingerprint) {
			if (state.old.length || state.added.length !== 5) throw Error("Local images changed during an unfinished replacement");
			state = undefined;
		}
	}
	console.log(
		"AMO",
		addon.slug,
		addon.current_version.version,
		"description changes:",
		changes.join(", ") || "none",
		"preview IDs:",
		ids(addon.previews),
	);
	console.log("AMO locales:", Object.keys(languages).join(", "));
	if (!text)
		console.log("Images to upload:", 5 - (state?.added.length || 0), "old images to remove:", (state?.old || addon.previews).length);
	if (!apply && !verify) return;
	if (verify && changes.length) throw Error("AMO descriptions differ");
	if (apply && !text && (state?.old || addon.previews).length && !replace)
		throw Error("Replacing existing screenshots requires --replace");
	if (apply && (changes.length || (!text && !state))) {
		const dir = resolve(root, "firefox-backups", new Date().toISOString().replaceAll(":", "-"));
		await mkdir(dir, { recursive: true });
		const { id, guid, slug, description, previews } = addon;
		await writeFile(resolve(dir, "listing.json"), JSON.stringify({ id, guid, slug, description, previews }, null, 2));
		if (!text && !state) for (const p of previews) await writeFile(resolve(dir, p.id + ".png"), await download(p));
		console.log("Backup:", dir);
	}
	if (changes.length) {
		await api(endpoint, "PATCH", { description: { ...addon.description, ...descriptions } });
		addon = await readAddon();
		if (!matches(addon.description, descriptions)) throw Error("Description readback mismatch");
		console.log("Verified descriptions");
	}
	if (text) return;
	if (!state) {
		if (verify) throw Error("Missing Firefox upload record");
		state = { guid, fingerprint, old: addon.previews.map(({ id }) => ({ id })), added: [] };
		await save();
	}
	async function refresh() {
		addon = await readAddon();
		if (ids(addon.previews) !== ids([...state.old, ...state.added])) throw Error("AMO preview list changed unexpectedly");
	}
	const path = endpoint + "previews/";
	for (const [i, file] of files.entries()) {
		await refresh();
		let id = state.added[i]?.id;
		if (!id) {
			if (!apply) throw Error("Missing screenshot " + (i + 1));
			console.log("Uploading", i + 1);
			const form = new FormData();
			form.set("position", String(i));
			form.set("image", new Blob([file.data], { type: "image/png" }), i + 1 + ".png");
			state.pending = "upload " + (i + 1);
			await save();
			const uploaded = await api(path, "POST", form);
			id = uploaded.id;
			if (!Number.isSafeInteger(id) || id <= 0 || addon.previews.some((p) => p.id === id)) throw Error("Invalid new preview ID");
			state.added.push({ id });
			delete state.pending;
			await save();
			await refresh();
		}
		let preview = addon.previews.find((p) => p.id === id);
		for (let n = 0; n < 15 && !preview.image_size?.[0]; n++) {
			await delay(1200);
			await refresh();
			preview = addon.previews.find((p) => p.id === id);
		}
		if (!preview.image_size?.[0] || (await pixelHash(await download(preview))) !== file.pixels) throw Error("Image mismatch " + id);
		if (!matches(preview.caption, captions[i]) || preview.position !== i) {
			if (!apply) throw Error("Caption or position mismatch " + id);
			await api(path + id + "/", "PATCH", { position: i, caption: { ...preview.caption, ...captions[i] } });
			await refresh();
			preview = addon.previews.find((p) => p.id === id);
			if (!matches(preview.caption, captions[i]) || preview.position !== i) throw Error("Caption readback mismatch " + id);
		}
		console.log("Verified", i + 1, id);
	}
	if (state.old.length && !apply) throw Error("Old screenshots still present");
	while (state.old.length) {
		await refresh();
		const { id } = state.old[0];
		if (
			!Number.isSafeInteger(id) ||
			state.added.some((p) => p.id === id) ||
			!state.added.every((p, i) => addon.previews.some((v) => v.id === p.id && v.position === i && matches(v.caption, captions[i])))
		)
			throw Error("Unsafe deletion");
		state.pending = "remove " + id;
		await save();
		await api(path + id + "/", "DELETE");
		state.old.shift();
		delete state.pending;
		await save();
	}
	await refresh();
	if (
		addon.previews.length !== 5 ||
		!addon.previews.every((p, i) => p.id === state.added[i].id && p.position === i && matches(p.caption, captions[i]))
	)
		throw Error("Final preview verification failed");
	console.log("Verified five Firefox screenshots and localized captions");
}
