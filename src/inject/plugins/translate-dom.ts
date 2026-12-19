import { watchVideoId } from "../../util/watchVideoId";
import { metadata as playerMetadata, videoPlayer } from "../shared/player";
import type { Plugin } from "../types";
import {
	createTextSegment,
	decodeHtmlEntities,
	escapeTextForTranslate,
	getImageSrc,
	getImageSrcset,
	getTargetLanguage,
	googleTranslate,
	shouldSkipAutoTranslation,
	translatedHtmlToText,
	type TextSegment,
} from "../util/translate";

const NON_TRANSLATABLE_SELECTOR = "a, img, picture, svg, yt-icon, button, input, textarea, select, video, audio, canvas, iframe";
const music = location.hostname === "music.youtube.com";
const VIDEO_LIST_TITLE_SELECTOR = music
	? [
			"ytmusic-two-row-item-renderer yt-formatted-string.title",
			"ytmusic-responsive-list-item-renderer yt-formatted-string.title",
			"ytmusic-responsive-header-renderer h1 yt-formatted-string.title",
			"ytmusic-player-queue-item yt-formatted-string.song-title",
		].join(",")
	: [
			"yt-lockup-view-model .ytLockupViewModelMetadata .ytLockupMetadataViewModelTextContainer h3 a .ytAttributedStringWhiteSpacePreWrap",
			"ytd-video-renderer .text-wrapper #title-wrapper a#video-title yt-formatted-string",
			"ytm-shorts-lockup-view-model .shortsLockupViewModelHostOutsideMetadata h3.shortsLockupViewModelHostMetadataTitle a span.ytAttributedStringWhiteSpacePreWrap",
			".ytp-modern-videowall-still .ytp-modern-videowall-still-info .ytp-modern-videowall-still-info-title",
			"ytd-playlist-panel-video-renderer #meta span#video-title",
		].join(",");
let descriptionNavigating = false;
let descriptionGeneration = 0;
let summaryObserver: MutationObserver | undefined;

function translationPlugin(start: (signal: AbortSignal) => void, update?: (metadata: HTMLElement, signal: AbortSignal) => void): Plugin {
	let controller: AbortController | undefined;
	return {
		enable() {
			controller?.abort();
			controller = new AbortController();
			start(controller.signal);
			const metadata = update && document.querySelector<HTMLElement>("ytd-watch-metadata");
			if (metadata) update?.(metadata, controller.signal);
		},
		disable() {
			controller?.abort();
			controller = undefined;
		},
		configUpdate(previous, next) {
			return (
				previous["comment.targetLanguage"] !== next["comment.targetLanguage"] ||
				previous["comment.neverTranslateLanguages"] !== next["comment.neverTranslateLanguages"]
			);
		},
		initWatchMetadata(metadata, setUpdateListener) {
			if (!update) return;
			const refresh = () => {
				if (controller && metadata.isConnected) update(metadata, controller.signal);
			};
			setUpdateListener(refresh);
			refresh();
		},
	};
}

async function translatePlainText(source: string, targetLanguage: string, signal: AbortSignal) {
	const [translations, detectedLanguages] = await googleTranslate(source, "auto", targetLanguage, true, signal);
	const translation = decodeHtmlEntities(translations[0] ?? "").trim();
	if (!translation || translation === source || shouldSkipAutoTranslation(detectedLanguages[0], targetLanguage)) return;
	return translation;
}

async function translateTextElement(element: HTMLElement, translationClass: string, signal: AbortSignal) {
	const source = element.textContent?.trim() ?? "";
	const currentTranslation = element.nextElementSibling;
	if (!source) {
		if (currentTranslation?.classList.contains(translationClass)) currentTranslation.remove();
		delete element.dataset.yttweakTranslation;
		return;
	}
	const targetLanguage = getTargetLanguage();
	const key = `${targetLanguage}\n${source}`;
	if (element.dataset.yttweakTranslation === key) return;

	element.dataset.yttweakTranslation = key;
	if (currentTranslation?.classList.contains(translationClass)) currentTranslation.remove();

	try {
		const translatedText = await translatePlainText(source, targetLanguage, signal);
		if (
			signal.aborted ||
			element.dataset.yttweakTranslation !== key ||
			element.textContent?.trim() !== source ||
			!element.isConnected ||
			!translatedText
		)
			return;

		const translation = document.createElement("span");
		translation.className = translationClass;
		translation.textContent = translatedText;
		element.after(translation);
	} catch {
		if (!signal.aborted && element.dataset.yttweakTranslation === key) delete element.dataset.yttweakTranslation;
	}
}

