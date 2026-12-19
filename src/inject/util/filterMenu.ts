import config from "../config";
import { i18n } from "../i18n";
import wirelessRedstone from "../wirelessRedstone";
import { normalizeFilters, type FilterRule } from "../../util/filters";

type Choice = Pick<FilterRule, "value" | "label" | "handle">;

// Desktop uses both a single avatar and a stack of linked co-authors.
export function channelChoices(item: HTMLElement): Choice[] {
	const element = item as HTMLElement & { rawProps?: { data?: unknown }; data?: unknown };
	const source = element.rawProps?.data ?? element.data;
	const data = typeof source === "function" ? source() : source;
	if (data?.contentType && data.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return [];
	const meta = data?.metadata?.lockupMetadataViewModel;
	const image = meta?.image;
	const stack =
		image?.avatarStackViewModel?.rendererContext?.commandContext?.onTap?.innertubeCommand?.showDialogCommand?.panelLoadingStrategy
			?.inlineContent?.dialogViewModel?.customContent?.listViewModel?.listItems;
	const choices: Choice[] = [];
	function add(command: any, label?: string, link?: string) {
		const id = command?.browseEndpoint?.browseId;
		const url = command?.commandMetadata?.webCommandMetadata?.url || link;
		let handle: string | undefined;
		if (url?.startsWith("/@")) {
			try {
				handle = decodeURIComponent(url.split("/")[1]).normalize("NFC").toLowerCase();
			} catch {
				return;
			}
		}
		const value = /^UC[\w-]{22}$/.test(id) ? id : handle;
		if (value && !choices.some((c) => c.value === value)) choices.push({ value, label, handle });
	}
	if (Array.isArray(stack)) {
		for (const { listItemViewModel: row } of stack) {
			const command =
				row?.title?.commandRuns?.[0]?.onTap?.innertubeCommand ?? row?.rendererContext?.commandContext?.onTap?.innertubeCommand;
			add(command, row?.title?.content);
		}
	} else {
		const link = item.querySelector<HTMLAnchorElement>('a[href^="/@"], #channel-name a');
		add(
			image?.decoratedAvatarViewModel?.rendererContext?.commandContext?.onTap?.innertubeCommand,
			meta?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content ?? link?.textContent?.trim(),
			link?.pathname,
		);
	}
	return choices;
}

export function commentTarget(comment: Element, selector: string) {
	const thread = comment.closest("ytd-comment-thread-renderer");
	return thread?.querySelector(selector) === comment ? thread : comment;
}

function block(rule: FilterRule, target: Element) {
	const current = config.get("other.filters.items");
	const index = current.findIndex(
		(r) => r.type === rule.type && (r.value === rule.value || (rule.type === "author" && r.value.toLowerCase() === rule.value)),
	);
	const previous = current[index];
	if (previous?.silent) rule.silent = true;
	const items = normalizeFilters([rule, ...current]);
	wirelessRedstone.send("setConfig", { settings: { "other.filters.items": items } }, (ok: boolean) => {
		if (!ok) return;
		const undo = document.createElement("button");
		undo.type = "button";
		undo.className = "yttweak-filter-undo";
		undo.textContent = i18n.filter_undo;
		undo.title = rule.label || rule.value;
		undo.onclick = (event) => {
			event.stopPropagation();
			if (!event.isTrusted) return;
			undo.disabled = true;
			const latest = config.get("other.filters.items");
			const next = latest.filter((r) => r.type !== rule.type || r.value !== rule.value);
			if (previous) next.splice(index, 0, previous);
			wirelessRedstone.send("setConfig", { settings: { "other.filters.items": next } }, (saved: boolean) => {
				if (saved) undo.remove();
				else undo.disabled = false;
			});
		};
		target.append(undo);
		setTimeout(() => undo.remove(), 7000);
	});
}

export function installFilterMenu(comments: string, videos: string, handleOf: (link: HTMLAnchorElement | null) => string) {
	let revision = 0;
	const actions: HTMLButtonElement[] = [];
	document.addEventListener(
		"click",
		(event) => {
			const target = event.target;
			if (!(target instanceof Element) || target.closest(".yttweak-filter-menu")) return;
			const token = ++revision;
			for (const action of actions.splice(0)) action.remove();
			if (!config.get("other.filters.enable")) return;
			const button = target.closest("button");
			const comment = button?.closest(comments);
			const video = button?.closest<HTMLElement>(videos);
			if (!button || (!comment && !video)) return;
			if (comment && !button.closest("ytd-menu-renderer")) return;
			if (video && !button.closest("ytd-menu-renderer,yt-button-view-model,button-view-model,.ytLockupViewModelMenuButton")) return;
			const author = comment && handleOf(comment.querySelector("#author-comment-badge a#name, a#author-text"));
			const blocked = comment ? commentTarget(comment, comments) : (video?.closest("ytd-rich-item-renderer") ?? video);
			if (!blocked?.isConnected) return;
			const choices: Choice[] = author ? [{ value: author }] : video ? channelChoices(video) : [];
			if (!choices.length) return;
			const start = performance.now();
			function attach() {
				if (revision !== token || !button?.isConnected) return;
				const list = Array.from(
					document.querySelectorAll<HTMLElement>(
						"ytd-menu-popup-renderer tp-yt-paper-listbox, yt-sheet-view-model yt-list-view-model",
					),
				).find(
					(el) => el.offsetWidth && el.querySelector(":scope > ytd-menu-service-item-renderer, :scope > yt-list-item-view-model"),
				);
				if (!list) {
					if (performance.now() - start < 850) requestAnimationFrame(attach);
					return;
				}
				for (const choice of choices) {
					const action = document.createElement("button");
					action.type = "button";
					action.className = "yttweak-filter-menu";
					action.setAttribute("role", "menuitem");
					action.textContent = author
						? i18n.filter_author
						: i18n.filter_channel + (choices.length > 1 ? " · " + (choice.label || choice.value) : "");
					action.onclick = (e) => {
						e.preventDefault();
						e.stopPropagation();
						if (!e.isTrusted || !blocked?.isConnected || revision !== token || !config.get("other.filters.enable")) return;
						const popup = list.closest("tp-yt-iron-dropdown") as (HTMLElement & { close?: () => void }) | null;
						if (popup?.close) popup.close();
						else document.body.click();
						block({ ...choice, type: author ? "author" : "channel", enabled: true }, blocked);
					};
					actions.push(action);
					list.append(action);
				}
				// YouTube fixes the sheet height before our action is added.
				const dropdown = list.closest<HTMLElement & { refit?: () => void }>("tp-yt-iron-dropdown");
				dropdown?.refit?.();
			}
			requestAnimationFrame(attach);
		},
		true,
	);
}
