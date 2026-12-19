import { channelChoices, commentTarget, installFilterMenu } from "../util/filterMenu";
import { i18n } from "../i18n";
import { compileFilters, normalizeFilters } from "../../util/filters";
import config from "../config";
import type { Plugin } from "../types";
import "./filters.scss";

const comments = "ytd-comment-view-model, ytd-comment-renderer";
const music = location.hostname === "music.youtube.com";
const videos = music
	? "ytmusic-two-row-item-renderer, ytmusic-responsive-list-item-renderer"
	: "yt-lockup-view-model, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer";
let filters = compileFilters([]);
let selector = "";
const revealed = new WeakMap<HTMLElement, string>();

function handleOf(link: HTMLAnchorElement | null) {
	if (!link) return "";
	try {
		const path = decodeURIComponent(link.pathname.slice(1)).split("/")[0];
		if (path.startsWith("@")) return path.normalize("NFC").toLowerCase();
	} catch {
		// Fall back to the handle shown in the comment.
	}
	return (
		link
			.querySelector(".yttweak-comment-username, span:not(.yttweak-comment-nickname), yt-formatted-string")
			?.textContent?.trim()
			.normalize("NFC")
			.toLowerCase() || ""
	);
}

function updateComment(comment: HTMLElement) {
	const author = handleOf(comment.querySelector("#author-comment-badge a#name") || comment.querySelector("a#author-text"));
	const content = comment.querySelector("#content-text, #content yt-attributed-string");
	let text = "";
	for (const child of content?.querySelector("span.yt-core-attributed-string, span.ytAttributedStringHost")?.childNodes ??
		content?.childNodes ??
		[]) {
		if (child.nodeType === Node.COMMENT_NODE) continue;
		if (child instanceof Element && child.matches(".yttweak-comment-translate, .yttweak-comment-translate-button")) continue;
		text += child.textContent || "";
	}
	text = text.normalize("NFC").toLowerCase();
	const target = commentTarget(comment, comments);
	const identity = author + "\n" + text;
	const silent = filters.silent.has(author);
	const hidden =
		silent ||
		((filters.author.has(author) || filters.comment.some((word) => text.includes(word))) && revealed.get(comment) !== identity);
	target.classList.toggle("yttweak-comment-silent", silent);
	target.classList.toggle("yttweak-comment-filtered", hidden);
	const button = target.querySelector<HTMLButtonElement>(":scope > .yttweak-reveal");
	if (!hidden || silent) {
		button?.remove();
		return;
	}
	const reveal = button || document.createElement("button");
	reveal.className = "yttweak-reveal";
	reveal.type = "button";
	reveal.onclick = () => {
		revealed.set(comment, identity);
		updateComment(comment);
	};
	if (!button) {
		reveal.textContent = i18n.filter_reveal;
		target.prepend(reveal);
	}
}

