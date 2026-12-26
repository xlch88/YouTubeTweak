import { widgets, type WidgetButton, type ButtonId } from "./util/functionButtons";
import type { barStyles, directions, paletteOptions } from "./util/visualizer";
import type { SubtitleAppearance } from "./util/subtitleStyle";
import { normalizeFilters, type FilterRule } from "./util/filters";
import { normalizeShortcutItems, type KeyboardShortcutItem } from "./util/shortcuts";

export enum VideoQuality {
	highres = "8K (4320p)",
	hd2160 = "4K (2160p)",
	hd1440 = "1440p",
	hd1080 = "1080p",
	hd720 = "720p",
	large = "480p",
	medium = "360p",
	small = "240p",
	tiny = "144p",
}

export const speedOptions = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 5, 10] as const;
type MiniPlayerSize = `${number}x${number}`;
type MiniPlayerPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export type PlayerHideButtonMode = "auto" | "hide" | "show";
export type PlayerButtonCollapseMode = "never" | "always" | "auto";
export type PlayerNetworkSpeedMode = "off" | "controls" | "both";
export type PlayerNetworkSpeedUnit = "mb" | "auto";

export type { WidgetKey } from "./util/functionButtons";

export type Config = Record<WidgetButton, boolean> & {
	"player.ui.functionButtons.order": ButtonId[];
	"player.ui.enableSpeedButtons": boolean;
	"player.ui.showPitchButton": boolean;
	"player.ui.collapseSpeedButtons": PlayerButtonCollapseMode;
	"player.ui.enableSpeedSlider": boolean;
	"player.ui.speedSliderWheelMode": "speedButtons" | "custom";
	"player.ui.speedSliderStep": number;
	"player.ui.speedButtons": Array<(typeof speedOptions)[number]>;
	"player.ui.enableVolumeBooster": boolean;
	"player.ui.inPageFullscreen": boolean;
	"player.ui.hideButton.autoplay": PlayerHideButtonMode;
	"player.ui.hideButton.subtitles": PlayerHideButtonMode;
	"player.ui.hideButton.settings": PlayerHideButtonMode;
	"player.ui.hideButton.miniPlayer": PlayerHideButtonMode;
	"player.ui.hideButton.pip": PlayerHideButtonMode;
	"player.ui.hideButton.size": PlayerHideButtonMode;
	"player.ui.hideButton.remote": PlayerHideButtonMode;
	"player.ui.hideButton.fullscreen": PlayerHideButtonMode;
	"player.ui.hideCeElement": boolean;
	"player.ui.progress.enable": boolean;
	"player.ui.progress.height": number;
	"player.ui.progress.enableTag": boolean;
	"player.ui.progress.tagFontSize": number;
	"player.ui.progress.tagPosition": "bottom-left" | "bottom-right" | "top-left" | "top-right";
	"player.ui.progress.tagOffset": number;
	"player.miniPlayer.enable": boolean;
	"player.miniPlayer.showReturnButton": boolean;
	"player.miniPlayer.size": MiniPlayerSize;
	"player.miniPlayer.position": MiniPlayerPosition;
	"player.miniPlayer.offset": number | { x: number; y: number };
	"player.miniPlayer.triggerOffset": number;
	"player.settings.lockQuality": boolean;
	"player.settings.lockQuality.value": keyof typeof VideoQuality;
	"music.speed": boolean;
	"music.showPitchButton": boolean;
	"music.saveSpeed": boolean;
	"music.wheel": boolean;
	"music.saveVolume": boolean;
	"music.gain": boolean;
	"music.saveGain": boolean;
	"music.disableLeavePrompt": boolean;
	"player.settings.saveSpeed": boolean;
	"player.settings.saveSpeedByChannel": boolean;
	"player.settings.keepMusicVideosAtNormalSpeed": boolean;
	"player.settings.autoPitchForMusic": boolean;
	"player.settings.saveSubtitleStatus": boolean;
	"player.settings.saveSubtitleStatusByChannel": boolean;
	"player.settings.saveSubtitleLanguageByVideo": boolean;
	"player.settings.shortsCaptionsBottom": boolean;
	"player.settings.subtitleStyle": boolean;
	"player.settings.subtitleAppearance": SubtitleAppearance;
	"player.settings.secondaryAppearance": SubtitleAppearance | "inherit";
	"player.settings.subtitleTranslation": boolean;
	"player.settings.subtitleBilingual": boolean;
	"player.settings.subtitleTarget": string;
	"player.settings.subtitlePreferNative": boolean;
	"player.settings.subtitleSwap": boolean;
	"player.settings.subtitleCustom": boolean;
	"player.settings.subtitleSourceLanguages": string[];
	"player.settings.subtitleLanguages": string[];
	"player.settings.secondaryEnabled": boolean;
	"player.settings.secondaryLanguages": string[];
	"player.settings.nonStop": boolean;
	"player.settings.volumeBalance": boolean;
	"player.settings.volumeBooster": boolean;
	"player.settings.allowVolumeReduction": boolean;
	"player.settings.volumeBoosterMultiplier": number;
	"player.ui.functionButtons.enableRotateButton": boolean;
	"player.ui.functionButtons.enableMirrorButton": boolean;
	"player.ui.functionButtons.enableScreenshotButton": boolean;
	"player.ui.functionButtons.subtitlePanel": boolean;
	"player.ui.functionButtons.collapseButtons": PlayerButtonCollapseMode;
	"player.ui.buttonsBelowPlayer": boolean;
	"player.ui.enableVideoZoom": boolean;

	"comment.nickname": boolean;
	"comment.blockedUsers": string;
	"comment.autoShowMore": boolean;
	"comment.hideMusic": boolean;
	"comment.autoTranslate": boolean;
	"comment.showManualTranslateButtonForSkippedLanguages": boolean;
	"comment.lineByLineTranslate": boolean;
	"comment.targetLanguage": string;
	"comment.neverTranslateLanguages": string[];

	"translate.enable.videoListTitle": boolean;
	"translate.enable.videoTitle": boolean;
	"translate.enable.lyrics": boolean;
	"translate.enable.videoDescription": boolean;
	"translate.enable.videoSummary": boolean;

	"index.videoPerRow.enable": boolean;
	"index.videoPerRow.count": 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
	"other.playerNetworkSpeed.mode": PlayerNetworkSpeedMode;
	"other.playerNetworkSpeed.unit": PlayerNetworkSpeedUnit;
	"other.playerNetworkSpeed.trackPageTraffic": boolean;
	"other.premiumLogo.enable": boolean;
	"other.logoCountryCode": string;
	"other.antiAD.enable": boolean;
	"other.antiAD.enableMerch": boolean;
	"other.antiAD.enableSurvey": boolean;
	"other.antiAD.hideAppBanner": boolean;
	"shorts-blocker.enable.index": boolean;
	"shorts-blocker.enable.watch": boolean;
	"shorts-blocker.enable.menu": boolean;
	"rollback.description": boolean;
	"rollback.compactList": boolean;
	"rollback.titleFont": boolean;
	"rollback.sidebar": boolean;
	"rollback.playerSpacing": "avatar" | "fixed";
	"rollback.bottomGap": number;
	"other.customCss.enable": boolean;
	"other.customCss.music": boolean;
	"other.customCss.value": string;
	"other.multiSave": boolean;
	"other.filters.enable": boolean;
	"other.filters.items": FilterRule[];
	"other.shortcuts.enable": boolean;
	"other.shortcuts.items": KeyboardShortcutItem[];
	"other.widgets.metronome": boolean;
	"other.widgets.metronome.musicOnly": boolean;
	"other.widgets.club": boolean;
	"other.widgets.club.musicOnly": boolean;
	"other.widgets.club.direction": (typeof directions)[number];
	"other.widgets.club.height": number;
	"other.widgets.club.style": (typeof barStyles)[number];
	"other.widgets.club.palette": (typeof paletteOptions)[number];
	"other.widgets.club.motion": boolean;
	"other.widgets.club.glow": boolean;
	"other.widgets.club.spots": boolean;

	"yttweak.enableChromeApiStatusChecker": boolean;
	"yttweak.disableUpdateNotice": boolean;
};

