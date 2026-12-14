import { rememberSubtitles } from "../util/insightsSubtitles";
import { createLogger } from "@/logger";

import type { Plugin } from "../types";

import xmlHttpRequestHooker from "../xmlHttpRequestHooker";

import {
	escapeTextForTranslate,
	getTargetLanguage,
	isTargetLanguage,
	googleTranslate,
	shouldSkipAutoTranslation,
	translatedHtmlToText,
} from "../util/translate";

import config from "../config";

import { activePlayer } from "../shared/player";

const logger = createLogger("Translate-timedtext");
const TIMEDTEXT_TRANSLATE_MAX_TEXT_LENGTH = 30000;
const textEncoder = new TextEncoder();

type TimedtextResponse = {
	pens?: Array<{
		foForeAlpha?: number;
	}>;
	wpWinPositions: Array<{
		rcRows?: number;
		apPoint?: number;
		ahHorPos?: number;
		avVerPos?: number;
		ccCols?: number;
	}>;
	events?: Array<{
		dDurationMs?: number;
		tStartMs: number;
		id?: number;
		wWinId?: number;
		aAppend?: number;
		wpWinPosId?: number;
		wsWinStyleId?: number;
		segs?: Array<{
			utf8: string;
			pPenId?: number;
			tOffsetMs?: number;
			acAsrConf?: number;
			isSpeakerChange?: number;
		}>;
	}>;
};

async function translateTimedtextItems(texts: string[], srcLang: string, targetLanguage: string, signal: AbortSignal) {
	if (texts.length === 0) return [];

	const batches: string[][] = [];
	let batch: string[] = [];
	let batchTextLength = 0;

	for (const text of texts) {
		const textLength = textEncoder.encode(text).length;

		if (textLength > TIMEDTEXT_TRANSLATE_MAX_TEXT_LENGTH) {
			throw new Error(`Single timedtext item exceeds translate text length limit: ${textLength}`);
		}

		if (batch.length > 0 && batchTextLength + textLength > TIMEDTEXT_TRANSLATE_MAX_TEXT_LENGTH) {
			batches.push(batch);
			batch = [];
			batchTextLength = 0;
		}

		batch.push(text);
		batchTextLength += textLength;
	}

	if (batch.length > 0) {
		batches.push(batch);
	}

	const batchResults = await Promise.all(
		batches.map(async (batch) => {
			const result = await googleTranslate(batch, srcLang, targetLanguage, true, signal);

			return batch.map((source, index) => (typeof result[0][index] === "string" ? result[0][index] : source));
		}),
	);

	return batchResults.flat();
}

function refreshSubtitles() {
	const player = activePlayer.player;
	if (!player?.isSubtitlesOn()) return;
	const id = player.getVideoData?.()?.video_id;
	player.toggleSubtitles();
	setTimeout(() => {
		if (activePlayer.player === player && player.getVideoData?.()?.video_id === id) player.toggleSubtitlesOn();
	}, 100);
}

let controller: AbortController | undefined;

