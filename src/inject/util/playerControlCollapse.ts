import config from "../config";
import { videoPlayer } from "../shared/player";

import type { PlayerButtonCollapseMode } from "@/defaultConfig";

export function watchPlayerControlLayout(signal: AbortSignal, refresh: () => void) {
	const { controls, videoStream } = videoPlayer;
	if (!controls || !videoStream) return;

	let frame: number | undefined;
	function schedule() {
		if (frame !== undefined || signal.aborted) return;
		frame = requestAnimationFrame(() => {
			frame = undefined;
			refresh();
		});
	}

	// Native buttons can appear after playback starts without resizing the bar.
	// Avoid observing our animated strips or the flexible space that they consume.
	const sizes = new ResizeObserver(schedule);
	const observeControls = () => {
		sizes.disconnect();
		sizes.observe(controls);
		for (const element of controls.querySelectorAll(".ytp-right-controls, .ytp-left-controls > .ytp-button, .ytp-time-contents")) {
			sizes.observe(element);
		}
	};
	const children = new MutationObserver(observeControls);
	children.observe(controls, { childList: true });
	const left = controls.querySelector(".ytp-left-controls");
	if (left) children.observe(left, { childList: true });
	observeControls();
	videoStream.addEventListener("canplay", schedule, { signal });
	window.addEventListener("resize", schedule, { signal });
	signal.addEventListener(
		"abort",
		() => {
			children.disconnect();
			sizes.disconnect();
			if (frame !== undefined) cancelAnimationFrame(frame);
		},
		{ once: true },
	);
}

function getOuterWidth(element: Element | null) {
	if (!element) return 0;

	const style = getComputedStyle(element);
	if (style.display === "none") return 0;

	return (
		Math.max(element.getBoundingClientRect().width, element.matches(".ytp-time-display") ? element.scrollWidth : 0) +
		(Number.parseFloat(style.marginLeft) || 0) +
		(Number.parseFloat(style.marginRight) || 0)
	);
}

export function shouldCollapsePlayerControls(mode: PlayerButtonCollapseMode) {
	if (mode === "always") return true;
	if (mode === "never") return false;

	const controls = videoPlayer.controls;
	const leftControls = controls?.querySelector(".ytp-left-controls");
	const rightControls = controls?.querySelector(".ytp-right-controls");
	if (!controls || !leftControls || !rightControls) return false;

	const speedButtons = controls.querySelector(".yttweak-speed-buttons");
	const functionButtons = leftControls.querySelector(".yttweak-player-function-buttons");
	const speedMeasureClass =
		config.get("player.ui.collapseSpeedButtons") === "always"
			? "yttweak-measure-speed-buttons-collapsed"
			: "yttweak-measure-speed-buttons-expanded";
	const functionMeasureClass =
		config.get("player.ui.functionButtons.collapseButtons") === "always"
			? "yttweak-measure-function-buttons-collapsed"
			: "yttweak-measure-function-buttons-expanded";

	speedButtons?.classList.add(speedMeasureClass);
	functionButtons?.classList.add(functionMeasureClass);
	try {
		const leftControlsWidth = Array.from(leftControls.children).reduce(
			(width, element) =>
				width + (element.matches(".ytp-volume-area") ? Math.max(getOuterWidth(element), 120) : getOuterWidth(element)),
			0,
		);
		const requiredWidth =
			leftControlsWidth +
			getOuterWidth(speedButtons) +
			(config.get("other.playerNetworkSpeed.mode") === "off"
				? 0
				: config.get("other.playerNetworkSpeed.trackPageTraffic")
					? 170
					: 105) +
			getOuterWidth(rightControls);
		return requiredWidth >= controls.getBoundingClientRect().width;
	} finally {
		speedButtons?.classList.remove(speedMeasureClass);
		functionButtons?.classList.remove(functionMeasureClass);
	}
}