async function translateVideoTitle(metadata: HTMLElement, signal: AbortSignal) {
	const title = metadata.querySelector<HTMLElement>("#title h1 yt-formatted-string");
	if (!title) return;

	const h1 = title.parentElement;
	await translateTextElement(title, "yttweak-video-title-translate", signal);
	if (signal.aborted) return;
	h1?.classList.toggle("yttweak-video-title-translated", Boolean(h1?.querySelector(":scope > .yttweak-video-title-translate")));
}

function watchTitles(selector: string, signal: AbortSignal) {
	const observed = new Map<HTMLElement, MutationObserver>();
	function remove(title: HTMLElement) {
		observed.get(title)?.disconnect();
		observed.delete(title);
		delete title.dataset.yttweakTranslationHooked;
		delete title.dataset.yttweakTranslation;
		if (title.nextElementSibling?.classList.contains("yttweak-video-list-title-translate")) title.nextElementSibling.remove();
		title.parentElement?.classList.remove("yttweak-video-list-title-translated");
		title.closest("h3")?.classList.remove("yttweak-video-list-title-translated");
	}
	function scan() {
		const titles = new Set(document.querySelectorAll<HTMLElement>(selector));
		for (const title of observed.keys()) if (!titles.has(title)) remove(title);
		for (const title of titles) {
			if (observed.has(title)) continue;
			title.dataset.yttweakTranslationHooked = "true";
			delete title.dataset.yttweakTranslation;
			const update = async () => {
				if (signal.aborted || !observed.has(title)) return;
				await translateTextElement(title, "yttweak-video-list-title-translate", signal);
				if (signal.aborted || !observed.has(title)) return;
				const translated = Boolean(title.parentElement?.querySelector(":scope > .yttweak-video-list-title-translate"));
				title.parentElement?.classList.toggle("yttweak-video-list-title-translated", translated);
				title.closest("h3")?.classList.toggle("yttweak-video-list-title-translated", translated);
			};
			const observer = new MutationObserver(update);
			observed.set(title, observer);
			observer.observe(title, { subtree: true, childList: true, characterData: true });
			void update();
		}
	}
	let timer: ReturnType<typeof setInterval> | undefined;
	function syncVisibility() {
		if (document.hidden) {
			clearInterval(timer);
			timer = undefined;
		} else if (timer === undefined) {
			scan();
			timer = setInterval(scan, 500);
		}
	}
	document.addEventListener("visibilitychange", syncVisibility, { signal });
	syncVisibility();
	signal.addEventListener(
		"abort",
		() => {
			clearInterval(timer);
			for (const title of observed.keys()) remove(title);
		},
		{ once: true },
	);
}

async function translateVideoSummary(metadata: HTMLElement, signal: AbortSignal) {
	const summary = metadata.querySelector<HTMLElement>("#video-summary");
	const content = summary?.querySelector<HTMLElement>("#content");
	const collapsedTitle = summary?.querySelector<HTMLElement>("#collapsed-title");
	const source = content?.querySelector<HTMLElement>(".videoSummaryContentViewModelParagraphContainer");
	const sourceText = source?.innerText.trim();
	if (!summary || !content || !collapsedTitle || !source || !sourceText) return;

	if (!content.dataset.yttweakTranslationHooked) {
		content.dataset.yttweakTranslationHooked = "true";
		summaryObserver?.disconnect();
		summaryObserver = new MutationObserver(() => {
			const translation = summary.querySelector<HTMLElement>(".yttweak-video-summary-translate-collapsed");
			if (translation) translation.hidden = !content.hidden;
		});
		summaryObserver.observe(content, {
			attributes: true,
			attributeFilter: ["hidden"],
		});
	}

	const targetLanguage = getTargetLanguage();
	const key = `${targetLanguage}\n${sourceText}`;
	const currentExpandedTranslation = summary.querySelector(".yttweak-video-summary-translate-expanded");
	const currentCollapsedTranslation = summary.querySelector<HTMLElement>(".yttweak-video-summary-translate-collapsed");
	if (source.dataset.yttweakTranslation === key) {
		if (currentCollapsedTranslation) currentCollapsedTranslation.hidden = !content.hidden;
		return;
	}

	source.dataset.yttweakTranslation = key;
	currentExpandedTranslation?.remove();
	currentCollapsedTranslation?.remove();

	try {
		const translatedText = await translatePlainText(sourceText, targetLanguage, signal);
		if (
			signal.aborted ||
			source.dataset.yttweakTranslation !== key ||
			source.innerText.trim() !== sourceText ||
			!source.isConnected ||
			!translatedText
		) {
			return;
		}

		const expandedTranslation = document.createElement("span");
		expandedTranslation.className = "yttweak-video-description-translate yttweak-video-summary-translate-expanded";
		expandedTranslation.textContent = translatedText;
		source.after(expandedTranslation);

		const collapsedTranslation = document.createElement("span");
		collapsedTranslation.className = "yttweak-video-summary-translate-collapsed";
		collapsedTranslation.textContent = translatedText;
		collapsedTranslation.hidden = !content.hidden;
		collapsedTitle.after(collapsedTranslation);
	} catch {
		if (!signal.aborted && source.dataset.yttweakTranslation === key) delete source.dataset.yttweakTranslation;
	}
}

