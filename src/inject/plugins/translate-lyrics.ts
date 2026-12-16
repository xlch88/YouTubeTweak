import { i18n } from "../i18n";
import config from "../config";
import type { Plugin } from "../types";
import { getTargetLanguage, shouldSkipAutoTranslation, translateLyricLines } from "../util/translate";

let timer: number | undefined;
let active: { source: HTMLElement; key: string; output: HTMLDivElement; controller: AbortController } | undefined;

function clearLyrics() {
	active?.controller.abort();
	active?.output.remove();
	active = undefined;
}

async function updateLyrics() {
	// Music also uses description shelves for artist biographies. Only MPLY tabs contain lyrics.
	const tab = document.querySelector<HTMLElement & { data?: { endpoint?: { browseEndpoint?: { browseId?: string } } } }>(
		"ytmusic-player-page ytmusic-tab-renderer",
	);
	const id = tab?.data?.endpoint?.browseEndpoint?.browseId;
	const source =
		id?.startsWith("MPLY") && tab?.getClientRects().length
			? tab.querySelector<HTMLElement>("ytmusic-description-shelf-renderer yt-formatted-string.non-expandable.description")
			: null;
	const text = source?.textContent;
	if (!source || !text?.trim()) return clearLyrics();

	const target = getTargetLanguage();
	const key = JSON.stringify([id, target, config.get("comment.neverTranslateLanguages"), text]);
	if (active?.source === source && active.key === key && active.output.nextElementSibling === source) return;
	clearLyrics();

	const output = document.createElement("div");
	output.className = "yttweak-lyrics";
	source.before(output);
	const controller = new AbortController();
	active = { source, key, output, controller };

	const lines = text.split(/\r\n?|\n/);
	const button = document.createElement("button");
	button.type = "button";
	button.textContent = i18n.translate_lyrics;

	try {
		const { byLine, languages } = await translateLyricLines(lines, target, controller.signal);
		if (
			active?.output !== output ||
			!output.isConnected ||
			source.textContent !== text ||
			tab?.data?.endpoint?.browseEndpoint?.browseId !== id
		)
			return;
		if (![...byLine].some(([line, translation]) => translation && translation !== line)) return;

		const render = () => {
			const fragment = document.createDocumentFragment();
			for (const line of lines) {
				const original = document.createElement("div");
				original.dir = "auto";
				original.textContent = line;
				fragment.append(original);
				const translated = byLine.get(line.trim());
				if (!translated || translated === line.trim()) continue;
				const translation = document.createElement("div");
				translation.className = "yttweak-lyric-translation";
				translation.dir = "auto";
				translation.lang = target.replaceAll("_", "-");
				translation.textContent = translated;
				fragment.append(translation);
			}
			output.replaceChildren(fragment);
		};

		// A refrain or a short interjection can be detected in a different language.
		const detected = languages.filter(Boolean);
		if (detected.length && detected.filter((lang) => shouldSkipAutoTranslation(lang, target)).length >= detected.length / 2) {
			button.onclick = render;
			output.append(button);
		} else render();
	} catch {
		if (controller.signal.aborted) return;
		// Leave Music's original visible and retry only on user action.
		button.onclick = () => {
			clearLyrics();
			void updateLyrics();
		};
		output.append(button);
	}
}

function syncVisibility() {
	window.clearInterval(timer);
	timer = undefined;
	if (document.hidden) return;
	void updateLyrics();
	timer = window.setInterval(updateLyrics, 500);
}
export default {
	"translate.enable.lyrics": {
		enable() {
			if (location.hostname !== "music.youtube.com" || timer !== undefined) return;
			document.addEventListener("visibilitychange", syncVisibility);
			syncVisibility();
		},
		disable() {
			document.removeEventListener("visibilitychange", syncVisibility);
			window.clearInterval(timer);
			timer = undefined;
			clearLyrics();
		},
	},
} satisfies Record<string, Plugin>;