const config: Config = {
	...(Object.fromEntries(widgets.map(({ button }) => [button, false])) as Record<WidgetButton, boolean>),
	"player.ui.functionButtons.order": [],
	"player.ui.enableSpeedButtons": false,
	"player.ui.showPitchButton": true,
	"player.ui.collapseSpeedButtons": "auto",
	"player.ui.enableSpeedSlider": true,
	"player.ui.speedSliderWheelMode": "speedButtons",
	"player.ui.speedSliderStep": 0.25,
	"player.ui.speedButtons": [0.5, 1, 1.5, 2],
	"player.ui.enableVolumeBooster": false,
	"player.ui.inPageFullscreen": false,
	"player.ui.hideButton.autoplay": "auto",
	"player.ui.hideButton.subtitles": "auto",
	"player.ui.hideButton.settings": "auto",
	"player.ui.hideButton.miniPlayer": "auto",
	"player.ui.hideButton.pip": "auto",
	"player.ui.hideButton.size": "auto",
	"player.ui.hideButton.remote": "auto",
	"player.ui.hideButton.fullscreen": "auto",
	"player.ui.hideCeElement": true,
	"player.ui.progress.enable": true,
	"player.ui.progress.height": 2,
	"player.ui.progress.enableTag": true,
	"player.ui.progress.tagFontSize": 12,
	"player.ui.progress.tagPosition": "bottom-left",
	"player.ui.progress.tagOffset": 5,
	"player.miniPlayer.enable": true,
	"player.miniPlayer.showReturnButton": true,
	"player.miniPlayer.size": "480x270",
	"player.miniPlayer.position": "bottom-right",
	"player.miniPlayer.offset": 16,
	"player.miniPlayer.triggerOffset": 48,
	"player.settings.lockQuality": false,
	"player.settings.lockQuality.value": "hd1080",
	"music.speed": false,
	"music.showPitchButton": false,
	"music.saveSpeed": false,
	"music.wheel": false,
	"music.saveVolume": false,
	"music.gain": false,
	"music.saveGain": false,
	"music.disableLeavePrompt": false,
	"player.settings.saveSpeed": true,
	"player.settings.saveSpeedByChannel": true,
	"player.settings.keepMusicVideosAtNormalSpeed": false,
	"player.settings.autoPitchForMusic": false,
	"player.settings.saveSubtitleStatus": true,
	"player.settings.saveSubtitleStatusByChannel": true,
	"player.settings.saveSubtitleLanguageByVideo": false,
	"player.settings.shortsCaptionsBottom": false,
	"player.settings.subtitleStyle": false,
	"player.settings.subtitleAppearance": { color: "#ffffff", background: "#000000", opacity: 0, outline: 8 },
	"player.settings.secondaryAppearance": "inherit",
	"player.settings.subtitleTranslation": false,
	"player.settings.subtitleBilingual": true,
	"player.settings.subtitleTarget": "global",
	"player.settings.subtitlePreferNative": true,
	"player.settings.subtitleSwap": false,
	"player.settings.subtitleCustom": false,
	"player.settings.subtitleSourceLanguages": [],
	"player.settings.subtitleLanguages": [],
	"player.settings.secondaryEnabled": false,
	"player.settings.secondaryLanguages": [],
	"player.settings.nonStop": false,
	"player.settings.volumeBalance": false,
	"player.settings.volumeBooster": false,
	"player.settings.allowVolumeReduction": false,
	"player.settings.volumeBoosterMultiplier": 2,
	"player.ui.functionButtons.enableRotateButton": false,
	"player.ui.functionButtons.enableMirrorButton": false,
	"player.ui.functionButtons.enableScreenshotButton": false,
	"player.ui.functionButtons.subtitlePanel": false,
	"player.ui.functionButtons.collapseButtons": "auto",
	"player.ui.buttonsBelowPlayer": false,
	"player.ui.enableVideoZoom": false,

	"comment.nickname": true,
	"comment.blockedUsers": "",
	"comment.autoShowMore": true,
	"comment.hideMusic": false,
	"comment.autoTranslate": false,
	"comment.showManualTranslateButtonForSkippedLanguages": true,
	"comment.lineByLineTranslate": true,
	"comment.targetLanguage": "auto",
	"comment.neverTranslateLanguages": [],

	"translate.enable.videoListTitle": false,
	"translate.enable.videoTitle": false,
	"translate.enable.lyrics": false,
	"translate.enable.videoDescription": false,
	"translate.enable.videoSummary": false,

	"index.videoPerRow.enable": false,
	"index.videoPerRow.count": 4,
	"other.playerNetworkSpeed.mode": "off",
	"other.playerNetworkSpeed.unit": "mb",
	"other.playerNetworkSpeed.trackPageTraffic": false,
	"other.premiumLogo.enable": false,
	"other.logoCountryCode": "",
	"other.antiAD.enable": false,
	"other.antiAD.enableMerch": false,
	"other.antiAD.enableSurvey": false,
	"other.antiAD.hideAppBanner": false,
	"shorts-blocker.enable.index": false,
	"shorts-blocker.enable.watch": false,
	"shorts-blocker.enable.menu": false,
	"rollback.description": false,
	"rollback.compactList": false,
	"rollback.titleFont": false,
	"rollback.sidebar": false,
	"rollback.playerSpacing": "avatar",
	"rollback.bottomGap": 92,
	"other.customCss.enable": false,
	"other.customCss.music": false,
	"other.customCss.value": "",
	"other.multiSave": true,
	"other.filters.enable": true,
	"other.filters.items": [],
	"other.shortcuts.enable": true,
	"other.shortcuts.items": [],
	"other.widgets.metronome": false,
	"other.widgets.metronome.musicOnly": false,
	"other.widgets.club": false,
	"other.widgets.club.musicOnly": false,
	"other.widgets.club.direction": "bottom",
	"other.widgets.club.height": 40,
	"other.widgets.club.style": "segments",
	"other.widgets.club.palette": "neon",
	"other.widgets.club.motion": true,
	"other.widgets.club.glow": true,
	"other.widgets.club.spots": true,

	"yttweak.enableChromeApiStatusChecker": true,
	"yttweak.disableUpdateNotice": false,
};

