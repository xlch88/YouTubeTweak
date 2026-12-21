import { subtitleStyle } from "../../util/subtitleStyle";
import config from "../config";
import { videoPlayer } from "../shared/player";
import { secondaryLineCount, hasAuthoredLayout } from "../util/captionTranslation";
import type { Plugin } from "../types";

// Dragging and player preferences change inline styles, not the structure of a text cue.
function plainCaption(box: Element) {
	if (!box.matches(".caption-window") || box.childElementCount !== 1) return false;
	const text = box.firstElementChild!;
	if (!text.matches(".captions-text") || !text.childElementCount) return false;
	for (const line of Array.from(text.children)) {
		if (!line.matches(".caption-visual-line") || !line.childElementCount) return false;
		for (const segment of Array.from(line.children)) {
			if (!segment.matches(".ytp-caption-segment") || segment.childElementCount) return false;
		}
	}
	return true;
}

let cleanup: (() => void) | undefined;

function attach() {
	cleanup?.();
	const player = videoPlayer.player;
	if (!player || !config.get("player.settings.subtitleStyle")) return;
	const vars: Record<string, string> = subtitleStyle(config.get("player.settings.subtitleAppearance"));
	const secondary = config.get("player.settings.secondaryAppearance");
	if (secondary !== "inherit") {
		for (const [key, value] of Object.entries(subtitleStyle(secondary))) {
			vars[key.replace("-caption-", "-secondary-")] = value;
		}
	}
	let container: HTMLElement | null = null;
	const update = () => {
		if (!container) return;
		// YouTube shows a separate language notice alongside the first cue after switching tracks.
		const authored = hasAuthoredLayout();
		for (const box of Array.from(container.children)) {
			const plain = !authored && plainCaption(box);
			box.toggleAttribute("data-yttweak-plain", plain);
			if (!plain || secondary === "inherit") {
				box.querySelectorAll("[data-yttweak-secondary]").forEach((line) => line.removeAttribute("data-yttweak-secondary"));
				continue;
			}
			const lines = Array.from(box.querySelectorAll(".caption-visual-line"));
			const count = secondaryLineCount(lines.map((line) => line.textContent ?? ""));
			lines.forEach((line, index) => line.toggleAttribute("data-yttweak-secondary", index >= lines.length - count));
		}
	};
	// Match YouTube's 100% size on a 16:9 player, independent of the user's native font size.
	const resize = new ResizeObserver(([entry]) => {
		if (entry.target === container && entry.contentRect.height)
			container.style.setProperty("--yttweak-caption-size", entry.contentRect.height / 22.5 + "px");
	});
	const captions = new MutationObserver(update);
	const detach = () => {
		captions.disconnect();
		resize.disconnect();
		container?.style.removeProperty("--yttweak-caption-size");
		container?.querySelectorAll("[data-yttweak-plain]").forEach((box) => box.removeAttribute("data-yttweak-plain"));
		container?.querySelectorAll("[data-yttweak-secondary]").forEach((line) => line.removeAttribute("data-yttweak-secondary"));
		for (const key in vars) container?.style.removeProperty(key);
	};
	const sync = () => {
		const next = player.querySelector<HTMLElement>(".ytp-caption-window-container");
		if (next === container) return;
		detach();
		container = next;
		if (!container) return;
		for (const [key, value] of Object.entries(vars)) container.style.setProperty(key, value);
		resize.observe(container);
		captions.observe(container, { childList: true, characterData: true, subtree: true, attributeFilter: ["style", "class"] });
		update();
	};
	const layers = new MutationObserver(sync);
	layers.observe(player, { childList: true });
	sync();
	cleanup = () => {
		layers.disconnect();
		detach();
		cleanup = undefined;
	};
}

export default {
	"player.settings.subtitleStyle": {
		initPlayer(signal) {
			attach();
			signal.addEventListener("abort", () => cleanup?.(), { once: true });
		},
		enable: attach,
		disable: () => cleanup?.(),
		configUpdate: (prev, next) =>
			prev["player.settings.subtitleAppearance"] !== next["player.settings.subtitleAppearance"] ||
			prev["player.settings.secondaryAppearance"] !== next["player.settings.secondaryAppearance"],
	},
} satisfies Record<string, Plugin>;