function updateItem(item: HTMLElement) {
	if (item.matches(comments)) return updateComment(item);
	if (music) {
		if (!["/", "/search", "/explore"].includes(location.pathname) || !item.closest("ytmusic-browse-response, ytmusic-search-page")) {
			item.classList.remove("yttweak-video-blocked");
			return;
		}
		const title = item.querySelector("yt-formatted-string.title")?.textContent?.trim().normalize("NFC").toLowerCase();
		const artists = Array.from(
			item.querySelectorAll<HTMLAnchorElement>(
				'yt-formatted-string:not(.title) a[href*="channel/"],yt-formatted-string:not(.title) a[href*="browse/UC"]',
			),
		);
		const shelfArtist = item
			.closest("ytmusic-card-shelf-renderer")
			?.querySelector<HTMLAnchorElement>("yt-formatted-string.title a[href*='channel/']");
		if (shelfArtist) artists.push(shelfArtist);
		item.classList.toggle(
			"yttweak-video-blocked",
			!!title &&
				(filters.title.some((word) => title.includes(word)) ||
					artists.some(
						(link) =>
							filters.channel.has(link.textContent?.trim().normalize("NFC").toLowerCase()) ||
							filters.channel.has(link.pathname.split("/").pop()?.toLowerCase() || ""),
					)),
		);
		return;
	}
	const title = item.querySelector<HTMLAnchorElement>("a#video-title, h3 a[href*='/watch'], h3 a[href*='/shorts/']");
	const card = item.closest("ytd-rich-item-renderer") || item;
	const text = (
		title?.closest("h3")?.title ||
		title?.getAttribute("title") ||
		title?.querySelector("yt-formatted-string, .ytAttributedStringWhiteSpacePreWrap")?.textContent ||
		title?.textContent ||
		""
	)
		.normalize("NFC")
		.toLowerCase();
	const channel = item.querySelector<HTMLAnchorElement>("a[href^='/@'], #channel-name a");
	// Watch recommendations often show the channel as plain text without a handle.
	const name = item
		.querySelector(
			"#channel-name #text, .ytContentMetadataViewModelMetadataRow .ytContentMetadataViewModelMetadataText, .yt-content-metadata-view-model__metadata-row .yt-content-metadata-view-model__metadata-text",
		)
		?.textContent?.trim()
		.normalize("NFC")
		.toLowerCase();
	card.classList.toggle(
		"yttweak-video-blocked",
		!!title &&
			((filters.channel.size > 0 &&
				channelChoices(item).some(
					({ value, handle }) => filters.channel.has(value) || (!!handle && filters.channel.has(handle)),
				)) ||
				filters.channel.has(handleOf(channel)) ||
				(!!name && filters.channel.has(name)) ||
				filters.title.some((word) => text.includes(word))),
	);
}

const observer = new MutationObserver((mutations) => {
	const items = new Set<HTMLElement>();
	for (const mutation of mutations) {
		const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
		const item = target?.closest<HTMLElement>(selector);
		if (item) items.add(item);
		for (const node of mutation.addedNodes) {
			if (!(node instanceof HTMLElement)) continue;
			if (node.matches(selector)) items.add(node);
			node.querySelectorAll<HTMLElement>(selector).forEach((child) => items.add(child));
		}
	}
	items.forEach(updateItem);
});

function updateFilters() {
	observer.disconnect();
	document.querySelectorAll(".yttweak-comment-filtered, .yttweak-video-blocked").forEach((item) => {
		item.classList.remove("yttweak-comment-silent", "yttweak-comment-filtered", "yttweak-video-blocked");
		item.querySelector(":scope > .yttweak-reveal")?.remove();
	});
	if (!config.get("other.filters.enable")) return;
	// Settings already normalize typed rules. Only legacy handles need a second merge.
	const rules = config.get("other.filters.items");
	const legacy = config.get("comment.blockedUsers");
	filters = compileFilters(legacy ? normalizeFilters(rules, legacy) : rules);
	selector = [filters.author.size || filters.comment.length ? comments : "", filters.channel.size || filters.title.length ? videos : ""]
		.filter(Boolean)
		.join(",");
	if (!selector) return;
	document.querySelectorAll<HTMLElement>(selector).forEach(updateItem);
	observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ["href", "title"] });
}

// A migration can change the legacy list and rules in the same settings update.
let pending = false;
function scheduleUpdate() {
	if (pending) return;
	pending = true;
	queueMicrotask(() => {
		pending = false;
		updateFilters();
	});
}

const plugin = { enable: scheduleUpdate, disable: scheduleUpdate };
export default {
	"comment.blockedUsers": plugin,
	"other.filters.enable": {
		...plugin,
		setup() {
			if (!music) installFilterMenu(comments, videos, handleOf);
			if (music)
				window.addEventListener("yt-navigate-finish", () => {
					if (config.get("other.filters.enable")) scheduleUpdate();
				});
		},
	},
	"other.filters.items": plugin,
} satisfies Record<string, Plugin>;