async function createRichTextTranslation(source: HTMLElement, targetLanguage: string, signal: AbortSignal) {
	const translation = source.cloneNode(true) as HTMLElement;
	translation.removeAttribute("id");
	translation.removeAttribute("data-yttweak-translation");
	translation.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));

	const segments: Array<[Text, TextSegment]> = [];
	const walker = document.createTreeWalker(translation, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		const segment = createTextSegment(node.data);
		if (segment.source && !node.parentElement?.closest(NON_TRANSLATABLE_SELECTOR)) segments.push([node, segment]);
	}
	if (segments.length === 0) return null;

	const [translations, detectedLanguages] = await googleTranslate(
		segments.map(([, segment]) => escapeTextForTranslate(segment.source)),
		"auto",
		targetLanguage,
		true,
		signal,
	);

	let changed = false;
	segments.forEach(([node, segment], index) => {
		const translatedText = translatedHtmlToText(translations[index] ?? "").trim();
		if (!translatedText || translatedText === segment.source || shouldSkipAutoTranslation(detectedLanguages[index], targetLanguage))
			return;

		node.data = segment.leading + translatedText + segment.trailing;
		changed = true;
	});

	return changed ? translation : null;
}

function syncRichTextImages(source: HTMLElement, translation: HTMLElement) {
	const sourceImages = source.querySelectorAll<HTMLImageElement>("img");
	translation.querySelectorAll<HTMLImageElement>("img").forEach((image, index) => {
		const syncImage = () => {
			const src = getImageSrc(sourceImages[index]);
			const srcset = getImageSrcset(sourceImages[index]);
			if (src) image.src = src;
			if (srcset) image.srcset = srcset;
			if (!src && !srcset) return false;

			image.loading = "eager";
			image.classList.add("ytCoreImageLoaded");
			return true;
		};
		if (!syncImage()) sourceImages[index]?.addEventListener("load", syncImage, { once: true });
	});
}

function hasEmptyDescription() {
	const id = watchVideoId(location.href);
	if (!id) return false;
	let details = playerMetadata.video?.videoDetails;
	if (details?.videoId !== id) details = videoPlayer.player?.getPlayerResponse?.()?.videoDetails;
	return details?.videoId === id && typeof details.shortDescription === "string" && !details.shortDescription.trim();
}

async function translateDescriptionSource(
	expander: HTMLElement,
	source: HTMLElement | null,
	branchName: "snippet" | "expanded",
	signal: AbortSignal,
) {
	const translationClass = `yttweak-video-description-translate-${branchName}`;
	// Hover can replace the snippet source without removing the mounted translation.
	if (expander.querySelector(`.${translationClass}`)) return;
	if (!source || source.dataset.yttweakTranslation || !source.textContent?.trim()) return;
	source.dataset.yttweakTranslation = "true";
	const generation = descriptionGeneration;

	try {
		const translation = await createRichTextTranslation(source, getTargetLanguage(), signal);
		if (signal.aborted || generation !== descriptionGeneration || !source.isConnected) return;
		if (hasEmptyDescription()) {
			clearDescription(expander);
			return;
		}
		if (!translation) return;

		translation.classList.add("ytd-text-inline-expander", "yttweak-video-description-translate", translationClass);
		syncRichTextImages(source, translation);
		expander.querySelector(`.${translationClass}`)?.remove();
		if (branchName === "snippet") {
			const attributedSnippetTextDom = expander.querySelector<HTMLElement>("#attributed-snippet-text");
			const snippetDom = expander.querySelector<HTMLElement>("#snippet");
			if (snippetDom && attributedSnippetTextDom) {
				snippetDom.dataset.yttweakOriginalHeight ??= snippetDom.style.maxHeight;
				snippetDom.style.maxHeight = `${attributedSnippetTextDom?.innerText.trim().split("\n").length * 20}px`;
				translation.style.maxHeight = `${attributedSnippetTextDom?.innerText.trim().split("\n").length * 20 - 2}px`;
			}
			expander.querySelector("#expand")?.after(translation);
		} else {
			source.closest("#expanded")?.append(translation);
		}
	} catch {
		if (!signal.aborted && generation === descriptionGeneration) delete source.dataset.yttweakTranslation;
	}
}

