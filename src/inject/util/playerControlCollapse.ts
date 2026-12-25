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

// Measuring by expanding live buttons starts their delayed collapse on every resize,
// including every frame of another extension's animation in the right controls.
function getStripWidth(strip: Element | null, mode: PlayerButtonCollapseMode) {
	if (!strip) return 0;
	const style = getComputedStyle(strip);
	if (style.display === "none") return 0;

	const track = strip.querySelector(".yttweak-speed-button-track") ?? strip;
	let count = 0;
	for (const button of track.children) {
		if (getComputedStyle(button).display === "none") continue;
		count++;
		if (mode === "always") break;
	}
	return (
		Number.parseFloat(style.marginLeft) +
		Number.parseFloat(style.marginRight) +
		Number.parseFloat(style.paddingLeft) +
		Number.parseFloat(style.paddingRight) +
		count * Number.parseFloat(style.getPropertyValue("--yttweak-button-width")) +
		Math.max(0, count - 1) * Number.parseFloat(style.getPropertyValue("--yttweak-button-gap")) +
		getOuterWidth(strip.querySelector(".yttweak-pitch-toggle"))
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
	const leftControlsWidth = Array.from(leftControls.children).reduce(
		(width, element) =>
			width +
			(element === functionButtons
				? getStripWidth(element, config.get("player.ui.functionButtons.collapseButtons"))
				: Math.max(getOuterWidth(element), element.matches(".ytp-volume-area") ? 120 : 0)),
		0,
	);
	const requiredWidth =
		leftControlsWidth +
		getStripWidth(speedButtons, config.get("player.ui.collapseSpeedButtons")) +
		(config.get("other.playerNetworkSpeed.mode") === "off" ? 0 : config.get("other.playerNetworkSpeed.trackPageTraffic") ? 170 : 105) +
		getOuterWidth(rightControls);
	return requiredWidth >= controls.getBoundingClientRect().width;
}
