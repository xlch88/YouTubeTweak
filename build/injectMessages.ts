import { widgets } from "../src/util/functionButtons";
import type en from "../src/assets/i18n/en-US.json";

// New injection-only strings go in locale.inject. Reuse popup strings here without duplicating translations.
export function metronomeMessages(locale: typeof en) {
	const { description: _, ...metronome } = locale.other?.widgets?.metronome ?? {};
	return Object.fromEntries(Object.entries(metronome).map(([key, value]) => [`metronome_${key}`, value])) as Record<
		`metronome_${keyof typeof metronome}`,
		string
	>;
}

export function coreMessages(locale: typeof en) {
	const buttons = locale.player?.functionButtons?.checkbox;
	const shortcuts = locale.other?.shortcuts?.actions;
	return {
		...locale.inject,
		...(Object.fromEntries(widgets.map(({ message, id }) => [message, locale.other?.widgets?.[id]?.name])) as Record<
			(typeof widgets)[number]["message"],
			string
		>),
		memory_notice_save_failed: locale.memoryNotice?.saveFailed,
		memory_notice_quota: locale.memoryNotice?.quota,
		reload_notice_chrome_api_offline: locale.reloadNotice?.chromeApiOffline,
		reload_notice_on_toggle: locale.reloadNotice?.onToggle,
		reload_notice_current_page: locale.reloadNotice?.currentPage,
		reload_notice_all_youtube_pages: locale.reloadNotice?.allYouTubePages,
		music_speed: locale.player?.playbackSpeed?.title,
		music_gain: locale.player?.volumeBooster?.title,
		pitch_label: locale.player?.playbackSpeed?.followPitch,
		retry_translation: locale.other?.experiments?.retry,
		translate_lyrics: locale.translate?.watch?.checkbox?.lyrics,
		filter_reveal: locale.other?.filters?.reveal,
		rotate: buttons?.enableRotateButton,
		mirror: buttons?.enableMirrorButton,
		screenshot: buttons?.enableScreenshotButton,
		capture_frame: shortcuts?.view?.screenshot,
		in_page_fullscreen: buttons?.inPageFullscreen,
		toggle_in_page_fullscreen: shortcuts?.view?.toggleInPageFullscreen,
		toggle_booster: shortcuts?.audio?.boosterToggle,
		mute: locale.other?.shortcuts?.native?.mute,
		enabled: locale.other?.shortcuts?.list?.enabled,
		off: locale.player?.ui?.networkSpeed?.option?.off,
		close: locale.general?.changelog?.buttons?.close,
		auto_quality: locale.other?.shortcuts?.param?.qualityAuto,
		quality: locale.player?.lockQuality?.title,
		copied: locale.other?.experiments?.copied,
		comments: locale.translate?.comment?.title,
		zoom: locale.player?.videoZoom?.title,
		subtitles: locale.player?.subtitles?.title,
	};
}

export function injectMessages(locale: typeof en) {
	return { ...coreMessages(locale), ...metronomeMessages(locale) };
}

export type MetronomeMessages = ReturnType<typeof metronomeMessages>;
export type CoreMessages = ReturnType<typeof coreMessages>;
export type InjectMessages = ReturnType<typeof injectMessages>;

export function extensionMessages(locale: typeof en, fallback: InjectMessages) {
	const translated = injectMessages(locale);
	const messages: Record<string, { message: string; placeholders?: { app_name: { content: string } } }> = {};
	for (const key of Object.keys(fallback) as (keyof InjectMessages)[]) {
		const value = translated[key];
		messages[key] = {
			message: typeof value === "string" && value.trim() && !value.startsWith("__NEED_TRANSLATE__") ? value : fallback[key],
		};
	}
	messages.reload_notice_chrome_api_offline.placeholders = { app_name: { content: "$1" } };
	return messages;
}
