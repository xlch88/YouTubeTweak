import { readSubtitleTrack, rememberSubtitles, type SubtitleTrack } from "../util/insightsSubtitles";
import {
	alignSecondaryCues,
	bilingualEvents,
	bilingualCaptions,
	flattenCaptionStyles,
	needsCaptionComposition,
	needsCaptionHook,
	preferredTrack,
	removeEmbeddedLines,
	styledTrack,
	translateStyledTrack,
} from "../../util/subtitleTracks";
import { parseCues, type Json3 } from "../../util/subtitleExport";
import { watchVideoId } from "../../util/watchVideoId";
import { clearCaptionTranslations, rankedCaptions, rememberCaptionLayout, trackCaptionTranslations } from "../util/captionTranslation";
import { createLogger } from "@/logger";
import type { Plugin } from "../types";
import xmlHttpRequestHooker from "../xmlHttpRequestHooker";
import {
	escapeTextForTranslate,
	isTargetLanguage,
	googleTranslate,
	translatedHtmlToText,
	subtitleTargetLanguage,
	shouldSkipAutoTranslation,
} from "../util/translate";
import config from "../config";
import { activePlayer } from "../shared/player";
import { refreshSubtitles } from "./player-subtitle-language";

const logger = createLogger("Subtitle tracks");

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
	const custom = config.get("player.settings.subtitleCustom");
	if (url.searchParams.has("sq") || url.searchParams.has("seq")) return data;
	// Keep the export cache pristine. Only the player's copy should lose authored pens.
	const beautify = config.get("player.settings.subtitleStyle");
	if (beautify) data = flattenCaptionStyles(data);
	if (!needsCaptionComposition(config.getAll())) return data;
	if (translated && !(custom && config.get("player.settings.secondaryEnabled"))) return data;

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
	const timeout = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
	const read = async (track: SubtitleTrack) => {
		if (track === current && !translated) return data;
		if (!canRead) return;
		const result = await readSubtitleTrack(player, id, track, "", timeout);
		if (typeof result !== "string") return beautify ? flattenCaptionStyles(result) : result;
	};
	let primary: SubtitleTrack | string;
	let secondary: SubtitleTrack | string | undefined;
	if (custom) {
		({ primary, secondary } = rankedCaptions(tracks, current, config.getAll()));
	} else {
		// The track requested by YouTube is the source, even if a different source was ranked previously.
		const target = subtitleTargetLanguage();
		if (shouldSkipAutoTranslation(languageCode, target)) return data;
		primary = config.get("player.settings.subtitlePreferNative")
			? (preferredTrack(tracks, [target, target.split("-")[0]]) ?? target)
			: target;
		if (bilingualCaptions(config.getAll())) {
			secondary = current;
			if (config.get("player.settings.subtitleSwap")) [primary, secondary] = [secondary, primary];
		}
	}
	if (primary === current && !secondary) return data;
	// When the selected source is YouTube's own translated track, its response already contains the new lower line.
	const translatedSource = translated && typeof primary === "string" && secondary === translated;
	let primarySource = typeof primary !== "string" ? primary : secondary && typeof secondary !== "string" ? secondary : current;
	if (translatedSource) {
		primarySource = { ...current, languageCode: translated, kind: "" };
		secondary = primarySource;
	}
	const secondarySource = typeof secondary === "object" ? secondary : primarySource;
	let [first, second] = await Promise.all([
		translatedSource ? data : read(primarySource),
		secondarySource === primarySource ? undefined : read(secondarySource),
	]);
	if (signal.aborted || (canRead && watchVideoId(location.href) !== id)) return data;
	// YouTube can advertise a track whose timedtext URL has expired. Fall back to translating the current source.
	if (!custom && !first) {
		primary = subtitleTargetLanguage();
		primarySource = current;
		first = data;
		second = undefined;
	} else if (!custom && secondarySource !== primarySource && !second) secondary = subtitleTargetLanguage();
	if (!first) return data;
	const translateTexts = async (texts: string[], target: string) => {
		const [translations] = await googleTranslate(
			texts.map(escapeTextForTranslate),
			primarySource.languageCode,
			target === "zh" ? "zh-CN" : target,
			true,
			signal,
		);
		return translations.map((text) => translatedHtmlToText(text ?? "", "").trim());
	};
	const secondaryTarget = typeof secondary === "string" ? secondary : undefined;
	const primaryTarget = typeof primary === "string" && !isTargetLanguage(primarySource.languageCode, primary) ? primary : undefined;
	const styled = styledTrack(first);
	if (styled) {
		const target = secondaryTarget ?? primaryTarget;
		if (target) {
			const result = await translateStyledTrack(
				first,
				(texts) => translateTexts(texts, target),
				secondaryTarget ? "after" : secondary === primarySource ? "before" : "replace",
				url.searchParams.get("xoaf") === "7",
				primaryTarget && secondaryTarget ? (texts) => translateTexts(texts, primaryTarget) : undefined,
			);
			return signal.aborted || (canRead && watchVideoId(location.href) !== id) ? data : result;
		}
		if (!second) return first;
	}
	if (second && (styled || styledTrack(second))) {
		// Keep the authored layers on their own timeline. Flatten only the companion track.
		const effects = styled ? first : second;
		const companion = removeEmbeddedLines(
			parseCues(effects, false),
			styled ? parseCues(second, secondarySource.kind === "asr") : parseCues(first, primarySource.kind === "asr"),
		);
		if (!companion.length) return effects;
		const plain = styled ? bilingualEvents([], companion, record) : bilingualEvents(companion, []);
		return { ...effects, events: [...(effects.events ?? []), ...plain] };
	}
	const base = parseCues(first, primarySource.kind === "asr");
	if (!base.length) return data;
	const translate = async (target: string) => {
		if (translated === target) return parseCues(data, false);
		if (isTargetLanguage(primarySource.languageCode, target)) return base;
		const translations = await translateTexts(
			base.map((cue) => cue.text),
			target,
		);
		return base.map((cue, i) => ({ ...cue, text: translations[i] })).filter((cue) => cue.text);
	};
	let additional: typeof base | Promise<typeof base> = [];
	if (secondaryTarget) additional = translate(secondaryTarget);
	else if (secondary === primarySource) additional = base;
	else if (second) additional = parseCues(second, secondarySource.kind === "asr");
	const [upper, lower] = await Promise.all([typeof primary === "string" ? translate(primary) : base, additional]);
	if (signal.aborted || (canRead && watchVideoId(location.href) !== id)) return data;
	if (!upper.length) return first;
	if (!lower.length && upper === base) return first;
	if (upper === lower) return first;
	const manual = typeof primary === "object" && typeof secondary === "object" && primary.kind !== "asr" && secondary.kind !== "asr";
	const companion = manual ? alignSecondaryCues(upper, lower) : lower;
	return { events: bilingualEvents(upper, companion.length ? removeEmbeddedLines(upper, companion) : [], record) };
}

