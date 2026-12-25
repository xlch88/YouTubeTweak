import { computed } from "vue";
import { createI18n } from "vue-i18n";
import en from "@/assets/i18n/en-US.json";
import { unpackLocale } from "@/util/popupLocale";
import { UI_LOCALE_STORAGE_KEY, isExtensionIncognito } from "@/util/telemetry";

const i18n = createI18n<[typeof en], string>({
	locale: "en-US",
	fallbackLocale: "en-US",
	messages: { "en-US": en },
});
let requestedLocale = "";

export const compactNumbers = computed(() => new Intl.NumberFormat(i18n.global.locale, { notation: "compact" }));
export const relativeTime = computed(() => new Intl.RelativeTimeFormat(i18n.global.locale));

export const locales: Record<string, string> = {
	"zh-CN": "简体中文 (Simplified Chinese)",
	"zh-TW": "繁體中文 (Traditional Chinese)",
	"ja-JP": "日本語 (Japanese)",
	"es-ES": "Español (Spanish)",
	"en-US": "English (US)",
	"de-DE": "Deutsch (German)",
	"fr-FR": "Français (French)",
	"ar-SA": "العربية (Arabic)",
	"bn-BD": "বাংলা (Bengali)",
	"hi-IN": "हिन्दी (Hindi)",
	"ko-KR": "한국어 (Korean)",
	"pa-PK": "پنجابی (Punjabi)",
	"pt-BR": "Português (Portuguese)",
	"ru-RU": "Русский (Russian)",
	"uk-UA": "Українська (Ukrainian)",
	"id-ID": "Bahasa Indonesia (Indonesian)",
	"vi-VN": "Tiếng Việt (Vietnamese)",
	"it-IT": "Italiano (Italian)",
	"tr-TR": "Türkçe (Turkish)",
	"fa-IR": "فارسی (Persian)",
	"th-TH": "ไทย (Thai)",
	"ms-MY": "Bahasa Melayu (Malay)",
	"ta-IN": "தமிழ் (Tamil)",
	"mr-IN": "मराठी (Marathi)",
	"te-IN": "తెలుగు (Telugu)",
};

export function resolveLocale(saved: string | null, languages: readonly string[]) {
	if (saved && Object.hasOwn(locales, saved)) return saved;
	for (const tag of languages) {
		let locale: Intl.Locale;
		try {
			locale = new Intl.Locale(tag.replaceAll("_", "-"));
		} catch {
			continue;
		}
		if (Object.hasOwn(locales, locale.baseName)) return locale.baseName;
		if (locale.language === "zh") return locale.maximize().script === "Hant" ? "zh-TW" : "zh-CN";
		const match = Object.keys(locales).find((key) => key.startsWith(locale.language + "-"));
		if (match) return match;
	}
	return "en-US";
}

export async function initI18n() {
	const lang = import.meta.env?.MODE === "demo" && new URLSearchParams(location.search).get("lang");
	await setLocale(resolveLocale(localStorage.getItem("lang"), lang ? [lang, ...navigator.languages] : navigator.languages));
	return i18n;
}

function cleanNeedTranslate(messages: Record<string, any>) {
	for (const [key, value] of Object.entries(messages)) {
		if (typeof value === "string" && value.startsWith("__NEED_TRANSLATE__")) {
			delete messages[key];
		} else if (value && typeof value === "object") {
			cleanNeedTranslate(value);
		}
	}
}

export async function setLocale(requested: string) {
	requestedLocale = requested;
	let locale = Object.hasOwn(locales, requested) ? requested : "en-US";
	if (!i18n.global.availableLocales.includes(locale)) {
		try {
			let messages = (await import(`@/assets/i18n/${locale}.json`)).default;
			if (Array.isArray(messages)) messages = unpackLocale(en, messages);
			else cleanNeedTranslate(messages);
			i18n.global.setLocaleMessage(locale, messages);
		} catch (error) {
			console.warn(`[i18n] Failed to load locale ${locale}, falling back to en-US.`, error);
			locale = "en-US";
		}
		if (requested !== requestedLocale) return;
	}
	i18n.global.locale = locale;
	document.documentElement.lang = locale;
	document.documentElement.dir = new Intl.Locale(locale).maximize().script === "Arab" ? "rtl" : "ltr";
	localStorage.setItem("lang", locale);
	if (import.meta.env?.MODE !== "demo" && !isExtensionIncognito() && typeof browser !== "undefined" && browser.storage?.local?.set) {
		browser.storage.local.set({ [UI_LOCALE_STORAGE_KEY]: locale }).catch(() => {});
	}
}
