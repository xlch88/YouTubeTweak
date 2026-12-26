import config from "../config";
import { videoPlayer } from "../shared/player";
import { touchPlayer } from "./helper";

import type { PlayerButtonCollapseMode } from "@/defaultConfig";

export function watchPlayerControlTaps(signal: AbortSignal) {
	let open: HTMLElement | null = null;
	let keepVisible: number | undefined;
	let overflow: ResizeObserver | undefined;
	const collapsible =
		"body.yttweak-player-collapse-function-buttons .yttweak-player-function-buttons, body[yttweak-collapse-speed-buttons] .yttweak-speed-buttons";
	let pending: { strip: HTMLElement; pointerId: number } | null = null;
	let handled: { strip: HTMLElement; time: number; x: number; y: number } | null = null;
	const options = { capture: true, signal };

	function close() {
		if (keepVisible !== undefined) window.clearInterval(keepVisible);
		keepVisible = undefined;
		overflow?.disconnect();
		overflow = undefined;
		open?.classList.remove("yttweak-tap-open", "yttweak-tap-overflow");
		open = null;
		pending = null;
	}

	function expand(strip: HTMLElement) {
		open = strip;
		strip.classList.add("yttweak-tap-open");
		const left = strip.parentElement;
		if (left?.matches(".ytp-left-controls")) {
			// The native left group clips its children even when the buttons have a higher z-index.
			overflow = new ResizeObserver(() => {
				const bounds = left.getBoundingClientRect();
				const buttons = strip.getBoundingClientRect();
				strip.classList.toggle("yttweak-tap-overflow", buttons.left < bounds.left || buttons.right > bounds.right);
			});
			overflow.observe(left);
			overflow.observe(strip);
		}
		touchPlayer();
		keepVisible = window.setInterval(() => {
			if (!strip.isConnected || !strip.matches(collapsible) || !touchPlayer()) close();
		}, 600);
	}

	// A touchscreen can leave :hover latched. Restore it only for a real mouse or trackpad.
	function resumeHover(event?: PointerEvent) {
		if (event && event.pointerType !== "mouse") return;
		close();
		document.body.classList.remove("yttweak-touch-controls");
		document.removeEventListener("pointermove", resumeHover, true);
	}

	function onPointerDown(event: PointerEvent) {
		if (!event.isPrimary) return;
		handled = pending = null;
		if (event.pointerType !== "touch" || !(event.target instanceof Element)) return;
		const strip = event.target.closest<HTMLElement>(collapsible);
		if (open && open !== strip) close();
		if (!strip || event.target.closest(".yttweak-pitch-toggle")) return;
		pending = { strip, pointerId: event.pointerId };
		if (strip === open) return;

		// A mouse may already have expanded the group before the finger touches it.
		const folded = Array.from(strip.querySelectorAll("span")).some((button) => {
			const style = getComputedStyle(button);
			// Safari can apply :hover before pointerdown, while the button is still zero-width.
			return style.display !== "none" && (style.pointerEvents === "none" || button.offsetWidth === 0);
		});
		document.body.classList.add("yttweak-touch-controls");
		document.addEventListener("pointermove", resumeHover, options);
		if (!folded) {
			expand(strip);
			return;
		}
		// Don't start the speed slider on the opening tap.
		event.stopPropagation();
	}

	function onPointerUp(event: PointerEvent) {
		if (!pending || pending.pointerId !== event.pointerId) return;
		const { strip } = pending;
		pending = null;
		if (!(event.target instanceof Element) || !strip.contains(event.target)) return close();

		// Safari may omit click entirely or send it as a mouse event after touch.
		handled = { strip, time: event.timeStamp, x: event.clientX, y: event.clientY };
		if (strip !== open) {
			event.stopPropagation();
			expand(strip);
			return;
		}
		close();
		// With the slider enabled its own pointerup already handles both taps and drags.
		if (strip.matches(".yttweak-speed-buttons") && document.body.hasAttribute("yttweak-enable-speed-slider")) return;
		// YouTube can intercept synthetic clicks before they reach the player's buttons.
		const button = event.target.closest("span");
		if (button && strip.contains(button)) button.onclick?.(event);
	}

	function onClick(event: MouseEvent) {
		// Safari may retarget the click to the control uncovered by the collapsing strip.
		// A new pointerdown clears this guard. Keep keyboard and programmatic clicks working.
		if (
			handled &&
			event.isTrusted &&
			event.detail > 0 &&
			event.timeStamp - handled.time < 750 &&
			((event.target instanceof Element && handled.strip.contains(event.target)) ||
				Math.hypot(event.clientX - handled.x, event.clientY - handled.y) < 12)
		) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		close();
	}

	document.addEventListener("pointerdown", onPointerDown, options);
	document.addEventListener("pointerup", onPointerUp, options);
	document.addEventListener("pointercancel", close, options);
	document.addEventListener("click", onClick, options);
	signal.addEventListener("abort", () => resumeHover(), { once: true });
}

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
	if (videoPlayer.buttonBar) return false;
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
