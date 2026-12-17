import { i18n } from "../i18n";
import config from "../config";
import { createLogger } from "../../logger";
import { videoPlayer } from "../shared/player";

import type { Plugin } from "../types";
import {
	createTextSegment,
	decodeHtmlEntities,
	escapeTextForTranslate,
	getImageSrc,
	getImageSrcset,
	getTargetLanguage,
	googleTranslate,
	isTargetLanguage,
	shouldSkipAutoTranslation,
	translatedHtmlToText,
	type TextSegment,
} from "../util/translate";

const logger = createLogger("comment-translate");

const DOUBLE_BREAK_RE = /<br\s*\/?>\s*<br\s*\/?>/i;
const RESULT_HTML_TOKEN_RE = /<br\s*\/?>|<[^>]+>/gi;
const SOURCE_LINE_BREAK_RE = /\r\n|\r|\n/;
const TRANSLATABLE_FORMAT_TAGS = new Set(["SPAN", "B", "STRONG", "I", "EM", "U", "S", "DEL", "INS", "MARK", "SMALL", "SUB", "SUP"]);
const IMAGE_MIRROR_ATTRIBUTES = [
	"alt",
	"class",
	"data-src",
	"data-srcset",
	"data-thumb",
	"height",
	"sizes",
	"src",
	"srcset",
	"style",
	"width",
];

type DomNodeEntry = {
	node: Node;
	images: ImageSnapshot[];
};

type ShellNodeEntry = {
	element: Element;
};

type ImageSnapshot = {
	alt: string;
	src: string;
	srcset: string;
	sizes: string;
	className: string;
	attributes: [string, string][];
};

type ImageMirror = {
	cleanup: () => void;
	isConnected: () => boolean;
};

type TranslatePart =
	| {
			type: "text";
			index: number;
	  }
	| {
			type: "node";
			index: number;
	  }
	| {
			type: "open";
			index: number;
	  }
	| {
			type: "close";
			index: number;
	  };

type CommentSnapshot = { node: Element | null; text: string | null };

type TranslateTask = {
	commentEl: Element;
	token: CommentSnapshot;
	contentDom: Element;
	plainText: string;
	parts: TranslatePart[];
	textSegments: TextSegment[];
	domNodes: DomNodeEntry[];
	shellNodes: ShellNodeEntry[];
	targetLang: string;
	mode: "auto" | "manual";
};

type TranslateJob = {
	task: TranslateTask;
	source: string;
	apply: (result: string) => void;
};

let translateQueue: TranslateTask[] = [];
let controller: AbortController | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let mirrorTimer: ReturnType<typeof setInterval> | undefined;
let tokens = new WeakMap<Element, CommentSnapshot>();

function isCurrentTask(task: TranslateTask) {
	if (!controller || tokens.get(task.commentEl) !== task.token) return false;
	if (!task.contentDom.isConnected) {
		tokens.delete(task.commentEl);
		return false;
	}
	return (
		task.commentEl.querySelector("#content yt-attributed-string>span") === task.contentDom &&
		task.contentDom.textContent === task.token.text &&
		getTargetLanguage() === task.targetLang
	);
}

const imageMirrors = new Set<ImageMirror>();
const ignoredCommentMutationTargets = new WeakSet<Node>();

function appendTranslateButton(task: TranslateTask, translatedSegments?: string[]) {
	const commentTranslateButton = document.createElement("button");
	commentTranslateButton.className = "yttweak-comment-translate-button";

	const translateBar = task.commentEl.querySelector(".ytd-comment-view-model ytd-comment-engagement-bar .ytd-comment-engagement-bar");
	if (!translateBar) {
		if (!translatedSegments) tokens.delete(task.commentEl);
		return;
	}
	commentTranslateButton.type = "button";
	if (!translatedSegments) {
		commentTranslateButton.title = i18n.retry_translation;
		commentTranslateButton.setAttribute("aria-label", commentTranslateButton.title);
		commentTranslateButton.textContent = "↻";
		commentTranslateButton.style.backgroundImage = "none";
	}

	translateBar.appendChild(commentTranslateButton);
	commentTranslateButton.onclick = () => {
		commentTranslateButton.remove();
		if (!isCurrentTask(task)) return;
		if (translatedSegments !== undefined) {
			appendTranslation(task, translatedSegments);
		} else {
			queueTranslation({ ...task, mode: "manual" });
		}
	};
}