export function normalizeConfig(rawConfig: Partial<Config> | Record<string, unknown>) {
	const normalizedConfig = { ...rawConfig } as Record<string, unknown>;
	delete normalizedConfig["player.settings.maxVolume"];
	if ("rollback.playerUI" in normalizedConfig) {
		const layout = normalizedConfig["rollback.playerUI"];
		const compact = layout === true || layout === "2026-06-12";
		normalizedConfig["rollback.description"] ??= compact || layout === "2026-12-12";
		normalizedConfig["rollback.compactList"] ??= compact;
		delete normalizedConfig["rollback.playerUI"];
	}
	if ("player.miniPlayer.offset" in normalizedConfig) {
		const offset = normalizedConfig["player.miniPlayer.offset"];
		if (typeof offset === "number" && Number.isFinite(offset)) {
			normalizedConfig["player.miniPlayer.offset"] = Math.max(0, Math.min(96, offset));
		} else if (offset && typeof offset === "object" && "x" in offset && "y" in offset) {
			normalizedConfig["player.miniPlayer.offset"] = {
				x: typeof offset.x === "number" && Number.isFinite(offset.x) ? Math.max(0, Math.round(offset.x)) : 16,
				y: typeof offset.y === "number" && Number.isFinite(offset.y) ? Math.max(0, Math.round(offset.y)) : 16,
			};
		} else {
			normalizedConfig["player.miniPlayer.offset"] = 16;
		}
	}
	for (const key of [
		"player.settings.subtitleSourceLanguages",
		"player.settings.subtitleLanguages",
		"player.settings.secondaryLanguages",
	] as const) {
		if (!(key in normalizedConfig)) continue;
		const languages = normalizedConfig[key];
		normalizedConfig[key] = Array.isArray(languages)
			? [
					...new Set(
						languages.filter(
							(language): language is string =>
								typeof language === "string" &&
								/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*(?::(?:asr|translate))?$/i.test(language) &&
								(key !== "player.settings.subtitleSourceLanguages" || !/:translate$/i.test(language)),
						),
					),
				]
			: [];
	}
	if ("comment.blockedUsers" in normalizedConfig && typeof normalizedConfig["comment.blockedUsers"] !== "string") {
		normalizedConfig["comment.blockedUsers"] = "";
	}
	for (const key of [
		"player.ui.hideButton.autoplay",
		"player.ui.hideButton.subtitles",
		"player.ui.hideButton.settings",
		"player.ui.hideButton.miniPlayer",
		"player.ui.hideButton.pip",
		"player.ui.hideButton.size",
		"player.ui.hideButton.remote",
		"player.ui.hideButton.fullscreen",
	]) {
		if (normalizedConfig[key] === true) normalizedConfig[key] = "hide";
		if (normalizedConfig[key] === false) normalizedConfig[key] = "auto";
	}
	if (typeof normalizedConfig["other.customCss.value"] !== "string") {
		normalizedConfig["other.customCss.value"] = "";
	}
	if ("other.shortcuts.enable" in normalizedConfig && typeof normalizedConfig["other.shortcuts.enable"] !== "boolean") {
		normalizedConfig["other.shortcuts.enable"] = true;
	}
	if ("other.filters.items" in normalizedConfig)
		normalizedConfig["other.filters.items"] = normalizeFilters(normalizedConfig["other.filters.items"]);
	if ("other.shortcuts.items" in normalizedConfig) {
		normalizedConfig["other.shortcuts.items"] = normalizeShortcutItems(normalizedConfig["other.shortcuts.items"]);
	}
	if (typeof normalizedConfig["other.logoCountryCode"] !== "string") {
		normalizedConfig["other.logoCountryCode"] = "";
	}
	if (!["off", "controls", "both"].includes(String(normalizedConfig["other.playerNetworkSpeed.mode"]))) {
		normalizedConfig["other.playerNetworkSpeed.mode"] = normalizedConfig["other.playerNetworkSpeed.enable"] === true ? "both" : "off";
	}
	if (!["mb", "auto"].includes(String(normalizedConfig["other.playerNetworkSpeed.unit"]))) {
		normalizedConfig["other.playerNetworkSpeed.unit"] = "mb";
	}
	if (typeof normalizedConfig["other.playerNetworkSpeed.trackPageTraffic"] !== "boolean") {
		normalizedConfig["other.playerNetworkSpeed.trackPageTraffic"] = false;
	}
	delete normalizedConfig["other.playerNetworkSpeed.enable"];

	delete normalizedConfig["other.antiAD.enableVideo"];
	delete normalizedConfig["yttweak.telemetryLevel"];
	delete normalizedConfig["yttweak.telemetryClientId"];
	return normalizedConfig as Partial<Config>;
}

export default config;
