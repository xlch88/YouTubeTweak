import { createHash, sign } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import sharp from "sharp";

const { values: options } = parseArgs({
	options: {
		"replace-creative": { type: "string" },
		extras: { type: "boolean" },
		apply: { type: "boolean" },
		create: { type: "boolean" },
		platform: { type: "string" },
		locale: { type: "string", default: "en-US" },
		notes: { type: "string" },
	},
});
const app = "/apps/6788401713";
const root = ".output/web-store-info/apple";
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const { issuer, keyId } = JSON.parse(await readFile(".secret/apple.json", "utf8"));
if (!/^[A-Z0-9]{10}$/.test(keyId) || !issuer) throw Error("Invalid team key");
const key = await readFile(".secret/AuthKey_" + keyId + ".p8");
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
async function api(path, method = "GET", data) {
	if (method !== "GET" && !options.apply) throw Error("Read-only mode");
	const now = Math.floor(Date.now() / 1000);
	const token =
		encode({ alg: "ES256", kid: keyId, typ: "JWT" }) +
		"." +
		encode({ iss: issuer, iat: now - 5, exp: now + 600, aud: "appstoreconnect-v1" });
	const signature = sign("sha256", Buffer.from(token), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
	const response = await fetch("https://api.appstoreconnect.apple.com/v1" + path, {
		method,
		redirect: "error",
		signal: AbortSignal.timeout(45000),
		headers: { Authorization: "Bearer " + token + "." + signature, "Content-Type": "application/json" },
		body: data && JSON.stringify({ data }),
	});
	if (response.status === 204) return;
	const result = await response.json();
	if (!response.ok)
		throw Error(method + " " + path.split("?")[0] + " " + response.status + " " + result.errors?.map((e) => e.detail).join("; "));
	if (result.links?.next) {
		const next = new URL(result.links.next);
		if (method !== "GET" || next.origin !== "https://api.appstoreconnect.apple.com" || next.pathname !== "/v1" + path.split("?")[0])
			throw Error("Unexpected next page");
		result.data.push(...(await api(next.pathname.slice(3) + next.search)).data);
	}
	return result;
}

async function upload(library, category, { bytes, referenceName }, image) {
	if (!image) {
		image = (
			await api("/appAssetLibraryImages", "POST", {
				type: "appAssetLibraryImages",
				attributes: { category, fileName: referenceName + ".png", fileSize: bytes.length, referenceName },
				relationships: { assetLibrary: { data: { type: library.type, id: library.id } } },
			})
		).data;
		let position = 0;
		for (const { url, method, requestHeaders, offset, length } of image.attributes.uploadOperations) {
			if (method !== "PUT" || !url.startsWith("https://") || offset !== position || length < 1 || offset + length > bytes.length)
				throw Error("Unexpected upload operation");
			const result = await fetch(url, {
				method,
				redirect: "error",
				headers: Object.fromEntries(requestHeaders.map((h) => [h.name, h.value])),
				body: bytes.subarray(offset, offset + length),
				signal: AbortSignal.timeout(90000),
			});
			if (!result.ok) throw Error("Upload failed " + result.status);
			position += length;
		}
		if (position !== bytes.length) throw Error("Incomplete upload");
		image = (
			await api("/appAssetLibraryImages/" + image.id, "PATCH", { type: image.type, id: image.id, attributes: { uploaded: true } })
		).data;
	}
	for (let n = 0; n < 30 && image.attributes.state === "UPLOAD_COMPLETE"; n++) {
		await delay(2000);
		image = (await api("/appAssetLibraryImages/" + image.id)).data;
	}
	console.log(referenceName, image.attributes.state);
	if (!["COMPLETE", "PREPARE_FOR_SUBMISSION", "APPROVED", "ACCEPTED"].includes(image.attributes.state)) throw Error("Image unavailable");
	return image.id;
}

// CLI
if (options.extras) {
	await updateExtras();
	process.exit(0);
}
const { platform, locale, apply } = options;
const profile = {
	ipados: ["IOS", "IPAD_13_PROFILE", 2752, 2064],
	macos: ["MAC_OS", "MAC_PROFILE", 2560, 1600],
};
if (!Object.hasOwn(profile, platform) || !/^[a-z]{2}-[A-Z]{2}$/.test(locale)) throw Error("Use --platform ipados|macos and --locale en-US");
const [os, group, width, height] = profile[platform];
const language =
	{
		"zh-CN": "zh-Hans",
		"zh-TW": "zh-Hant",
		"ja-JP": "ja",
		"ko-KR": "ko",
		"it-IT": "it",
		"th-TH": "th",
		"vi-VN": "vi",
		"hi-IN": "hi",
		"id-ID": "id",
		"ru-RU": "ru",
		"uk-UA": "uk",
		"ms-MY": "ms",
		"tr-TR": "tr",
	}[locale] ?? locale;
const description = (await readFile(root + "/descriptions/" + locale + ".txt", "utf8"))
	.replace(/^[\p{Extended_Pictographic}\ufe0f]+[ \t]*/gmu, "")
	.trim();
const text = { description };
if (options.notes) {
	const { whatsNew, promotionalText, keywords } = JSON.parse(await readFile(options.notes, "utf8"));
	if (keywords) {
		if (Buffer.byteLength(keywords) > 100) throw Error("Keywords exceed 100 bytes");
		text.keywords = keywords;
	}
	if (!whatsNew?.trim() || whatsNew.length > 4000 || !promotionalText?.trim() || promotionalText.length > 170)
		throw Error("Invalid notes");
	Object.assign(text, { whatsNew, promotionalText });
}
if (!description || description.length > 4000 || /youtube|NEED_TRANSLATE/i.test(JSON.stringify(text))) throw Error("Invalid Apple copy");
const files = [];
const screenshotLocale = locale === "pa-IN" ? "pa-PK" : locale;
for (let i = 1; i <= 5; i++) {
	const bytes = await readFile(root + "/" + platform + "/" + screenshotLocale + "/" + i + ".png");
	const info = await sharp(bytes).metadata();
	if (info.format !== "png" || info.hasAlpha || info.width !== width || info.height !== height) throw Error("Invalid screenshot " + i);
	const referenceName = [platform, screenshotLocale, i, createHash("sha256").update(bytes).digest("hex").slice(0, 20)].join("-");
	files.push({ bytes, referenceName });
}
const versions = (await api(app + "/appStoreVersions?filter[versionString]=" + version + "&filter[platform]=" + os)).data;
if (versions.length !== 1) throw Error("Expected one " + os + " version " + version);
const { appVersionState, releaseType } = versions[0].attributes;
console.log(os, version, appVersionState, releaseType);
if (apply && !["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED"].includes(appVersionState)) throw Error("Version is not editable");
const locales = (await api("/appStoreVersions/" + versions[0].id + "/appStoreVersionLocalizations?limit=100")).data;
let loc = locales.find((l) => l.attributes.locale === language);
if (!loc && options.create) {
	if (!text.keywords || !text.whatsNew || locale === "fa-IR")
		throw Error("Unsupported locale or missing localized release notes and keywords");
	const { supportUrl, marketingUrl } = locales.find((l) => l.attributes.locale === "en-US").attributes;
	if (!apply) {
		console.log("Would create", language);
		process.exit(0);
	}
	loc = (
		await api("/appStoreVersionLocalizations", "POST", {
			type: "appStoreVersionLocalizations",
			attributes: { locale: language, supportUrl, marketingUrl, ...text },
			relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: versions[0].id } } },
		})
	).data;
}
if (!loc) throw Error("Missing localization " + language);
const parent = { appStoreVersionLocalization: { data: { type: loc.type, id: loc.id } } };
const placements = async () =>
	(
		await api(
			"/appStoreVersionLocalizations/" +
				loc.id +
				"/placements?filter[placementType]=APP_SCREENSHOT&filter[placementGroup]=" +
				group +
				"&include=image&sort=placementGroupPosition",
		)
	).data;