function translateDescription(metadata: HTMLElement, signal: AbortSignal) {
	if (descriptionNavigating) return;
	const expander = metadata.querySelector<HTMLElement>("#description #description-inline-expander");
	if (!expander) return;
	const snippet = expander.querySelector<HTMLElement>(
		":scope > #snippet > #snippet-text > #attributed-snippet-text > span.ytAttributedStringHost",
	);
	const expanded = expander.querySelector<HTMLElement>(":scope > #expanded > yt-attributed-string > span.ytAttributedStringHost");
	if (hasEmptyDescription() || (!snippet?.textContent?.trim() && !expanded?.textContent?.trim())) {
		if (expander.querySelector(".yttweak-video-description-translate, [data-yttweak-translation], [data-yttweak-original-height]"))
			clearDescription(expander);
		return;
	}
	if (!metadata.querySelector<HTMLElement>("#title h1 yt-formatted-string")?.textContent?.trim()) return;

	void translateDescriptionSource(expander, snippet, "snippet", signal);
	void translateDescriptionSource(expander, expanded, "expanded", signal);
}

function clearDescription(root: ParentNode = document) {
	descriptionGeneration++;
	root.querySelectorAll<HTMLElement>("#description-inline-expander span.ytAttributedStringHost[data-yttweak-translation]").forEach(
		(source) => {
			delete source.dataset.yttweakTranslation;
		},
	);
	root.querySelectorAll(".yttweak-video-description-translate-snippet, .yttweak-video-description-translate-expanded").forEach((el) =>
		el.remove(),
	);
	root.querySelectorAll<HTMLElement>("#snippet[data-yttweak-original-height]").forEach((snippet) => {
		snippet.style.maxHeight = snippet.dataset.yttweakOriginalHeight ?? "";
		delete snippet.dataset.yttweakOriginalHeight;
	});
}

export default {
	"translate.enable.videoTitle": translationPlugin((signal) => {
		if (music) return watchTitles("ytmusic-player-bar yt-formatted-string.title", signal);
		signal.addEventListener(
			"abort",
			() => {
				document.querySelectorAll(".yttweak-video-title-translate").forEach((el) => el.remove());
				document
					.querySelectorAll(".yttweak-video-title-translated")
					.forEach((el) => el.classList.remove("yttweak-video-title-translated"));
				document.querySelectorAll<HTMLElement>("ytd-watch-metadata #title h1 yt-formatted-string").forEach((el) => {
					delete el.dataset.yttweakTranslation;
				});
			},
			{ once: true },
		);
	}, translateVideoTitle),
	"translate.enable.videoListTitle": translationPlugin((signal) => watchTitles(VIDEO_LIST_TITLE_SELECTOR, signal)),
	"translate.enable.videoDescription": translationPlugin((signal) => {
		document.body.classList.add("yttweak-translate-video-description");
		window.addEventListener(
			"yt-navigate-start",
			() => {
				descriptionNavigating = true;
				clearDescription();
			},
			{ signal },
		);
		window.addEventListener(
			"yt-page-data-updated",
			() => {
				descriptionNavigating = false;
				const metadata = document.querySelector<HTMLElement>("ytd-watch-metadata");
				if (metadata) translateDescription(metadata, signal);
			},
			{ signal },
		);
		signal.addEventListener(
			"abort",
			() => {
				descriptionNavigating = false;
				clearDescription();
				document.body.classList.remove("yttweak-translate-video-description");
			},
			{ once: true },
		);
	}, translateDescription),
	"translate.enable.videoSummary": translationPlugin((signal) => {
		signal.addEventListener(
			"abort",
			() => {
				summaryObserver?.disconnect();
				summaryObserver = undefined;
				document
					.querySelectorAll(".yttweak-video-summary-translate-expanded, .yttweak-video-summary-translate-collapsed")
					.forEach((el) => el.remove());
				document
					.querySelectorAll<HTMLElement>(
						"#video-summary #content, #video-summary .videoSummaryContentViewModelParagraphContainer",
					)
					.forEach((el) => {
						delete el.dataset.yttweakTranslation;
						delete el.dataset.yttweakTranslationHooked;
					});
			},
			{ once: true },
		);
	}, translateVideoSummary),
} satisfies Record<string, Plugin>;
