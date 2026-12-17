import { functionButtons } from "./functionButtons";
import { barStyles, paletteOptions } from "./visualizer";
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
		case "player.settings.subtitleLanguages": {
			const languages = new Set(normalized[key]);
			return Array.isArray(value) && value.every((code) => languages.has(code));
		}
		case "player.settings.volumeBoosterMultiplier":
			return typeof value === "number" && volumeMultipliers.includes(value);
		case "comment.targetLanguage":
			return typeof value === "string" && (value === "auto" || /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(value));
		case "comment.neverTranslateLanguages":
			return (
				Array.isArray(value) && value.every((code) => typeof code === "string" && /^[a-z]{2,3}([_-][a-z0-9]{2,8})*\*?$/i.test(code))
			);
		case "translate.timedtext.mode":
			return value === "bilingual" || value === "translationOnly";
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
	const raw = input as Record<string, unknown>;
	if (strict && Object.hasOwn(raw, "other.playerNetworkSpeed.enable") && typeof raw["other.playerNetworkSpeed.enable"] !== "boolean")
		throw new Error("Invalid setting: other.playerNetworkSpeed.enable");
	if (
		strict &&
		Object.hasOwn(raw, "rollback.playerUI") &&
		![true, false, "off", "2026-06-12", "2026-12-12"].some((layout) => layout === raw["rollback.playerUI"])
	)
		throw new Error("Invalid setting: rollback.playerUI");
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
