import { readSubtitleTrack, rememberSubtitles, type SubtitleTrack } from "../util/insightsSubtitles";
import { alignSecondaryCues, bilingualEvents, preferredTrack, styledTrack } from "../../util/subtitleTracks";
import { parseCues, type Json3 } from "../../util/subtitleExport";
import { watchVideoId } from "../../util/watchVideoId";
import { clearCaptionTranslations, trackCaptionTranslations } from "../util/captionTranslation";
import { createLogger } from "@/logger";
import type { Plugin } from "../types";
import xmlHttpRequestHooker from "../xmlHttpRequestHooker";
import { escapeTextForTranslate, isTargetLanguage, googleTranslate, translatedHtmlToText } from "../util/translate";
import config from "../config";
import { activePlayer } from "../shared/player";
import { resetObservedCaption } from "./player-subtitle-language";

const logger = createLogger("Subtitle tracks");

function refreshSubtitles() {
	const player = activePlayer.player;
	if (!player?.isSubtitlesOn()) return;
	resetObservedCaption();
	const id = player.getVideoData?.()?.video_id;
	player.toggleSubtitles();
	setTimeout(() => {
		if (activePlayer.player === player && player.getVideoData?.()?.video_id === id) player.toggleSubtitlesOn();
	}, 100);
}

let controller: AbortController | undefined;

function stopCaptions() {
	if (!controller) return;
	clearCaptionTranslations();
	controller.abort();
	controller = undefined;
	delete xmlHttpRequestHooker.hooks.translateTimedtext;
	if (!Object.keys(xmlHttpRequestHooker.hooks).length) localStorage.removeItem("YTTweak-EnableXMLHttpRequestHooker");
	refreshSubtitles();
}

async function composeCaptions(data: Json3, url: URL, signal: AbortSignal) {
	const id = url.searchParams.get("v");
	const languageCode = url.searchParams.get("lang");
	if (!id || !languageCode || signal.aborted || !Array.isArray(data?.events) || !data.events.length) return data;
	rememberSubtitles(url, data);
	const record = trackCaptionTranslations(url);
	const translated = url.searchParams.get("tlang");
	if (
		styledTrack(data) ||
		(translated && !config.get("player.settings.secondaryEnabled")) ||
		url.searchParams.has("sq") ||
		url.searchParams.has("seq")
	)
		return data;

	const player = activePlayer.player;
	const response = player?.getPlayerResponse?.();
	const canRead =
		player && response?.videoDetails?.videoId === id && watchVideoId(location.href) === id && location.pathname === "/watch";
	const tracks: SubtitleTrack[] = canRead ? [...(response?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [])] : [];
	const kind = url.searchParams.get("kind") || "";
	const current = tracks.find((t) => t.languageCode === languageCode && (t.kind || "") === kind) ?? {
		languageCode,
		kind,
		baseUrl: url.href,
		vssId: "",
	};
	if (!tracks.includes(current)) tracks.push(current);
	const primary = preferredTrack(tracks, config.get("player.settings.subtitleLanguages")) ?? current;
	const secondary = config.get("player.settings.secondaryEnabled")
		? preferredTrack(
				tracks.filter((t) => t !== primary),
				config
					.get("player.settings.secondaryLanguages")
					.filter((code) => typeof primary !== "string" || code !== primary + ":translate"),
			)
		: undefined;
	if (primary === current && !secondary) return data;
	const timeout = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
	const read = async (track: SubtitleTrack) => {
		if (track === current && !translated) return data;
		if (!canRead) return;
		const result = await readSubtitleTrack(player, id, track, "", timeout);
		if (typeof result !== "string" && !styledTrack(result)) return result;
	};
	const primarySource = typeof primary !== "string" ? primary : secondary && typeof secondary !== "string" ? secondary : current;
	const secondarySource = typeof secondary === "object" ? secondary : primarySource;
	const [first, second] = await Promise.all([read(primarySource), secondarySource === primarySource ? undefined : read(secondarySource)]);
	if (!first || signal.aborted || (canRead && watchVideoId(location.href) !== id)) return data;
	const base = parseCues(first, primarySource.kind === "asr");
	if (!base.length) return data;
	const translate = async (target: string) => {
		if (translated === target) return parseCues(data, false);
		if (isTargetLanguage(primarySource.languageCode, target)) return base;
		const texts = base.map((cue) => escapeTextForTranslate(cue.text));
		const [translations] = await googleTranslate(texts, primarySource.languageCode, target === "zh" ? "zh-CN" : target, true, signal);
		return base.map((cue, i) => ({ ...cue, text: translatedHtmlToText(translations[i] ?? "", "").trim() })).filter((cue) => cue.text);
	};
	const mainLanguage = typeof primary === "string" ? primary : primary.languageCode;
	let additional: typeof base | Promise<typeof base> = [];
	if (typeof secondary === "string") {
		if (!isTargetLanguage(mainLanguage, secondary)) additional = translate(secondary);
	} else if (secondary === primarySource) additional = base;
	else if (second) additional = parseCues(second, secondarySource.kind === "asr");
	const [upper, lower] = await Promise.all([typeof primary === "string" ? translate(primary) : base, additional]);
	if (signal.aborted || (canRead && watchVideoId(location.href) !== id)) return data;
	if (!upper.length) return first;
	if (!lower.length && upper === base) return first;
	if (upper === lower) return first;
	const manual = typeof primary === "object" && typeof secondary === "object" && primary.kind !== "asr" && secondary.kind !== "asr";
	return { events: bilingualEvents(upper, manual ? alignSecondaryCues(upper, lower) : lower, record) };
}

export default {
	"player.settings.secondaryLanguages": {
		configUpdate(previous, next) {
			return (
				previous["player.settings.subtitleLanguages"] !== next["player.settings.subtitleLanguages"] ||
				previous["player.settings.secondaryEnabled"] !== next["player.settings.secondaryEnabled"]
			);
		},
		enable() {
			if (
				!config.get("player.settings.secondaryEnabled") &&
				!config.get("player.settings.subtitleLanguages").some((code) => code.endsWith(":translate"))
			) {
				stopCaptions();
				return;
			}
			controller?.abort();
			controller = new AbortController();
			const { signal } = controller;
			xmlHttpRequestHooker.init();
			xmlHttpRequestHooker.addHook("translateTimedtext", {
				match: "/api/timedtext",
				mutator: true,
				async handler(data: Json3, url) {
					try {
						return await composeCaptions(data, new URL(url, location.origin), signal);
					} catch (error) {
						if (!signal.aborted) logger.warn("Could not compose captions", error);
						return data;
					}
				},
			});
			refreshSubtitles();
		},
		disable: stopCaptions,
	},
} as Record<string, Plugin>;
