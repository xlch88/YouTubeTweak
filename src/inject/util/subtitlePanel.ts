import { captionCode, captionLanguage, captionName, promoteCaption, type CaptionChoice } from "../../util/subtitleTracks";
import { rankedCaptions } from "./captionTranslation";
import { subtitleButton, subtitlePriorityRoute } from "../../util/functionButtons";
import config from "../config";
import { i18n } from "../i18n";
import { videoPlayer } from "../shared/player";
import wirelessRedstone from "../wirelessRedstone";
import { subtitleTargetLanguage } from "./translate";

let session: AbortController | undefined;

function icon(path: string) {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	const shape = document.createElementNS(svg.namespaceURI, "path");
	shape.setAttribute("d", path);
	svg.append(shape);
	return svg;
}

export function closeSubtitlePanel() {
	session?.abort();
	session = undefined;
}

export function toggleSubtitlePanel(selectTrack: (track: CaptionChoice) => void) {
	if (session) return closeSubtitlePanel();
	const player = videoPlayer.player;
	if (!player) return;
	session = new AbortController();
	const { signal } = session;
	const panel = document.createElement("div");
	panel.className = "yttweak-caption-panel";
	panel.setAttribute("role", "dialog");
	panel.setAttribute("aria-label", i18n.caption_panel);
	panel.tabIndex = -1;
	panel.lang = config.uiLanguage || navigator.language;
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	let resize: Animation | undefined;
	function showPage(page: HTMLElement, direction: number) {
		resize?.finish();
		const previous = panel.lastElementChild as HTMLElement | null;
		if (!previous || !direction || reducedMotion.matches) {
			panel.replaceChildren(page);
			return;
		}
		const from = panel.offsetHeight + "px";
		previous.style.height = from;
		previous.inert = true;
		panel.append(page);
		const to = panel.offsetHeight + "px";
		const timing = { duration: 250, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };
		page.style.flex = "none";
		page.style.height = to;
		previous.animate({ opacity: [1, 0], transform: ["none", `translateX(${-100 * direction}%)`] }, timing);
		page.animate({ opacity: [0, 1], transform: [`translateX(${100 * direction}%)`, "none"] }, timing);
		resize = panel.animate({ height: [from, to] }, timing);
		resize.onfinish = () => {
			previous.remove();
			page.style.flex = page.style.height = "";
		};
	}
	const names = new Intl.DisplayNames(panel.lang, { type: "language" });
	let primary = config.get("player.settings.subtitleLanguages");
	let secondary = config.get("player.settings.secondaryLanguages");
	const enabled = config.get("player.settings.secondaryEnabled");
	const tracks: CaptionChoice[] = (player.getOption("captions", "tracklist", { includeAsr: true }) || []).filter(
		(track: CaptionChoice) => !track.translationLanguage,
	);
	const current = player.getOption("captions", "track");
	const custom = config.get("player.settings.subtitleCustom");
	const target = subtitleTargetLanguage();
	let { primary: top, secondary: bottom } = rankedCaptions(
		tracks,
		tracks.find((track) => current?.languageCode === track.languageCode && (track.kind || "") === (current.kind || "")) ?? tracks[0],
		config.getAll(),
	);
	const sources = { "": i18n.caption_native, asr: i18n.caption_asr, translate: i18n.caption_translate };
	function showLanguage(element: HTMLElement, code: string) {
		const [language, source = ""] = code.split(":");
		const languageName = document.createElement("span");
		languageName.textContent = captionName(names, language);
		const badge = document.createElement("small");
		badge.textContent = sources[source as keyof typeof sources];
		element.append(languageName, badge);
	}
	function button(title: string, action: () => void) {
		const element = document.createElement("button");
		element.type = "button";
		element.textContent = title;
		element.onclick = () => action();
		return element;
	}
	function iconButton(title: string, path: string, action: () => void) {
		const control = button("", action);
		control.title = title;
		control.setAttribute("aria-label", title);
		control.append(icon(path));
		return control;
	}
	function header(title: string, back = false) {
		const bar = document.createElement("div");
		bar.className = "caption-panel-header";
		bar.append(back ? iconButton(i18n.back, "M15 5l-7 7 7 7", home) : icon(subtitleButton.path));
		const heading = document.createElement("strong");
		heading.textContent = title;
		bar.append(heading);
		if (!back && custom && enabled && top && bottom) {
			const swap = iconButton(i18n.caption_swap, "M8 20V4m-5 5 5-5 5 5m3-5v16m-5-5 5 5 5-5", () => {
				if (!top || !bottom) return;
				const nextPrimary = promoteCaption(primary, captionCode(bottom));
				const nextSecondary = promoteCaption(secondary, captionCode(top));
				swap.disabled = true;
				wirelessRedstone.send(
					"setConfig",
					{
						settings: {
							"player.settings.subtitleLanguages": nextPrimary,
							"player.settings.secondaryLanguages": nextSecondary,
						},
					},
					(saved) => {
						swap.disabled = false;
						if (!saved || signal.aborted || !bottom) return;
						primary = nextPrimary;
						secondary = nextSecondary;
						[top, bottom] = [bottom, top];
						if (page === panel.lastElementChild) home(true);
					},
				);
			});
			bar.append(swap);
		}
		if (!back)
			bar.append(
				iconButton(
					i18n.caption_priority,
					"M10 3h4l1 2 2 1 2-1 2 4-2 2v2l2 2-2 4-2-1-2 1-1 2h-4l-1-2-2-1-2 1-2-4 2-2v-2L3 9l2-4 2 1 2-1ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
					() =>
						wirelessRedstone.send("openSettings", subtitlePriorityRoute, (opened) => {
							if (opened && !signal.aborted) closeSubtitlePanel();
						}),
				),
			);
		bar.append(iconButton(i18n.close, "M6 6l12 12M6 18 18 6", closeSubtitlePanel));
		const page = document.createElement("div");
		page.className = "caption-panel-page";
		page.append(bar);
		return page;
	}
	function save(settings: Partial<ReturnType<typeof config.getAll>>) {
		wirelessRedstone.send("setConfig", { settings });
		closeSubtitlePanel();
	}
	function pick(second: boolean) {
		const page = header(second ? i18n.caption_secondary : i18n.caption_primary, true);
		const key = second ? "player.settings.secondaryLanguages" : "player.settings.subtitleLanguages";
		const order = second ? secondary : primary;
		const choice = second ? bottom : top;
		const search = document.createElement("input");
		search.type = "search";
		search.placeholder = i18n.caption_search;
		search.setAttribute("aria-label", i18n.caption_search);
		const list = document.createElement("div");
		list.className = "caption-panel-list";
		const selected = choice && captionCode(choice);
		const codes = new Set([
			...(selected ? [selected] : []),
			...tracks.map(captionCode),
			captionCode(target),
			...order.filter((code) => code.endsWith(":translate")),
		]);
		const options = Array.from(codes, (code) => {
			const item = button("", () => save({ [key]: promoteCaption(order, code) }));
			showLanguage(item, code);
			item.setAttribute("aria-pressed", String(code === selected));
			if (code === selected) item.append(icon("M4 12l5 5L20 6"));
			item.disabled = !!(second && top && captionLanguage(code) === captionLanguage(top));
			return { item, query: (code + " " + item.textContent).toLowerCase() };
		});
		function filter() {
			const term = search.value.trim().toLowerCase();
			const matches = options.filter((o) => o.query.includes(term));
			list.replaceChildren(...matches.map((o) => o.item));
			if (!matches.length) list.textContent = i18n.caption_empty;
			list.scrollTop = 0;
		}
		search.oninput = filter;
		const field = document.createElement("label");
		field.append(icon("M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6"), search);
		page.append(field, list);
		filter();
		showPage(page, 1);
		search.focus({ preventScroll: true });
	}
	function nativeMenu() {
		const page = header(i18n.caption_panel);
		const list = document.createElement("div");
		list.className = "caption-panel-list";
		for (const track of tracks) {
			const item = button("", () => {
				selectTrack(track);
				closeSubtitlePanel();
			});
			showLanguage(item, captionCode(track));
			const selected = !!current && captionCode(current) === captionCode(track);
			item.setAttribute("aria-pressed", String(selected));
			if (selected) item.append(icon("M4 12l5 5L20 6"));
			list.append(item);
		}
		if (tracks.length) page.append(list);
		const translate = config.get("player.settings.subtitleTranslation");
		const dual = translate && config.get("player.settings.subtitleBilingual");
		const translation = button("", () => save({ "player.settings.subtitleTranslation": !translate }));
		translation.className = "caption-target";
		translation.setAttribute("aria-pressed", String(translate));
		translation.title = i18n.caption_priority;
		const language = document.createElement("span");
		language.textContent = captionName(names, target);
		const label = document.createElement("small");
		label.textContent = i18n.caption_priority;
		translation.append(language, label);
		if (translate) translation.append(icon("M4 12l5 5L20 6"));
		const controls = document.createElement("div");
		controls.className = "caption-track";
		const toggle = () => save({ "player.settings.subtitleTranslation": true, "player.settings.subtitleBilingual": !dual });
		const bilingual = button("", toggle);
		bilingual.setAttribute("aria-label", i18n.caption_bilingual);
		bilingual.setAttribute("role", "switch");
		bilingual.setAttribute("aria-checked", String(dual));
		controls.append(button(i18n.caption_bilingual, toggle), bilingual);
		page.append(translation, controls);
		if (dual) {
			let swapped = config.get("player.settings.subtitleSwap");
			const swap = button(i18n.caption_order, () => {
				swap.disabled = true;
				wirelessRedstone.send("setConfig", { settings: { "player.settings.subtitleSwap": !swapped } }, (saved) => {
					swap.disabled = false;
					if (!saved || signal.aborted) return;
					swapped = !swapped;
					swap.setAttribute("aria-pressed", String(swapped));
				});
			});
			swap.setAttribute("aria-pressed", String(swapped));
			swap.className = "caption-order";
			swap.append(icon("M8 20V4m-5 5 5-5 5 5m3-5v16m-5-5 5 5 5-5"));
			page.append(swap);
		}
		showPage(page, 0);
		panel.focus({ preventScroll: true });
	}
	function home(refresh = false) {
		const page = header(i18n.caption_panel);
		for (const second of [false, true]) {
			const group = document.createElement("div");
			group.className = "caption-track";
			const title = second ? i18n.caption_secondary : i18n.caption_primary;
			const row = button("", () => pick(second));
			const value = document.createElement("div");
			const label = document.createElement("div");
			label.textContent = title;
			value.append(label);
			const choice = second ? bottom : top;
			if (second && !enabled) value.append(i18n.off);
			else if (choice) showLanguage(value, captionCode(choice));
			else value.append(i18n.none);
			row.append(value);
			if (!second || enabled) row.append(icon("M9 6l6 6-6 6"));
			row.disabled = second && !enabled;
			group.append(row);
			if (second) {
				const toggle = button("", () => save({ "player.settings.secondaryEnabled": !enabled }));
				toggle.setAttribute("aria-label", title);
				toggle.setAttribute("role", "switch");
				toggle.setAttribute("aria-checked", String(enabled));
				group.append(toggle);
			}
			page.append(group);
		}
		const hint = document.createElement("footer");
		hint.textContent = i18n.caption_global;
		page.append(hint);
		showPage(page, refresh ? 0 : -1);
		panel.focus({ preventScroll: true });
	}
	player.append(panel);
	if (custom) home();
	else nativeMenu();
	if (!reducedMotion.matches) panel.animate({ opacity: [0, 1] }, { duration: 100, easing: "cubic-bezier(0, 0, 0.2, 1)" });
	const trigger = player.querySelector(".yttweak-function-button-subtitle-panel");
	trigger?.setAttribute("aria-expanded", "true");
	signal.addEventListener(
		"abort",
		() => {
			trigger?.setAttribute("aria-expanded", "false");
			panel.inert = true;
			if (reducedMotion.matches || !panel.isConnected) panel.remove();
			else
				panel.animate(
					{ opacity: [Number(getComputedStyle(panel).opacity), 0] },
					{ duration: 100, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
				).onfinish = () => panel.remove();
		},
		{ once: true },
	);
	document.addEventListener(
		"pointerdown",
		(event) => {
			if (event.target instanceof Node && !panel.contains(event.target) && !trigger?.contains(event.target)) closeSubtitlePanel();
		},
		{ capture: true, signal },
	);
	panel.addEventListener("keydown", (event) => {
		event.stopPropagation();
		if (event.key === "Escape") {
			closeSubtitlePanel();
			player.focus({ preventScroll: true });
		}
	});
	for (const name of ["click", "pointerdown", "mousedown", "dblclick", "wheel", "keyup"])
		panel.addEventListener(name, (event) => event.stopPropagation());
}