function appendTranslation(task: TranslateTask, translatedSegments: string[]) {
	if (translatedSegments.length === 0) return;

	let rendered = false;
	if (shouldAppendLineByLineTranslation(task)) {
		try {
			rendered = appendLineByLineTranslation(task, translatedSegments);
		} catch (error) {
			logger.warn("line-by-line render error:", error);
		}
	}

	if (!rendered) appendBlockTranslation(task, translatedSegments);
	task.token.text = task.contentDom.textContent;
}

function appendBlockTranslation(task: TranslateTask, translatedSegments: string[]) {
	const transNode = document.createElement("div");
	transNode.className = "yttweak-comment-translate";
	transNode.appendChild(document.createTextNode(translatedSegments.some((text) => DOUBLE_BREAK_RE.test(text)) ? "\n\n" : "\n"));
	transNode.appendChild(createTranslationFragment(task, translatedSegments));

	task.contentDom.appendChild(transNode);
}

function shouldAppendLineByLineTranslation(task: TranslateTask) {
	return config.get("comment.lineByLineTranslate", true) && sourceHasLineBreak(task.contentDom);
}

function appendLineByLineTranslation(task: TranslateTask, translatedSegments: string[]) {
	const translationLines = createTranslationLineFragments(task, translatedSegments);
	const sourceLines = splitSourceChildrenByLine(Array.from(task.contentDom.childNodes));
	if (sourceLines.length <= 1) {
		return false;
	}

	const markers = sourceLines.map(() => document.createComment("yttweak-comment-translate-line"));
	const nextChildren: Node[] = [];
	sourceLines.forEach((line, index) => {
		nextChildren.push(...line, markers[index]);
		if (index < sourceLines.length - 1) {
			nextChildren.push(document.createTextNode("\n"));
		}
	});

	ignoreOwnCommentMutation(task.contentDom, () => {
		task.contentDom.replaceChildren(...nextChildren);

		markers.forEach((marker, index) => {
			const translationLine = translationLines[index];
			if (translationLine && hasTranslationContent(translationLine)) {
				marker.replaceWith(createTranslationLineElement(translationLine));
			} else {
				marker.remove();
			}
		});

		appendExtraTranslationLines(task.contentDom, translationLines.slice(sourceLines.length));
	});

	return true;
}

function ignoreOwnCommentMutation(target: Node, callback: () => void) {
	ignoredCommentMutationTargets.add(target);
	try {
		callback();
	} finally {
		setTimeout(() => {
			ignoredCommentMutationTargets.delete(target);
		}, 0);
	}
}

function shouldIgnoreCommentMutation(mutation: MutationRecord) {
	return ignoredCommentMutationTargets.has(mutation.target);
}

function appendExtraTranslationLines(contentDom: Element, translationLines: DocumentFragment[]) {
	translationLines.forEach((translationLine) => {
		if (!hasTranslationContent(translationLine)) return;

		contentDom.appendChild(createTranslationLineElement(translationLine));
	});
}

function createTranslationLineElement(content: DocumentFragment) {
	const transNode = document.createElement("span");
	transNode.className = "yttweak-comment-translate yttweak-comment-translate-line";
	transNode.appendChild(document.createTextNode("\n"));
	transNode.appendChild(content);
	return transNode;
}

function hasTranslationContent(fragment: DocumentFragment) {
	return Boolean((fragment.textContent ?? "").trim() || fragment.querySelector("a,img,picture,svg,yt-icon"));
}

function splitSourceChildrenByLine(nodes: Node[]) {
	const lines: Node[][] = [[]];

	nodes.forEach((node) => {
		const nodeLines = splitSourceNodeByLine(node);
		nodeLines.forEach((line, index) => {
			if (index > 0) {
				lines.push([]);
			}
			lines[lines.length - 1].push(...line);
		});
	});

	return lines;
}

function splitSourceNodeByLine(node: Node): Node[][] {
	if (node.nodeType === Node.TEXT_NODE) {
		return splitSourceTextByLine(node.textContent ?? "");
	}

	if (node.nodeType !== Node.ELEMENT_NODE) return [[node]];

	const element = node as HTMLElement;
	if (element.classList.contains("yttweak-comment-translate")) return [[]];
	if (isLineBreakElement(element)) return [[], []];
	if (!sourceHasLineBreak(element)) return [[node]];

	return splitSourceChildrenByLine(Array.from(element.childNodes)).map((line) => {
		const clone = element.cloneNode(false);
		line.forEach((child) => clone.appendChild(child));
		return [clone];
	});
}