const old = await placements();
const library = (await api(app + "/assetLibrary")).data;
const category = "APP_SCREENSHOTS_AND_PREVIEWS";
const images = (await api("/appAssetLibraries/" + library.id + "/images?filter[category]=" + category + "&limit=200")).data;
const existing = files.map((f) => images.find((i) => i.attributes.referenceName === f.referenceName));
const imageId = (p) => p.relationships.image.data.id;
console.log(os, version, language, group, old.length, "current placements,", existing.filter(Boolean).length, "reusable images");
if (!apply) process.exit(0);
await mkdir(root + "/backups", { recursive: true });
await writeFile(root + "/backups/" + [platform, version, locale, Date.now()].join("-") + ".json", JSON.stringify({ loc, old }), {
	flag: "wx",
});
const ids = [];
for (const [i, file] of files.entries()) ids.push(await upload(library, category, file, existing[i]));
const keep = old.filter((p) => ids.includes(imageId(p)));
if (old.length + 5 - keep.length > 10) throw Error("Insufficient slots for a non-destructive replacement");
for (const id of ids) {
	if (keep.some((p) => imageId(p) === id)) continue;
	await api("/appAssetLibraryPlacements", "POST", {
		type: "appAssetLibraryPlacements",
		attributes: { placementType: "APP_SCREENSHOT", placementGroup: group },
		relationships: { ...parent, image: { data: { type: "appAssetLibraryImages", id } } },
	});
}
const current = await placements();
if (
	current.length !== old.length + 5 - keep.length ||
	!ids.every((id) => current.some((p) => imageId(p) === id && ["ACTIVE", "PARENT_PREPARE_FOR_SUBMISSION"].includes(p.attributes.state)))
)
	throw Error("Confirm new placements before replacing old ones");