export default {
	"translate.enable.timedtext": {
		configUpdate(previous, next) {
			return (
				previous["translate.timedtext.mode"] !== next["translate.timedtext.mode"] ||
				previous["comment.targetLanguage"] !== next["comment.targetLanguage"] ||
				previous["comment.neverTranslateLanguages"] !== next["comment.neverTranslateLanguages"]
			);
		},

		enable() {
			controller?.abort();
			controller = new AbortController();
			const { signal } = controller;
			xmlHttpRequestHooker.init();
			xmlHttpRequestHooker.addHook("translateTimedtext", {
				match: "/api/timedtext",
				mutator: true,
				// Shorts may request an already translated track. Bilingual output needs the source cues.
				rewriteUrl(url) {
					if (
						location.hostname !== "www.youtube.com" ||
						!location.pathname.startsWith("/shorts/") ||
						!url.includes("tlang=") ||
						config.get("translate.timedtext.mode") === "translationOnly"
					)
						return url;
					const request = new URL(url, location.origin);
					const params = request.searchParams;
					const target = getTargetLanguage();
					if (
						request.origin !== location.origin ||
						request.pathname !== "/api/timedtext" ||
						!params.has("v") ||
						!isTargetLanguage(params.get("tlang") || "", target) ||
						shouldSkipAutoTranslation(params.get("lang") || "", target)
					)
						return url;
					return url.replace(/([?&])tlang=[^&]*(&|$)/, (_, prefix, next) => (next ? prefix : ""));
				},

				async handler(data: TimedtextResponse, url) {
					if (signal.aborted || !data || typeof data !== "object") {
						return data;
					}

					const urlObj = new URL(url, location.origin);
					rememberSubtitles(urlObj, data);
					const translatedTrack =
						location.hostname === "www.youtube.com" &&
						location.pathname.startsWith("/shorts/") &&
						urlObj.searchParams.get("tlang");
					const srcLang = translatedTrack || urlObj.searchParams.get("lang") || "auto";
					const targetLanguage = getTargetLanguage();

					if (shouldSkipAutoTranslation(srcLang, targetLanguage)) {
						return data;
					}

					if (!Array.isArray(data.events) || data.events.length === 0) {
						return data;
					}

					const needTranslateList = data.events.map((event) => {
						const text = Array.isArray(event.segs)
							? escapeTextForTranslate(event.segs.map((segment) => segment.utf8).join(""))
							: "";

						return text.trim() ? text : "---";
					});

					if (srcLang === "ja") {
						needTranslateList.forEach((text, index) => {
							const lines = text.split("<br/>");

							if (lines.length >= 2 && /[a-z ]/i.test(lines[lines.length - 1])) {
								needTranslateList[index] = lines.slice(0, -1).join("<br/>");
							}
						});
					}

					let translatedTexts: string[];

					try {
						translatedTexts = await translateTimedtextItems(needTranslateList, srcLang, targetLanguage, signal);
						if (signal.aborted) return data;
					} catch (e) {
						if (!signal.aborted) logger.warn("Timedtext translation failed:", e);
						return data;
					}

					const isTranslationOnly = config.get("translate.timedtext.mode", "bilingual") === "translationOnly";

					const isAsr = urlObj.searchParams.get("kind") === "asr";
					const originalEventsLength = data.events.length;
					const extraEvents: NonNullable<TimedtextResponse["events"]> = [];

					for (let index = 0; index < originalEventsLength; index++) {
						const event = data.events[index];

						try {
							if (!event.segs?.[0]) {
								continue;
							}

							const translatedText = translatedHtmlToText(translatedTexts[index], "").replace("---", "");

							if (!translatedText) {
								continue;
							}

							if (isAsr) {
								const originalText = event.segs.map((segment) => segment.utf8).join("");

								event.segs[0].utf8 = isTranslationOnly ? translatedText : translatedText + "\n" + originalText;

								event.segs.length = 1;
								continue;
							}

							const hasPen = event.segs.some((segment) => segment.pPenId !== undefined);

							if (!hasPen) {
								const originalText = event.segs.map((segment) => segment.utf8).join("");

								event.segs = [
									{
										utf8: isTranslationOnly ? translatedText : translatedText + "\n" + originalText,
									},
								];

								continue;
							}

							const sourceSegment = event.segs.find(
								(segment) => segment.pPenId !== undefined && segment.utf8.replace(/[\s\u200B-\u200D\uFEFF]/g, ""),
							);

							if (!sourceSegment || data.pens?.[sourceSegment.pPenId!]?.foForeAlpha === 0) {
								continue;
							}

							const pPenId = sourceSegment.pPenId;

							if (isTranslationOnly) {
								event.segs = [
									{
										utf8: translatedText,
										pPenId,
									},
								];

								continue;
							}

							const position = data.wpWinPositions[event.wpWinPosId ?? 0];

							if (!position) {
								const originalText = event.segs.map((segment) => segment.utf8).join("");

								event.segs = [
									{
										utf8: translatedText + "\n" + originalText,
										pPenId,
									},
								];

								continue;
							}

							const horizontal = position.ahHorPos ?? 50;
							const vertical = position.avVerPos ?? 50;
							const wpWinPosId = data.wpWinPositions.length;

							data.wpWinPositions.push({
								...position,
								ahHorPos:
									horizontal <= 25
										? Math.min(100, horizontal + 20)
										: horizontal >= 75
											? Math.max(0, horizontal - 20)
											: horizontal,
								avVerPos:
									horizontal > 25 && horizontal < 75
										? vertical < 50
											? Math.min(100, vertical + 10)
											: Math.max(0, vertical - 10)
										: vertical,
							});

							extraEvents.push({
								tStartMs: event.tStartMs,
								dDurationMs: event.dDurationMs,
								wpWinPosId,
								wsWinStyleId: event.wsWinStyleId,
								segs: [
									{
										utf8: translatedText,
										pPenId,
									},
								],
							});
						} catch (e) {
							logger.error("Error while processing timedtext event:", e, event, translatedTexts[index]);
						}
					}

					data.events.push(...extraEvents);

					if ((urlObj.searchParams.get("xoaf") || "5") === "7") {
						if (data?.wpWinPositions?.[1]?.rcRows === 2) {
							data.wpWinPositions[1].rcRows = 3;
						}
					}

					logger.debug("Timedtext translation completed:", {
						srcLang,
						targetLanguage,
						originalTexts: needTranslateList,
						translatedTexts,
						data,
					});

					return data;
				},
			});

			refreshSubtitles();
		},

		disable() {
			controller?.abort();
			controller = undefined;
			delete xmlHttpRequestHooker.hooks["translateTimedtext"];
			if (!Object.keys(xmlHttpRequestHooker.hooks).length) localStorage.removeItem("YTTweak-EnableXMLHttpRequestHooker");
			refreshSubtitles();
		},
	},
} as Record<string, Plugin>;