function splitSourceTextByLine(text: string): Node[][] {
	return text.split(SOURCE_LINE_BREAK_RE).map((line) => (line ? [document.createTextNode(line)] : []));
}

function splitTextSegmentByLine(source: string) {
	return source.split(SOURCE_LINE_BREAK_RE).map(createTextSegment);
}

function sourceHasLineBreak(node: Node): boolean {
	if (node.nodeType === Node.TEXT_NODE) {
		return SOURCE_LINE_BREAK_RE.test(node.textContent ?? "");
	}

	if (node.nodeType !== Node.ELEMENT_NODE) return false;

	const element = node as HTMLElement;
	if (element.classList.contains("yttweak-comment-translate")) return false;
	if (isLineBreakElement(element)) return true;

	return Array.from(element.childNodes).some(sourceHasLineBreak);
}

function isLineBreakElement(element: Element) {
	return element.tagName === "BR";
}

function createTranslationContent(contentDom: Element) {
	const parts: TranslatePart[] = [];
	const textSegments: TextSegment[] = [];
	const domNodes: DomNodeEntry[] = [];
	const shellNodes: ShellNodeEntry[] = [];
	const content = {
		parts,
		textSegments,
		domNodes,
		shellNodes,
		plainText: "",
	};

	contentDom.childNodes.forEach((child) => {
		appendNodeToTranslationContent(content, child);
	});

	return content;
}

function appendNodeToTranslationContent(
	content: Pick<TranslateTask, "parts" | "textSegments" | "domNodes" | "shellNodes" | "plainText">,
	node: Node,
) {
	if (node.nodeType === Node.TEXT_NODE) {
		const text = node.textContent ?? "";
		const segment = createTextSegment(text);
		const index = content.textSegments.length;
		content.parts.push({ type: "text", index });
		content.textSegments.push(segment);
		content.plainText += segment.source;
		return;
	}

	if (node.nodeType !== Node.ELEMENT_NODE) return;

	const element = node as HTMLElement;
	if (element.classList.contains("yttweak-comment-translate")) return;

	if (shouldTranslateElementChildren(element)) {
		const index = content.shellNodes.length;
		content.parts.push({ type: "open", index });
		content.shellNodes.push({ element });

		element.childNodes.forEach((child) => {
			appendNodeToTranslationContent(content, child);
		});

		content.parts.push({ type: "close", index });
		return;
	}

	const index = content.domNodes.length;
	content.parts.push({ type: "node", index });
	content.domNodes.push({ node, images: captureImageSnapshots(element) });
}

function shouldTranslateElementChildren(element: HTMLElement): boolean {
	if (!TRANSLATABLE_FORMAT_TAGS.has(element.tagName)) return false;

	return element.childNodes.length > 0;
}

function createTranslationFragment(task: TranslateTask, translatedSegments: string[]) {
	const fragment = document.createDocumentFragment();
	const parentStack: Node[] = [];
	let currentParent: Node = fragment;

	task.parts.forEach((part) => {
		if (part.type === "text") {
			appendTranslatedTextSegment(currentParent, task.textSegments[part.index], translatedSegments[part.index]);
			return;
		}

		if (part.type === "node") {
			appendDomClone(currentParent, task, part.index);
			return;
		}

		if (part.type === "open") {
			const shell = createShellClone(task, part.index);
			if (!shell) return;

			currentParent.appendChild(shell);
			parentStack.push(currentParent);
			currentParent = shell;
			return;
		}

		currentParent = parentStack.pop() ?? fragment;
	});

	return fragment;
}

