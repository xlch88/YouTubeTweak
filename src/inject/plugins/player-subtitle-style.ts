import { subtitleStyle } from "../../util/subtitleStyle";
import config from "../config";
import { videoPlayer } from "../shared/player";
import { secondaryLineCount } from "../util/captionTranslation";
import type { Plugin } from "../types";

// Use YouTube's inline declarations, never the computed values after our overrides.
function plainCaption(box: Element) {
	if (
		!(box instanceof HTMLElement) ||
		!box.matches(".caption-window.ytp-caption-window-bottom") ||
		box.classList.length !== 2 ||
		box.style.textAlign !== "center" ||
		// A single plain bottom caption may be anchored to a side. Leave multi-window layouts alone.
		(box.style.left !== "50%" && (box.parentElement?.childElementCount !== 1 || !(box.style.left || box.style.right).endsWith("%"))) ||
		box.style.bottom !== "2%" ||
		Array.from(box.style).some(
			(key) => !["touch-action", "text-align", "left", "right", "max-width", "width", "margin-left", "bottom"].includes(key),
		)
	)
		return false;

	const text = box.firstElementChild;
	if (
		!(text instanceof HTMLElement) ||
		box.childElementCount !== 1 ||
		text.className !== "captions-text" ||
		Array.from(text.style).some((key) => key !== "overflow-wrap" && key !== "display") ||
		!text.childElementCount
	)
		return false;

	let size = "";
	for (const line of Array.from(text.children)) {
		if (
			!(line instanceof HTMLElement) ||
			line.className !== "caption-visual-line" ||
			Array.from(line.style).some((key) => key !== "display") ||
			line.childElementCount !== 1
		)
			return false;
		const segment = line.firstElementChild;
		if (!(segment instanceof HTMLElement) || segment.className !== "ytp-caption-segment" || segment.childElementCount) return false;
		const style = segment.style;
		size ||= style.fontSize;
		if (
			!size ||
			style.fontSize !== size ||
			style.color !== "rgb(255, 255, 255)" ||
			(style.fill && style.fill !== style.color) ||
			!style.fontFamily.includes("YouTube Noto") ||
			!["rgba(8, 8, 8, 0.75)", "rgba(0, 0, 0, 0.75)"].includes(style.backgroundColor) ||
			!["", "initial", "none"].includes(style.backgroundImage) ||
			Array.from(style).some(
				(key) => !/^(display|white-space(-collapse)?|text-wrap-mode|background-.+|font-size|color|fill|font-family)$/.test(key),
			)
		)
			return false;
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
		for (const box of Array.from(container.children)) {
			const plain = plainCaption(box);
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
	const captions = new MutationObserver(update);
	const detach = () => {
		captions.disconnect();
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
