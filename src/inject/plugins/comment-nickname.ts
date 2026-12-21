import config from "../config";
import { decodeHtmlEntities } from "../util/translate";
import { createLogger } from "../../logger";

import type { Plugin } from "../types";

const AUTHOR_SELECTOR = "#author-text, #author-comment-badge, #author-thumbnail";
const logger = createLogger("comment-nickname");
const nicknameRequestUrls = new WeakMap<HTMLElement, string>();
const pendingNicknames = new Map<string, Promise<string | undefined>>();
const nicknames = new Map<string, { name: string; expires: number }>();
let retryAt = 0;
let backoff = 60_000;
let browseFailures = 0;
let browseDisabledUntil = 0;

function getChannelId(comment: HTMLElement, link: HTMLAnchorElement) {
	const { commentEntity } = comment as HTMLElement & { commentEntity?: { author?: { channelId?: string; displayName?: string } } };
	const { data } = link as HTMLAnchorElement & {
		data?: { browseEndpoint?: { browseId?: string }; commandMetadata?: { webCommandMetadata?: { url?: string } } };
	};
	const author = commentEntity?.author;
	const id = author?.channelId ?? data?.browseEndpoint?.browseId;
	if (!id || !/^UC[\w-]{22}$/.test(id)) return;
	// During a sort, the component data and href can update in different turns.
	if (data?.browseEndpoint?.browseId && data.browseEndpoint.browseId !== id) return;
	if (link.pathname === "/channel/" + id) return id;
	try {
		const expectedPath = author?.displayName
			? "/" + author.displayName
			: decodeURIComponent(data?.commandMetadata?.webCommandMetadata?.url ?? "");
		if (expectedPath.startsWith("/@") && decodeURIComponent(link.pathname) === expectedPath) return id;
	} catch {
		// An unrecognised URL can still use the original channel page.
	}
}

function rateLimited(response: Response) {
	if (response.status !== 429) return false;
	const now = Date.now();
	const header = response.headers.get("Retry-After")?.trim();
	// Concurrent 429s belong to one burst. Only double the delay after another failed probe.
	if (now >= retryAt) {
		retryAt = now + backoff;
		backoff = Math.min(backoff * 2, 15 * 60_000);
	}
	if (header) {
		const deadline = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
		if (Number.isFinite(deadline)) retryAt = Math.max(retryAt, deadline);
	}
	return true;
}

async function lookupNickname(url: string, channelId?: string) {
	if (channelId && Date.now() >= browseDisabledUntil && location.hostname === "www.youtube.com") {
		const version = (window as Window & { ytcfg?: { get(key: string): unknown } }).ytcfg?.get?.("INNERTUBE_CLIENT_VERSION");
		if (typeof version === "string" && version) {
			try {
				const response = await fetch(
					"/youtubei/v1/browse?prettyPrint=false&fields=metadata(channelMetadataRenderer(title,externalId))",
					{
						method: "POST",
						credentials: "omit",
						signal: AbortSignal.timeout(10_000),
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: version } }, browseId: channelId }),
					},
				);
				if (rateLimited(response)) return;
				const metadata = response.ok && (await response.json())?.metadata?.channelMetadataRenderer;
				if (metadata?.externalId === channelId && typeof metadata.title === "string" && metadata.title.trim()) {
					browseFailures = 0;
					return metadata.title;
				}
			} catch (error) {
				logger.debug("Channel metadata unavailable", error);
			}
			if (++browseFailures >= 3) {
				browseDisabledUntil = Date.now() + 5 * 60_000;
				browseFailures = 0;
			}
		}
	}
	if (Date.now() < retryAt || !config.get("comment.nickname")) return;
	const response = await fetch(url);
	if (rateLimited(response) || !response.ok) return;
	const title = /<meta property="og:title" content="(.*?)">/.exec(await response.text())?.[1];
	return title && decodeHtmlEntities(title);
}

function fetchNickname(url: string, channelId?: string) {
	const cached = nicknames.get(url);
	if (cached && cached.expires > Date.now()) return Promise.resolve(cached.name);
	const pending = pendingNicknames.get(url);
	if (pending) return pending;
	if (Date.now() < retryAt) return Promise.resolve(undefined);

	const request = lookupNickname(url, channelId)
		.then((name) => {
			if (name) {
				if (Date.now() >= retryAt) backoff = 60_000;
				nicknames.delete(url);
				if (nicknames.size >= 512) nicknames.delete(nicknames.keys().next().value!);
				nicknames.set(url, { name, expires: Date.now() + 10 * 60_000 });
			}
			return name;
		})
		.finally(() => pendingNicknames.delete(url));
	pendingNicknames.set(url, request);
	return request;
}