function createTranslationLineFragments(task: TranslateTask, translatedSegments: string[]) {
	const lines: DocumentFragment[] = [document.createDocumentFragment()];
	const openShells: number[] = [];
	let parentStack: Node[] = [];
	let currentParent: Node = lines[0];

	const reopenShells = () => {
		parentStack = [];
		currentParent = lines[lines.length - 1];
		openShells.forEach((shellIndex) => {
			parentStack.push(currentParent);

			const shell = createShellClone(task, shellIndex);
			if (!shell) return;

			currentParent.appendChild(shell);
			currentParent = shell;
		});
	};
	const startNewLine = () => {
		lines.push(document.createDocumentFragment());
		reopenShells();
	};
	const appendRawTextByLine = (text: string) => {
		if (!text) return;

		text.split(SOURCE_LINE_BREAK_RE).forEach((line, index) => {
			if (index > 0) {
				startNewLine();
			}
			appendText(currentParent, line);
		});
	};
	const appendTranslatedTextByLine = (translatedHtml: string) => {
		let lastIndex = 0;
		let match: RegExpExecArray | null;

		RESULT_HTML_TOKEN_RE.lastIndex = 0;
		while ((match = RESULT_HTML_TOKEN_RE.exec(translatedHtml)) !== null) {
			appendRawTextByLine(translatedHtml.slice(lastIndex, match.index));
			if (match[0].toLowerCase().startsWith("<br")) {
				startNewLine();
			}
			lastIndex = match.index + match[0].length;
		}

		appendRawTextByLine(translatedHtml.slice(lastIndex));
	};
	const appendSegmentByLine = (segment: TextSegment | undefined, translatedHtml: string | undefined) => {
		if (!segment) return;

		appendRawTextByLine(segment.leading);
		appendTranslatedTextByLine(translatedHtml ?? segment.source);
		appendRawTextByLine(segment.trailing);
	};

	task.parts.forEach((part) => {
		if (part.type === "text") {
			appendSegmentByLine(task.textSegments[part.index], translatedSegments[part.index]);
			return;
		}

		if (part.type === "node") {
			const entry = task.domNodes[part.index];
			if (entry?.node.nodeType === Node.ELEMENT_NODE && isLineBreakElement(entry.node as Element)) {
				startNewLine();
				return;
			}

			appendDomClone(currentParent, task, part.index);
			return;
		}

		if (part.type === "open") {
			openShells.push(part.index);
			parentStack.push(currentParent);

			const shell = createShellClone(task, part.index);
			if (!shell) return;

			currentParent.appendChild(shell);
			currentParent = shell;
			return;
		}

		openShells.pop();
		currentParent = parentStack.pop() ?? lines[lines.length - 1];
	});

	return lines;
}

function appendTranslatedTextSegment(parent: Node, segment: TextSegment | undefined, translatedHtml: string | undefined) {
	if (!segment) return;

	appendText(parent, segment.leading);
	appendTranslatedText(parent, translatedHtml ?? segment.source);
	appendText(parent, segment.trailing);
}

function appendTranslatedText(parent: Node, translatedHtml: string) {
	let lastIndex = 0;
	let match: RegExpExecArray | null;

	RESULT_HTML_TOKEN_RE.lastIndex = 0;
	while ((match = RESULT_HTML_TOKEN_RE.exec(translatedHtml)) !== null) {
		appendText(parent, translatedHtml.slice(lastIndex, match.index));
		if (match[0].toLowerCase().startsWith("<br")) {
			parent.appendChild(document.createTextNode("\n"));
		}
		lastIndex = match.index + match[0].length;
	}

	appendText(parent, translatedHtml.slice(lastIndex));
}

function appendText(parent: Node, text: string) {
	if (!text) return;
	parent.appendChild(document.createTextNode(decodeHtmlEntities(text).replace(/❤/g, "❤️")));
}

function appendDomClone(parent: Node, task: TranslateTask, index: number) {
	const entry = task.domNodes[index];
	if (!entry) return;

	const clone = sanitizeClonedDomNode(entry);
	parent.appendChild(clone);
	if (clone.nodeType === Node.ELEMENT_NODE) {
		connectLazyImageMirrors(entry, clone as Element);
	}
}

function createShellClone(task: TranslateTask, index: number) {
	const entry = task.shellNodes[index];
	if (!entry) return null;

	return entry.element.cloneNode(false);
}

function sanitizeClonedDomNode(entry: DomNodeEntry) {
	const clone = entry.node.cloneNode(true);
	if (clone.nodeType !== Node.ELEMENT_NODE) return clone;

	const element = clone as HTMLElement;
	hydrateImageClones(entry, element);
	bindTimestampLinks(element);
	return element;
}

function captureImageSnapshots(element: Element): ImageSnapshot[] {
	return getImages(element).map(captureImageSnapshot);
}

