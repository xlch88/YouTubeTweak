import { functionButtons } from "./functionButtons";
import { barStyles, directions, paletteOptions } from "./visualizer";
import { volumeMultipliers } from "./volumeBooster";
import defaults, { normalizeConfig, speedOptions, VideoQuality, type Config } from "../defaultConfig";

function integerInRange(value: unknown, min: number, max: number) {
	return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function validSetting(key: keyof Config, value: unknown, normalized: Partial<Config>) {
	if (key.startsWith("player.ui.hideButton.")) {
		return typeof value === "boolean" || value === "auto" || value === "hide" || value === "show";
	}
	switch (key) {
		case "player.ui.functionButtons.order":
			return (
				Array.isArray(value) &&
				new Set(value).size === value.length &&
				value.every((id) => functionButtons.some((item) => item.icon === id))
			);
		case "other.widgets.club.height":
			return integerInRange(value, 5, 100);
		case "other.widgets.club.direction":
			return directions.some((direction) => direction === value);
		case "other.widgets.club.style":
			return barStyles.some((style) => style === value);
		case "other.widgets.club.palette":
			return paletteOptions.some((option) => option === value);
		case "rollback.playerSpacing":
			return value === "avatar" || value === "fixed";
		case "rollback.bottomGap":
			return integerInRange(value, 0, 1000);
		case "player.ui.collapseSpeedButtons":
		case "player.ui.functionButtons.collapseButtons":
			return value === "auto" || value === "always" || value === "never";
		case "player.ui.speedSliderWheelMode":
			return value === "speedButtons" || value === "custom";
		case "player.ui.speedSliderStep":
			return typeof value === "number" && value >= 0.0001 && value <= 10;
		case "player.ui.speedButtons":
			return Array.isArray(value) && value.every((speed) => speedOptions.includes(speed));
		case "player.ui.progress.height":
			return integerInRange(value, 1, 20);
		case "player.ui.progress.tagFontSize":
			return integerInRange(value, 8, 48);
		case "player.ui.progress.tagOffset":
			return integerInRange(value, 0, 200);
		case "player.ui.progress.tagPosition":
			return typeof value === "string" && /^(top|bottom)-(left|right)$/.test(value);
		case "player.miniPlayer.position":
			return typeof value === "string" && /^(top|bottom)-(left|center|right)$/.test(value);
		case "player.miniPlayer.size":
			return (
				typeof value === "string" &&
				/^[1-9]\d*x[1-9]\d*$/.test(value) &&
				value.split("x").every((n) => Number.isSafeInteger(Number(n)))
			);
		case "player.miniPlayer.offset":
			if (typeof value === "number") return value >= 0 && value <= 96;
			return (
				value !== null &&
				typeof value === "object" &&
				"x" in value &&
				"y" in value &&
				[value.x, value.y].every((n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
			);
		case "player.miniPlayer.triggerOffset":
			return integerInRange(value, 0, 400);
		case "player.settings.lockQuality.value":
			return typeof value === "string" && Object.hasOwn(VideoQuality, value);
		case "player.settings.subtitleAppearance":
		case "player.settings.secondaryAppearance":
			if (key === "player.settings.secondaryAppearance" && value === "inherit") return true;
			return (
				value !== null &&
				typeof value === "object" &&
				Object.keys(value).every((key) =>
					[
						"color",
						"background",
						"opacity",
						"outline",
						"bold",
						"scale",
						"font",
						"outlineColor",
						"shadowColor",
						"shadowOpacity",
						"shadowBlur",
						"shadowX",
						"shadowY",
					].includes(key),
				) &&
				(!("bold" in value) || typeof value.bold === "boolean") &&
				(!("scale" in value) || integerInRange(value.scale, 60, 200)) &&
				(!("font" in value) || (typeof value.font === "string" && /^[^\p{Cc}]{0,128}$/u.test(value.font))) &&
				(!("outlineColor" in value) || (typeof value.outlineColor === "string" && /^#[a-f0-9]{6}$/i.test(value.outlineColor))) &&
				(!("shadowColor" in value) || (typeof value.shadowColor === "string" && /^#[a-f0-9]{6}$/i.test(value.shadowColor))) &&
				(!("shadowOpacity" in value) || integerInRange(value.shadowOpacity, 0, 100)) &&
				(!("shadowBlur" in value) || integerInRange(value.shadowBlur, 0, 50)) &&
				(!("shadowX" in value) || integerInRange(value.shadowX, -50, 50)) &&
				(!("shadowY" in value) || integerInRange(value.shadowY, -50, 50)) &&
				"color" in value &&
				typeof value.color === "string" &&
				/^#[a-f0-9]{6}$/i.test(value.color) &&
				"background" in value &&
				typeof value.background === "string" &&
				/^#[a-f0-9]{6}$/i.test(value.background) &&
				"opacity" in value &&
				integerInRange(value.opacity, 0, 100) &&
				"outline" in value &&
				integerInRange(value.outline, 0, 40)
			);
		case "player.settings.subtitleSourceLanguages":
		case "player.settings.secondaryLanguages":
		case "player.settings.subtitleLanguages": {
			const languages = new Set(normalized[key]);
			return Array.isArray(value) && value.every((code) => languages.has(code));
		}
		case "player.settings.volumeBoosterMultiplier":
			return typeof value === "number" && volumeMultipliers.includes(value);
		case "player.settings.subtitleTarget":
			return typeof value === "string" && (value === "global" || /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(value));
		case "comment.targetLanguage":
			return typeof value === "string" && (value === "auto" || /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(value));
		case "comment.neverTranslateLanguages":
			return (
				Array.isArray(value) && value.every((code) => typeof code === "string" && /^[a-z]{2,3}([_-][a-z0-9]{2,8})*\*?$/i.test(code))
			);
		case "index.videoPerRow.count":
			return integerInRange(value, 1, 15);
		case "other.playerNetworkSpeed.mode":
			return value === "off" || value === "controls" || value === "both";
		case "other.playerNetworkSpeed.unit":
			return value === "auto" || value === "mb";
		case "other.filters.items":
			return Array.isArray(value) && value.length === normalized[key]?.length;
		case "other.shortcuts.items":
			return (
				Array.isArray(value) &&
				value.length === normalized[key]?.length &&
				value.every(
					(item) =>
						item &&
						typeof item === "object" &&
						(item.enabled === undefined || typeof item.enabled === "boolean") &&
						(item.value === undefined || typeof item.value === "string" || typeof item.value === "number"),
				)
			);
		default:
			return typeof value === typeof defaults[key];
	}
}

// Imports must be all-or-nothing. When reading old storage, keep the remaining usable settings.
export function parseSettings(input: unknown, strict = false): Partial<Config> {
	if (!input || typeof input !== "object" || Array.isArray(input)) {
		if (strict) throw new Error("Invalid settings");
		return {};
	}
	const raw = { ...(input as Record<string, unknown>) };
	if (!("player.settings.subtitleSourceLanguages" in raw) && Array.isArray(raw["player.settings.subtitleLanguages"])) {
		const primary = raw["player.settings.subtitleLanguages"];
		const secondary = raw["player.settings.secondaryLanguages"];
		if ("translate.enable.timedtext" in raw || (!strict && !("player.settings.secondaryEnabled" in raw))) {
			// Save the original source order before migrating the old translation settings into two lists.
			raw["player.settings.subtitleSourceLanguages"] = primary;
		} else if ("player.settings.secondaryEnabled" in raw && Array.isArray(secondary)) {
			// Earlier upgrades moved the original source list below the translated track.
			const original = primary.some((code) => typeof code === "string" && code.endsWith(":translate")) ? secondary : primary;
			raw["player.settings.subtitleSourceLanguages"] = original.filter(
				(code) => typeof code === "string" && !code.endsWith(":translate"),
			);
		}
	}
	// Old installs followed the native source. Keep their preferences even when translation was off.
	if ("translate.enable.timedtext" in raw && !("player.settings.secondaryEnabled" in raw)) {
		const enabled = raw["translate.enable.timedtext"] === true;
		const primary = raw["translate.timedtext.primary"];
		const secondary = raw["translate.timedtext.secondary"];
		const target = raw["comment.targetLanguage"];
		const lang = (typeof target === "string" && target !== "auto" ? target : globalThis.navigator?.language || "en").replaceAll(
			"_",
			"-",
		);
		const bilingual = enabled && raw["translate.timedtext.mode"] !== "translationOnly";
		raw["player.settings.subtitleTranslation"] = enabled;
		raw["player.settings.subtitleBilingual"] = raw["translate.timedtext.mode"] !== "translationOnly";
		raw["player.settings.subtitleTarget"] = "global";
		raw["player.settings.subtitlePreferNative"] ??= false;
		raw["player.settings.subtitleCustom"] = false;
		raw["player.settings.secondaryEnabled"] = bilingual;
		raw["player.settings.secondaryLanguages"] =
			Array.isArray(secondary) && secondary.length ? secondary : enabled ? (raw["player.settings.subtitleLanguages"] ?? []) : [];
		if (enabled) {
			const languages = bilingual && Array.isArray(primary) && primary.length ? primary : [lang, lang.split("-")[0]];
			const translation = String(languages[0]).split(":")[0];
			raw["player.settings.subtitleLanguages"] = [...new Set([...languages, translation + ":translate"])];
		}
	} else if (
		!("player.settings.subtitleTranslation" in raw) &&
		"player.settings.secondaryEnabled" in raw &&
		(!strict || "player.settings.subtitleLanguages" in raw)
	) {
		// Backups from the dual-list version stored the translation target as a ranked source.
		const primary = raw["player.settings.subtitleLanguages"];
		const secondary = raw["player.settings.secondaryLanguages"];
		const target = [
			...(Array.isArray(primary) ? primary : []),
			...(raw["player.settings.secondaryEnabled"] && Array.isArray(secondary) ? secondary : []),
		].find((code) => typeof code === "string" && code.endsWith(":translate"));
		raw["player.settings.subtitleTranslation"] = raw["player.settings.secondaryEnabled"] === true || !!target;
		raw["player.settings.subtitleBilingual"] = !target || raw["player.settings.secondaryEnabled"] === true;
		if (target) raw["player.settings.subtitleTarget"] = target.split(":")[0];
	}
	if ("player.settings.translationAppearance" in raw && !("player.settings.secondaryAppearance" in raw)) {
		const translated = raw["player.settings.translationAppearance"];
		if (translated !== "inherit" && raw["player.settings.secondaryEnabled"]) {
			raw["player.settings.secondaryAppearance"] =
				raw["player.settings.subtitleAppearance"] ?? defaults["player.settings.subtitleAppearance"];
			raw["player.settings.subtitleAppearance"] = translated;
		} else if (translated !== "inherit") raw["player.settings.secondaryAppearance"] = translated;
	}
	for (const key of [
		"translate.enable.timedtext",
		"translate.timedtext.mode",
		"translate.timedtext.primary",
		"translate.timedtext.secondary",
		"player.settings.translationAppearance",
	])
		delete raw[key];
	if (strict && Object.hasOwn(raw, "other.playerNetworkSpeed.enable") && typeof raw["other.playerNetworkSpeed.enable"] !== "boolean")
		throw new Error("Invalid setting: other.playerNetworkSpeed.enable");
	if (
		strict &&
		Object.hasOwn(raw, "rollback.playerUI") &&
		![true, false, "off", "2026-06-12", "2026-12-12"].some((layout) => layout === raw["rollback.playerUI"])
	)
		throw new Error("Invalid setting: rollback.playerUI");
	const direction = raw["other.widgets.club.direction"];
	if (typeof direction === "string" && /^(top|bottom)-(left|right)$/.test(direction))
		raw["other.widgets.club.direction"] = defaults["other.widgets.club.direction"];
	const normalized = normalizeConfig(raw);
	// Preserve unknown fields already in sync storage, but never import them from a file.
	const settings: Record<string, unknown> = strict ? {} : normalized;
	for (const key of Object.keys(defaults) as (keyof Config)[]) {
		if (!Object.hasOwn(raw, key)) {
			// Do not copy defaults synthesized by normalizeConfig into a partial import.
			if ((key === "rollback.description" || key === "rollback.compactList") && Object.hasOwn(raw, "rollback.playerUI"))
				settings[key] = normalized[key];
			if (key === "other.playerNetworkSpeed.mode" && typeof raw["other.playerNetworkSpeed.enable"] === "boolean")
				settings[key] = normalized[key];
			continue;
		}
		if (!validSetting(key, strict ? raw[key] : normalized[key], normalized)) {
			if (strict) throw new Error("Invalid setting: " + key);
			delete settings[key];
			continue;
		}
		settings[key] = normalized[key];
	}
	return settings;
}

export function mergeSettings(input: unknown): Config {
	return { ...defaults, ...parseSettings(input) };
}