const attributes = Object.fromEntries(Object.entries(text).filter(([k, v]) => loc.attributes[k] !== v));
if (Object.keys(attributes).length) await api("/" + loc.type + "/" + loc.id, "PATCH", { type: loc.type, id: loc.id, attributes });
const saved = (await api("/" + loc.type + "/" + loc.id)).data.attributes;
if (!Object.entries(text).every(([k, v]) => saved[k] === v)) throw Error("Text verification failed");
for (const p of old) if (!ids.includes(imageId(p))) await api("/appAssetLibraryPlacements/" + p.id, "DELETE");
const after = await placements();
if (after.length !== 5) throw Error("Unexpected placement count");
if (after.some((p, i) => imageId(p) !== ids[i])) {
	const ordered = ids.map((id) => ({ type: "appAssetLibraryPlacements", id: after.find((p) => imageId(p) === id).id }));
	await api("/appAssetLibraryPlacementOrderingRequests", "POST", {
		type: "appAssetLibraryPlacementOrderingRequests",
		attributes: { placementGroup: group },
		relationships: { ...parent, orderedPlacements: { data: ordered } },
	});
}
if (JSON.stringify((await placements()).map(imageId)) !== JSON.stringify(ids)) throw Error("Screenshot order mismatch");
console.log("Verified metadata and five screenshots");