function captureImageSnapshot(img: HTMLImageElement): ImageSnapshot {
	return {
		alt: img.alt,
		src: getImageSrc(img),
		srcset: getImageSrcset(img),
		sizes: img.sizes || img.getAttribute("sizes") || "",
		className: img.className,
		attributes: Array.from(img.attributes, (attr) => [attr.name, attr.value]),
	};
}

function hydrateImageClones(entry: DomNodeEntry, clone: Element) {
	const sourceImages = getImages(entry.node);
	const cloneImages = getImages(clone);

	cloneImages.forEach((cloneImg, index) => {
		syncImageClone(sourceImages[index], cloneImg, entry.images[index]);
	});
}

function syncImageClone(sourceImg: HTMLImageElement | undefined, cloneImg: HTMLImageElement, snapshot: ImageSnapshot | undefined) {
	const sourceAttributes = sourceImg ? Array.from(sourceImg.attributes, (attr) => [attr.name, attr.value] as [string, string]) : [];
	const attributes = sourceAttributes.length > 0 ? sourceAttributes : snapshot?.attributes || [];
	const alt = sourceImg?.alt || snapshot?.alt || cloneImg.getAttribute("alt") || "";
	const src = getImageSrc(sourceImg) || snapshot?.src || getImageSrc(cloneImg) || "";
	const srcset = getImageSrcset(sourceImg) || snapshot?.srcset || getImageSrcset(cloneImg) || "";
	const sizes = sourceImg?.sizes || sourceImg?.getAttribute("sizes") || snapshot?.sizes || cloneImg.getAttribute("sizes") || "";
	const className = sourceImg?.className || snapshot?.className || cloneImg.className || "";

	attributes.forEach(([name, value]) => cloneImg.setAttribute(name, value));

	if (className) {
		cloneImg.className = className;
	}
	if (alt) {
		cloneImg.alt = alt;
		cloneImg.setAttribute("alt", alt);
	}
	if (src) {
		cloneImg.src = src;
		cloneImg.setAttribute("src", src);
		cloneImg.loading = "eager";
		cloneImg.classList.add("ytCoreImageLoaded");
	}
	if (srcset) {
		cloneImg.srcset = srcset;
		cloneImg.setAttribute("srcset", srcset);
	}
	if (sizes) {
		cloneImg.sizes = sizes;
		cloneImg.setAttribute("sizes", sizes);
	}
}

function connectLazyImageMirrors(entry: DomNodeEntry, clone: Element) {
	const sourceImages = getImages(entry.node);
	const cloneImages = getImages(clone);

	cloneImages.forEach((cloneImg, index) => {
		const sourceImg = sourceImages[index];
		if (!sourceImg) return;

		const snapshot = entry.images[index];
		const observer = new MutationObserver(() => sync());
		let mirror: ImageMirror;
		let cloneWasConnected = cloneImg.isConnected;
		const cleanup = () => {
			observer.disconnect();
			sourceImg.removeEventListener("load", sync, true);
			imageMirrors.delete(mirror);
			if (!imageMirrors.size) {
				clearInterval(mirrorTimer);
				mirrorTimer = undefined;
			}
		};
		const sync = () => {
			if (cloneImg.isConnected) {
				cloneWasConnected = true;
			}
			if (!sourceImg.isConnected || (cloneWasConnected && !cloneImg.isConnected)) {
				cleanup();
				return;
			}
			syncImageClone(sourceImg, cloneImg, snapshot);
		};

		mirror = {
			cleanup,
			isConnected: () => sourceImg.isConnected && cloneImg.isConnected,
		};

		observer.observe(sourceImg, { attributes: true, attributeFilter: IMAGE_MIRROR_ATTRIBUTES });
		sourceImg.addEventListener("load", sync, true);
		imageMirrors.add(mirror);
		mirrorTimer ??= setInterval(pruneImageMirrors, 500);
		sync();
	});
}

function pruneImageMirrors() {
	imageMirrors.forEach((mirror) => {
		if (!mirror.isConnected()) {
			mirror.cleanup();
		}
	});
}

function getImages(node: Node | Element) {
	if (node.nodeType !== Node.ELEMENT_NODE) return [];

	const element = node as Element;
	const images = Array.from(element.querySelectorAll<HTMLImageElement>("img"));
	if (element.tagName === "IMG") {
		images.unshift(element as HTMLImageElement);
	}

	return images;
}