function getAuthorDetails(comment: HTMLElement) {
	const authorBadge = comment.querySelector<HTMLElement>("#author-comment-badge");
	if (authorBadge?.childElementCount) {
		const link = authorBadge.querySelector<HTMLAnchorElement>("a#name");
		const usernameNode = link?.querySelector<HTMLElement>("yt-formatted-string");
		if (!link || !usernameNode) return;

		return {
			link,
			usernameNode,
			url: link.href,
			username: usernameNode.title.trim() || usernameNode.innerText.trim(),
		};
	}

	const link = comment.querySelector<HTMLAnchorElement>("#author-text");
	const usernameNode = link?.querySelector<HTMLElement>("span:not(.yttweak-comment-nickname)");
	if (!link || !usernameNode) return;

	return {
		link,
		usernameNode,
		url: link.href,
		username: usernameNode.innerText.trim(),
	};
}

function handleNickname(v: HTMLElement) {
	const comment = v.matches("ytd-comment-view-model") ? v : v.querySelector<HTMLElement>("ytd-comment-view-model");
	if (!comment) return;

	const author = getAuthorDetails(comment);
	if (!author) return;

	const nicknameNode = author.link.querySelector<HTMLElement>(".yttweak-comment-nickname");
	if (nicknameNode?.dataset.yttweakChannelUrl === author.url || nicknameRequestUrls.get(comment) === author.url) return;

	if (nicknameNode) {
		nicknameNode.remove();
		author.usernameNode.classList.remove("yttweak-comment-username");
	}
	if (!author.url) {
		nicknameRequestUrls.delete(comment);
		return;
	}
	nicknameRequestUrls.set(comment, author.url);

	fetchNickname(author.url, getChannelId(comment, author.link))
		.then((name) => {
			const currentAuthor = getAuthorDetails(comment);
			if (
				!name ||
				!config.get("comment.nickname") ||
				!currentAuthor ||
				!comment.isConnected ||
				currentAuthor.url !== author.url ||
				nicknameRequestUrls.get(comment) !== author.url
			) {
				return;
			}

			currentAuthor.link.querySelector(".yttweak-comment-nickname")?.remove();

			const currentNicknameNode = document.createElement("span");
			currentNicknameNode.textContent = name;
			currentNicknameNode.className = "yttweak-comment-nickname";
			currentNicknameNode.dataset.yttweakChannelUrl = author.url;

			currentAuthor.usernameNode.classList.add("yttweak-comment-username");
			currentAuthor.usernameNode.before(currentNicknameNode);
			logger.log(`nickname:`, currentAuthor.username, `->`, currentNicknameNode.textContent);
		})
		.catch((e) => {
			logger.error("nickname error:", e);
		})
		.finally(() => {
			if (nicknameRequestUrls.get(comment) === author.url) {
				nicknameRequestUrls.delete(comment);
			}
		});
}

function clearNicknames(root: ParentNode) {
	root.querySelectorAll(".yttweak-comment-nickname").forEach((node) => node.remove());
	root.querySelectorAll(".yttweak-comment-username").forEach((node) => node.classList.remove("yttweak-comment-username"));
}

export default {
	"comment.nickname": {
		enable() {
			document
				.querySelectorAll<HTMLElement>("ytd-comments ytd-comment-view-model, ytmusic-comments ytd-comment-view-model")
				.forEach(handleNickname);
		},
		disable() {
			clearNicknames(document);
		},
		initComments(commentEl, setUpdateListener) {
			if (config.get("comment.nickname")) commentEl.querySelectorAll<HTMLElement>("ytd-comment-view-model").forEach(handleNickname);
			else clearNicknames(commentEl);

			setUpdateListener((mutations) => {
				if (!config.get("comment.nickname")) return;
				const comments = new Set<HTMLElement>();

				for (const mutation of mutations) {
					// Empty comments can be recycled on sort without replacing any text nodes.
					if (mutation.type === "attributes") {
						const link = mutation.target as HTMLElement;
						if (mutation.attributeName !== "href" || !link.matches("a#author-text, #author-comment-badge a#name")) continue;
						const comment = link.closest<HTMLElement>("ytd-comment-view-model");
						if (comment?.isConnected) comments.add(comment);
						continue;
					}
					if (mutation.type !== "childList") continue;

					mutation.addedNodes.forEach((node) => {
						if (!(node instanceof HTMLElement)) return;

						if (node.matches("ytd-comment-view-model")) {
							comments.add(node);
						}
						node.querySelectorAll<HTMLElement>("ytd-comment-view-model").forEach((comment) => comments.add(comment));
					});

					const target = mutation.target as HTMLElement;
					const comment = target?.closest?.<HTMLElement>("ytd-comment-view-model");
					if (!comment) continue;

					const authorChanged =
						Boolean(target.closest(AUTHOR_SELECTOR)) ||
						[...mutation.addedNodes, ...mutation.removedNodes].some(
							(node) =>
								node instanceof Element && (node.matches(AUTHOR_SELECTOR) || Boolean(node.querySelector(AUTHOR_SELECTOR))),
						);
					const commentTextChanged =
						target.nodeName === "SPAN" &&
						target.classList.contains("ytAttributedStringHost") &&
						Array.from(mutation.removedNodes).some((node) => node.nodeType === Node.TEXT_NODE);

					if (authorChanged || commentTextChanged) {
						comments.add(comment);
					}
				}

				comments.forEach((comment) => handleNickname(comment));
			});
		},
	} as Plugin,
};