async function updateExtras() {
	const subtitles = JSON.parse(await readFile(new URL("./apple-subtitles.json", import.meta.url), "utf8"));
	const versions = (await api(app + "/appStoreVersions?filter[versionString]=" + version)).data.filter((v) =>
		["IOS", "MAC_OS"].includes(v.attributes.platform),
	);
	const writable = ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED"];
	if (versions.length !== 2 || versions.some((v) => !writable.includes(v.attributes.appVersionState)))
		throw Error("Need two editable versions");
	const infos = (await api(app + "/appInfos")).data.filter((i) => writable.includes(i.attributes.appStoreState));
	if (infos.length !== 1) throw Error("Expected one editable app info");
	const locales = (await api("/appInfos/" + infos[0].id + "/appInfoLocalizations?limit=100")).data;
	const pages = [];
	for (const v of versions) {
		const rows = (await api("/appStoreVersions/" + v.id + "/appStoreVersionLocalizations?limit=100")).data;
		for (const row of rows) {
			if (
				!subtitles[row.attributes.locale] ||
				subtitles[row.attributes.locale].length > 30 ||
				!locales.some((i) => i.attributes.locale === row.attributes.locale)
			)
				throw Error("Check subtitle for " + row.attributes.locale);
			pages.push(row);
		}
	}
	const logo = (await readFile(new URL("../../src/assets/img/logo_apple.svg", import.meta.url), "utf8")).replace(/<\/?svg[^>]*>/g, "");
	const svg = (await readFile(new URL("./apple-creative.svg", import.meta.url), "utf8")).replace("<!-- logo -->", logo);
	const bytes = await sharp(Buffer.from(svg)).removeAlpha().png().toBuffer();
	const referenceName = "YouTweak-" + createHash("sha256").update(bytes).digest("hex").slice(0, 20);
	const library = (await api(app + "/assetLibrary")).data;
	const category = "CREATIVE_ASSETS";
	const image = (await api("/appAssetLibraries/" + library.id + "/images?filter[category]=" + category + "&limit=200")).data.find(
		(i) => i.attributes.referenceName === referenceName,
	);
	console.log(locales.length, "subtitles", pages.length, "pages", referenceName);
	if (!options.apply) return;
	await mkdir(root + "/backups", { recursive: true });
	await writeFile(root + "/backups/extras-" + Date.now() + ".json", JSON.stringify({ locales, pages }), { flag: "wx" });
	const id = await upload(library, category, { bytes, referenceName }, image);
	const placementType = "PRODUCT_PAGE_HEADER_ASSET";
	async function place(page) {
		const path = "/appStoreVersionLocalizations/" + page.id + "/placements?include=image";
		const { data: current, included } = await api(path);
		const screenshots = current.filter((p) => p.attributes.placementType === "APP_SCREENSHOT");
		if (screenshots.length !== 5) throw Error("Incomplete screenshots " + page.attributes.locale);
		const creatives = current.filter((p) => [placementType, "APP_STORE_SEARCH_RESULTS_ASSET"].includes(p.attributes.placementType));
		const stale = creatives.filter((p) => p.attributes.placementType !== placementType || p.relationships.image?.data?.id !== id);
		for (const p of stale) {
			const prev = included.find((x) => x.id === p.relationships.image?.data?.id);
			if (!options["replace-creative"] || prev?.attributes.referenceName !== options["replace-creative"])
				throw Error("Unexpected existing creative");
		}
		for (const p of stale) await api("/appAssetLibraryPlacements/" + p.id, "DELETE");
		if (!creatives.some((p) => p.attributes.placementType === placementType && p.relationships.image?.data?.id === id)) {
			await api("/appAssetLibraryPlacements", "POST", {
				type: "appAssetLibraryPlacements",
				attributes: { placementType, placementGroup: "DEFAULT_PROFILE" },
				relationships: {
					appStoreVersionLocalization: { data: { type: page.type, id: page.id } },
					image: { data: { type: "appAssetLibraryImages", id } },
				},
			});
		}
		const check = (await api(path)).data;
		if (
			check.some((p) => p.attributes.placementType === "APP_STORE_SEARCH_RESULTS_ASSET") ||
			!screenshots.every((p) => check.some((x) => x.id === p.id)) ||
			!check.some(
				(p) =>
					p.attributes.placementType === placementType &&
					p.relationships.image?.data?.id === id &&
					["ACTIVE", "PARENT_PREPARE_FOR_SUBMISSION"].includes(p.attributes.state),
			)
		)
			throw Error("Verify header " + page.attributes.locale);
		console.log(page.attributes.locale, "verified header and screenshot fallback");
	}
	async function subtitle(loc) {
		const subtitle = subtitles[loc.attributes.locale];
		if (!subtitle || loc.attributes.subtitle === subtitle) return;
		const result = await api("/appInfoLocalizations/" + loc.id, "PATCH", { type: loc.type, id: loc.id, attributes: { subtitle } });
		if (result.data.attributes.subtitle !== subtitle) throw Error("Subtitle mismatch");
	}
	await place(pages.shift());
	for (const [items, fn] of [
		[locales, subtitle],
		[pages, place],
	])
		for (let i = 0; i < items.length; i += 4) await Promise.all(items.slice(i, i + 4).map(fn));
}