function bindTimestampLinks(element: HTMLElement) {
	const anchors =
		element.tagName === "A" ? [element as HTMLAnchorElement] : Array.from(element.querySelectorAll<HTMLAnchorElement>("a[href]"));

	anchors.forEach((anchor) => {
		const timestamp = getTimestampSecondsFromLink(anchor);
		if (timestamp === null) return;

		bindTimestampLink(anchor, timestamp);
	});
}

function bindTimestampLink(anchor: HTMLAnchorElement, seconds: number) {
	anchor.classList.add("yttweak-comment-time-link");
	anchor.dataset.yttweakTimestamp = String(seconds);
	anchor.addEventListener(
		"click",
		(evt) => {
			if (!shouldInterceptTimestampClick(evt)) return;

			evt.preventDefault();
			evt.stopPropagation();
			evt.stopImmediatePropagation();
			seekPlayerTo(seconds);
		},
		true,
	);
}

function shouldInterceptTimestampClick(evt: MouseEvent) {
	return evt.button === 0 && !evt.altKey && !evt.ctrlKey && !evt.metaKey && !evt.shiftKey;
}

function getTimestampSecondsFromLink(anchor: HTMLAnchorElement) {
	const href = anchor.getAttribute("href");
	const timestamp = parseTimestampFromHref(href);
	if (timestamp !== null) return timestamp;

	return isYouTubeWatchHref(href) ? parseTimestampText(anchor.textContent ?? "") : null;
}

