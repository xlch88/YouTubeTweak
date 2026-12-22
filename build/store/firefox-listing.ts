import { readFileSync } from "node:fs";

export const languages = {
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

type Translations = Record<string, string>;

export function firefoxListing() {
	const name: Translations = {};
	const summary: Translations = {};
	for (const [lang, locale] of Object.entries(languages)) {
		const { manifest } = JSON.parse(readFileSync(new URL("../../src/assets/i18n/" + locale + ".json", import.meta.url), "utf8"));
		// The Russian manifest title exceeds AMO's 50-character limit.
		name[lang] = lang === "ru" ? "YouTube Tweak – Скорость, субтитры и оформление" : manifest.name.trim();
		summary[lang] = manifest.description.trim();
		for (const [field, text, limit] of [
			["name", name[lang], 50],
			["summary", summary[lang], 250],
		] as const) {
			if (!text || [...text].length > limit || /NEED_TRANSLATE|\uFFFD|[\r\n]/.test(text))
				throw Error(`Invalid AMO ${field} for ${locale} (expected 1–${limit} characters)`);
		}
	}
	return { name, summary };
}

// AMO renders plain URLs as outgoing links and strips ZWNJ and emoji variation selectors.
export const listingText = (value?: string) =>
	value
		?.replace(/[\r\u200c\ufe0f]/g, "")
		.trim()
		.replace(
			/<a href="https:\/\/prod\.outgoing\.prod\.webservices\.mozgcp\.net\/v1\/[a-f0-9]+\/([^"]+)" rel="nofollow">([^<]+)<\/a>/g,
			(link, target, label) => (decodeURIComponent(target) === label ? label : link),
		);

// AMO preserves translations omitted from PATCH, including locales managed outside this repo.
export function listingChanges(addon: Record<string, unknown>, expected: Record<string, Translations>) {
	const patch: Record<string, Translations> = {};
	for (const [field, translations] of Object.entries(expected)) {
		const current = addon[field] as Translations | undefined;
		for (const [lang, value] of Object.entries(translations)) {
			if (listingText(current?.[lang]) !== listingText(value)) (patch[field] ??= {})[lang] = value;
		}
	}
	return patch;
}