export default {
	"player.settings.secondaryLanguages": {
		configUpdate(previous, next) {
			if (
				previous["player.settings.subtitleCustom"] !== next["player.settings.subtitleCustom"] ||
				previous["player.settings.subtitleStyle"] !== next["player.settings.subtitleStyle"]
			)
				return true;
			if (!next["player.settings.subtitleCustom"])
				return (
					previous["player.settings.subtitleTranslation"] !== next["player.settings.subtitleTranslation"] ||
					previous["player.settings.subtitleBilingual"] !== next["player.settings.subtitleBilingual"] ||
					previous["player.settings.subtitleTarget"] !== next["player.settings.subtitleTarget"] ||
					previous["player.settings.subtitlePreferNative"] !== next["player.settings.subtitlePreferNative"] ||
					previous["player.settings.subtitleSwap"] !== next["player.settings.subtitleSwap"] ||
					previous["comment.targetLanguage"] !== next["comment.targetLanguage"] ||
					previous["comment.neverTranslateLanguages"] !== next["comment.neverTranslateLanguages"]
				);
			return (
				previous["player.settings.subtitleLanguages"] !== next["player.settings.subtitleLanguages"] ||
				previous["player.settings.secondaryEnabled"] !== next["player.settings.secondaryEnabled"]
			);
		},
		enable() {
			if (!needsCaptionHook(config.getAll())) {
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
				// Shorts can request the translated track directly. Bilingual playback needs the original cues.
				rewriteUrl(url) {
					if (
						!location.pathname.startsWith("/shorts/") ||
						!url.includes("tlang=") ||
						config.get("player.settings.subtitleCustom") ||
						!bilingualCaptions(config.getAll())
					)
						return url;
					const request = new URL(url, location.origin);
					const params = request.searchParams;
					const target = subtitleTargetLanguage();
					const source = params.get("lang");
					if (
						request.origin !== location.origin ||
						request.pathname !== "/api/timedtext" ||
						!params.get("v") ||
						!source ||
						params.has("sq") ||
						params.has("seq") ||
						!isTargetLanguage(params.get("tlang") ?? "", target) ||
						shouldSkipAutoTranslation(source, target)
					)
						return url;
					// Keep the rest of the signed query byte-for-byte intact.
					return url.replace(/([?&])tlang=[^&]*(&|$)/, (_, prefix, next) => (next ? prefix : ""));
				},
				async handler(data: Json3, url) {
					try {
						const request = new URL(url, location.origin);
						const result = await composeCaptions(data, request, signal);
						if (!signal.aborted && config.get("player.settings.subtitleStyle") && Array.isArray(result?.events))
							rememberCaptionLayout(request, result);
						return result;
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