function parseTimestampFromHref(href: string | null) {
	if (!href) return null;

	try {
		const url = new URL(href, window.location.href);
		return (
			parseTimestampValue(url.searchParams.get("t")) ??
			parseTimestampValue(url.searchParams.get("time_continue")) ??
			parseTimestampValue(url.searchParams.get("start"))
		);
	} catch {
		const match = href.match(/[?&#](?:t|time_continue|start)=([^&#]+)/i);
		return match ? parseTimestampValue(decodeURIComponent(match[1])) : null;
	}
}

function isYouTubeWatchHref(href: string | null) {
	if (!href) return false;

	try {
		const url = new URL(href, window.location.href);
		return ["www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube.com"].includes(url.hostname) && url.pathname === "/watch";
	} catch {
		return /^\/watch(?:[?#]|$)/.test(href);
	}
}

function parseTimestampValue(value: string | null) {
	if (!value) return null;

	const normalized = value.trim().toLowerCase();
	const textTime = parseTimestampText(normalized);
	if (textTime !== null) return textTime;

	if (/^\d+s?$/.test(normalized)) return Number(normalized.replace(/s$/, ""));

	const match = normalized.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
	if (!match || (!match[1] && !match[2] && !match[3])) return null;

	return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

function parseTimestampText(text: string) {
	const parts = text
		.trim()
		.split(":")
		.map((part) => part.trim());

	if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^\d+$/.test(part))) return null;

	const numbers = parts.map(Number);
	const seconds = numbers[numbers.length - 1];
	const minutes = numbers[numbers.length - 2];
	if (seconds > 59 || minutes > 59) return null;

	return numbers.length === 2 ? minutes * 60 + seconds : numbers[0] * 3600 + minutes * 60 + seconds;
}

function seekPlayerTo(seconds: number) {
	const targetTime = Math.max(0, seconds);
	videoPlayer.player?.seekTo?.(targetTime, true);
	if (videoPlayer.videoStream) {
		videoPlayer.videoStream.currentTime = targetTime;
	}
	if (!isMiniPlayerOpen()) {
		window.scrollTo({ top: 0, left: window.scrollX, behavior: "smooth" });
	}
}

function isMiniPlayerOpen() {
	return Boolean(
		videoPlayer.player?.classList.contains("yttweak-mini-player-active") ||
		document.body.classList.contains("yttweak-mini-player-mode"),
	);
}

function createTranslateJobs(task: TranslateTask, translatedSegments: string[]): TranslateJob[] {
	const splitByLine = shouldAppendLineByLineTranslation(task);

	return task.textSegments.flatMap((segment, segmentIndex) => {
		if (segment.source.trim() === "") return [];

		if (splitByLine && SOURCE_LINE_BREAK_RE.test(segment.source)) {
			const lineParts = splitTextSegmentByLine(segment.source);
			const translatedLineParts = lineParts.map((part) => part.source);
			const writeTranslatedSegment = () => {
				translatedSegments[segmentIndex] = lineParts
					.map((part, linePartIndex) => `${part.leading}${translatedLineParts[linePartIndex]}${part.trailing}`)
					.join("<br/>");
			};

			writeTranslatedSegment();

			return lineParts
				.map((part, linePartIndex) => ({ part, linePartIndex }))
				.filter(({ part }) => part.source.trim() !== "")
				.map(({ part, linePartIndex }) => ({
					task,
					source: part.source,
					apply(result: string) {
						translatedLineParts[linePartIndex] = result;
						writeTranslatedSegment();
					},
				}));
		}

		return [
			{
				task,
				source: segment.source,
				apply(result: string) {
					translatedSegments[segmentIndex] = result;
				},
			},
		];
	});
}

function handleTranslate(v: HTMLElement, replace = false) {
	// A cached comment can be edited off-document, outside the thread observer.
	const previous = tokens.get(v);
	if (
		!replace &&
		previous &&
		(!previous.node ||
			(previous.node === v.querySelector("#content yt-attributed-string>span") && previous.text === previous.node.textContent))
	)
		return;
	v.querySelectorAll("button.yttweak-comment-translate-button")?.forEach((btn) => btn.remove());
	v.querySelectorAll(".yttweak-comment-translate")?.forEach((node) => node.remove());

	if (!controller) return;
	const token: CommentSnapshot = { node: null, text: null };
	tokens.set(v, token);
	setTimeout(() => {
		if (!controller || tokens.get(v) !== token) return;
		const commentContentDom = v.querySelector("#content yt-attributed-string>span");

		if (!v.isConnected || !commentContentDom) {
			tokens.delete(v);
			return;
		}

		token.node = commentContentDom;
		token.text = commentContentDom.textContent;
		const commentContent = createTranslationContent(commentContentDom);

		const task: TranslateTask = {
			commentEl: v,
			token,
			contentDom: commentContentDom,
			plainText: commentContent.plainText,
			parts: commentContent.parts,
			textSegments: commentContent.textSegments,
			domNodes: commentContent.domNodes,
			shellNodes: commentContent.shellNodes,
			targetLang: getTargetLanguage(),
			mode: "auto",
		};

		if (commentContent.plainText.trim() === "" || /^[\d\p{P}\p{Z}\p{C}]*$/u.test(commentContent.plainText)) {
			return;
		}

		queueTranslation(task);
	}, 100);
}

function queueTranslation(task: TranslateTask) {
	translateQueue.push(task);
	// The initial DOM read already waits 100 ms. Don't postpone the batch on each new comment.
	timer ??= setTimeout(flushTranslations, 400);
}

function flushTranslations() {
	timer = undefined;
	if (!controller) return;
	const { signal } = controller;

	const queue = translateQueue.filter(isCurrentTask);
	translateQueue = [];

	const batches: Record<string, TranslateTask[]> = {};
	queue.forEach((task) => {
		const key = task.targetLang || "auto";
		batches[key] ??= [];
		batches[key].push(task);
	});

	Object.values(batches).forEach((doing) => {
		const translatedSegmentsByTask = new Map<TranslateTask, string[]>();
		doing.forEach((task) => {
			translatedSegmentsByTask.set(
				task,
				task.textSegments.map((segment) => segment.source),
			);
		});

		const segmentJobs = doing.flatMap((task) => createTranslateJobs(task, translatedSegmentsByTask.get(task) ?? []));
		if (segmentJobs.length === 0) return;

		googleTranslate(
			segmentJobs.map((job) => escapeTextForTranslate(job.source)),
			"auto",
			doing[0].targetLang,
			false,
			signal,
		)
			.then(([translations, detectedLanguages]) => {
				const languageWeights = new Map<TranslateTask, Map<string, number>>();

				segmentJobs.forEach((job, i) => {
					const translatedSegments = translatedSegmentsByTask.get(job.task);
					if (!translatedSegments) return;

					if (typeof translations[i] !== "string") {
						translatedSegmentsByTask.delete(job.task);
						return;
					}
					job.apply(translations[i]);
					const language = detectedLanguages[i]?.split(/[-_*]/)[0].toLowerCase();
					if (language) {
						let weights = languageWeights.get(job.task);
						if (!weights) {
							weights = new Map();
							languageWeights.set(job.task, weights);
						}
						const length = job.source.replace(/[^\p{L}\p{N}]/gu, "").length;
						weights.set(language, (weights.get(language) ?? 0) + length);
					}
				});

				doing.forEach((task) => {
					const result = translatedSegmentsByTask.get(task);
					if (!isCurrentTask(task)) return;
					if (!result) {
						appendTranslateButton(task);
						return;
					}
					// A short heading can be detected in a different language from the body.
					let detectedLang = "auto";
					let largest = -1;
					for (const [language, weight] of languageWeights.get(task) ?? []) {
						if (weight > largest) {
							largest = weight;
							detectedLang = language;
						}
					}

					const shouldSkipAuto = task.mode === "auto" && shouldSkipAutoTranslation(detectedLang, task.targetLang);

					if (shouldSkipAuto) {
						if (
							!isTargetLanguage(detectedLang, task.targetLang) &&
							config.get("comment.showManualTranslateButtonForSkippedLanguages", true) &&
							result.some(
								(translatedSegment, index) => translatedHtmlToText(translatedSegment) !== task.textSegments[index]?.source,
							)
						) {
							appendTranslateButton(task, result);
						}
						return;
					}

					appendTranslation(task, result);
				});
			})
			.catch((error) => {
				if (signal.aborted) return;
				logger.warn("translate error:", error);
				for (const task of doing)
					if (
						isCurrentTask(task) &&
						!task.commentEl.querySelector(".yttweak-comment-translate, .yttweak-comment-translate-button")
					)
						appendTranslateButton(task);
			});
	});
}

function stopTranslation() {
	controller?.abort();
	controller = undefined;
	clearTimeout(timer);
	timer = undefined;
	tokens = new WeakMap();
	translateQueue = [];
	imageMirrors.forEach((mirror) => mirror.cleanup());
	document.querySelectorAll(".yttweak-comment-translate, .yttweak-comment-translate-button").forEach((el) => el.remove());
	document.body.classList.remove("yttweak-comment-enable-translate");
}

export default {
	"comment.autoTranslate": {
		enable() {
			if (controller) stopTranslation();
			controller = new AbortController();
			document.body.classList.add("yttweak-comment-enable-translate");
			document
				.querySelectorAll<HTMLElement>("ytd-comments ytd-comment-view-model, ytmusic-comments ytd-comment-view-model")
				.forEach((comment) => handleTranslate(comment));
		},
		disable: stopTranslation,
		configUpdate(previous, next) {
			return (
				previous["comment.lineByLineTranslate"] !== next["comment.lineByLineTranslate"] ||
				previous["comment.showManualTranslateButtonForSkippedLanguages"] !==
					next["comment.showManualTranslateButtonForSkippedLanguages"] ||
				previous["comment.targetLanguage"] !== next["comment.targetLanguage"] ||
				previous["comment.neverTranslateLanguages"] !== next["comment.neverTranslateLanguages"]
			);
		},
		initComments(commentEl, setUpdateListener) {
			commentEl.querySelectorAll<HTMLElement>("ytd-comment-view-model").forEach((comment) => handleTranslate(comment));
			setUpdateListener((mutations) => {
				if (!controller) return;
				const changed = new Set<HTMLElement>();
				for (const mutation of mutations) {
					if (mutation.type === "attributes") continue;
					if (shouldIgnoreCommentMutation(mutation)) continue;
					for (const node of mutation.addedNodes) {
						if (!(node instanceof HTMLElement)) continue;
						if (node.tagName === "YTD-COMMENT-VIEW-MODEL") handleTranslate(node);
						else node.querySelectorAll<HTMLElement>("ytd-comment-view-model").forEach((comment) => handleTranslate(comment));
					}
					const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
					if (!target || target.closest(".yttweak-comment-translate")) continue;
					const comment = target.closest<HTMLElement>("ytd-comment-view-model");
					if (!comment) continue;
					if (
						mutation.type === "childList" &&
						[...mutation.addedNodes, ...mutation.removedNodes].every(
							(node) => node instanceof Element && node.classList.contains("yttweak-comment-translate"),
						)
					)
						continue;
					const content = comment.querySelector("#content yt-attributed-string>span");
					if (content && (content.contains(target) || [...mutation.addedNodes].some((node) => node.contains(content))))
						changed.add(comment);
				}
				changed.forEach((comment) => handleTranslate(comment, true));
			});
		},
	},
} satisfies Record<string, Plugin>;
