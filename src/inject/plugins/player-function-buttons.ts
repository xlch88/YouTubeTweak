import { widgetStates } from "../shared/widget";
import { watchVideoId } from "../../util/watchVideoId";
import { buttonOrder, subtitleButton, widgets } from "../../util/functionButtons";
import { toggleSubtitlePanel } from "../util/subtitlePanel";
import { selectSubtitleTrack } from "./player-subtitle-language";
import wirelessRedstone from "../wirelessRedstone";
import { i18n } from "../i18n";
import config from "../config";
import { createLogger } from "../../logger";
import type { Plugin } from "../types";
import { activePlayer, videoPlayer } from "../shared/player";
import { touchPlayer } from "../util/helper";
import { shouldCollapsePlayerControls, watchPlayerControlLayout, watchPlayerControlTaps } from "../util/playerControlCollapse";

const logger = createLogger("player-function-buttons");

let enableFunctionCount = 0;

let playerTransformStyle: HTMLStyleElement | null = null;
export let yttBtnBox: HTMLDivElement | null = null;
let yttBtnRotate: HTMLSpanElement | null = null;
let yttBtnMirror: HTMLSpanElement | null = null;
let yttBtnScreenshot: HTMLSpanElement | null = null;

export let rotation = 0;
export let isMirror = false;

function ensurePlayerTransformStyle() {
	if (playerTransformStyle) return;

	playerTransformStyle = document.createElement("style");
	playerTransformStyle.id = "yttweak-player-transform";
	document.head.appendChild(playerTransformStyle);
}

function updatePlayerTransformStyle() {
	ensurePlayerTransformStyle();
	if (!playerTransformStyle) return;
	if (rotation === 0 && !isMirror) {
		playerTransformStyle.textContent = "";
		return;
	}
	if (!activePlayer.videoStream || !activePlayer.player) return;

	let transformStr = `rotate(${rotation}deg)`;

	if (isMirror) {
		transformStr += " scaleX(-1)";
	}

	if (rotation == 90 || rotation == 270) {
		if (activePlayer.videoStream.videoHeight > activePlayer.videoStream.videoWidth) {
			transformStr += ` scale(${activePlayer.player.clientWidth / activePlayer.player.clientHeight})`;
		} else {
			transformStr += ` scale(${activePlayer.player.clientHeight / activePlayer.player.clientWidth})`;
		}
	}

	playerTransformStyle.textContent = `
		#${activePlayer.player.id} video {
			transform: ${transformStr} !important;
		}
	`;
}

function sanitizeFileName(value: string) {
	return (
		value
			.replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, 120) || (__APP_BRANDING__.isSafari ? "video" : "youtube-video")
	);
}

function formatTimestamp(seconds: number) {
	const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
	const h = Math.floor(safeSeconds / 3600);
	const m = Math.floor((safeSeconds % 3600) / 60);
	const s = safeSeconds % 60;

	return h > 0
		? `${h.toString().padStart(2, "0")}-${m.toString().padStart(2, "0")}-${s.toString().padStart(2, "0")}`
		: `${m.toString().padStart(2, "0")}-${s.toString().padStart(2, "0")}`;
}

function getScreenshotFileName(video: HTMLVideoElement) {
	const title =
		activePlayer.player?.getVideoData?.()?.title ||
		activePlayer.player?.getPlayerResponse?.()?.videoDetails?.title ||
		document.title.replace(/\s+-\s+YouTube$/, "");

	return `${sanitizeFileName(title)}-${formatTimestamp(video.currentTime)}.png`;
}

function prepareScreenshotWindowDocument(screenshotWindow: Window) {
	const screenshotDocument = screenshotWindow.document;
	screenshotWindow.stop();
	screenshotDocument.title = i18n.screenshot + " · " + i18n.screenshot_save;

	const head = screenshotDocument.head || screenshotDocument.documentElement.appendChild(screenshotDocument.createElement("head"));
	const body = screenshotDocument.body || screenshotDocument.documentElement.appendChild(screenshotDocument.createElement("body"));
	if (!screenshotDocument.getElementById("yttweak-screenshot-window-style")) {
		const style = screenshotDocument.createElement("style");
		style.id = "yttweak-screenshot-window-style";
		style.textContent = `
			html,
			body {
				margin: 0;
				width: 100%;
				height: 100%;
				background: #111;
				color: #fff;
				font-family: system-ui, sans-serif;
			}
			body {
				display: flex;
				align-items: center;
				justify-content: center;
			}
			img {
				display: block;
				max-width: 100%;
				max-height: 100%;
				object-fit: contain;
			}
			.yttweak-screenshot-message {
				padding: 24px;
				text-align: center;
				font-size: 14px;
			}
		`;
		head.appendChild(style);
	}

	return body;
}

function showScreenshotWindowMessage(screenshotWindow: Window | null, message: string) {
	try {
		if (!screenshotWindow || screenshotWindow.closed) return;
		const body = prepareScreenshotWindowDocument(screenshotWindow);
		body.replaceChildren();
		const messageElement = screenshotWindow.document.createElement("div");
		messageElement.className = "yttweak-screenshot-message";
		messageElement.textContent = message;
		body.appendChild(messageElement);
	} catch (error) {
		logger.warn("Failed to update video screenshot window:", error);
	}
}

function openScreenshotWindow() {
	const popupWidth = Math.min(Math.max(activePlayer.videoStream?.videoWidth ?? 1280, 640), 1600);
	const popupHeight = Math.min(Math.max(activePlayer.videoStream?.videoHeight ?? 720, 420), 1000);
	const screenshotWindow = window.open("about:blank", "_blank", `popup=yes,width=${popupWidth},height=${popupHeight}`);

	if (!screenshotWindow) {
		logger.warn("Failed to open video screenshot window.");
		return null;
	}

	showScreenshotWindowMessage(screenshotWindow, i18n.screenshot_generating);
	screenshotWindow.focus();

	return screenshotWindow;
}

function showScreenshotBlob(screenshotWindow: Window | null, blob: Blob, fileName: string) {
	if (!screenshotWindow || screenshotWindow.closed) {
		return;
	}

	const imageUrl = URL.createObjectURL(blob);
	try {
		const body = prepareScreenshotWindowDocument(screenshotWindow);
		body.replaceChildren();

		const image = screenshotWindow.document.createElement("img");
		image.src = imageUrl;
		image.alt = fileName;
		image.title = i18n.screenshot_save;
		body.appendChild(image);
		screenshotWindow.addEventListener(
			"keydown",
			(event) => {
				if (!event.ctrlKey || event.key.toLowerCase() !== "s") {
					return;
				}

				event.preventDefault();
				event.stopPropagation();

				const link = screenshotWindow.document.createElement("a");
				link.href = imageUrl;
				link.download = fileName;
				link.style.display = "none";
				body.appendChild(link);
				link.click();
				link.remove();
			},
			true,
		);
		screenshotWindow.addEventListener("unload", () => URL.revokeObjectURL(imageUrl), { once: true });
		screenshotWindow.focus();
	} catch (error) {
		URL.revokeObjectURL(imageUrl);
		logger.warn("Failed to show video screenshot window:", error);
	}
}

function downloadCurrentVideoFrame() {
	touchPlayer();

	const video = activePlayer.videoStream;
	if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
		logger.warn("Video frame is not ready for screenshot.");
		return false;
	}

	const canvas = document.createElement("canvas");
	canvas.width = video.videoWidth;
	canvas.height = video.videoHeight;

	const context = canvas.getContext("2d");
	if (!context) {
		logger.warn("Canvas 2D context is not available.");
		return false;
	}

	const screenshotWindow = openScreenshotWindow();
	if (!screenshotWindow) return false;

	try {
		context.drawImage(video, 0, 0, canvas.width, canvas.height);
		canvas.toBlob((blob) => {
			if (!blob) {
				logger.warn("Failed to export video screenshot.");
				showScreenshotWindowMessage(screenshotWindow, i18n.screenshot_failed);
				return;
			}

			showScreenshotBlob(screenshotWindow, blob, getScreenshotFileName(video));
		}, "image/png");
		return true;
	} catch (error) {
		logger.error("Failed to capture video screenshot:", error);
		showScreenshotWindowMessage(screenshotWindow, i18n.screenshot_failed);
		return false;
	}
}

export function rotateVideo(deltaDegrees: 90 | -90 = 90) {
	touchPlayer();
	rotation = (rotation + deltaDegrees + 360) % 360;
	yttBtnRotate?.setAttribute("text", `${rotation}`);
	updatePlayerTransformStyle();
	return rotation;
}

export function toggleMirrorVideo() {
	touchPlayer();
	isMirror = !isMirror;
	yttBtnMirror?.setAttribute("text", isMirror ? `⬅` : `➡`);
	updatePlayerTransformStyle();
	return isMirror;
}

export function resetVideoRotationAndMirror() {
	rotation = 0;
	isMirror = false;
	yttBtnRotate?.setAttribute("text", "0");
	yttBtnMirror?.setAttribute("text", "➡");
	updatePlayerTransformStyle();
}

export function captureVideoScreenshot() {
	return downloadCurrentVideoFrame();
}

export function createBox() {
	ensurePlayerTransformStyle();
	const leftControls = videoPlayer.buttonBar ?? videoPlayer.player?.querySelector(".ytp-left-controls");
	if (!leftControls) return;
	if (!yttBtnBox) {
		yttBtnBox = document.createElement("div");
		yttBtnBox.className = "yttweak-player-function-buttons";
		yttBtnBox.style.display = enableFunctionCount <= 0 ? "none" : "flex";
	}
	if (yttBtnBox.parentElement !== leftControls) {
		leftControls.insertBefore(
			yttBtnBox,
			videoPlayer.buttonBar ? leftControls.firstChild : leftControls.querySelector(".ytp-volume-area"),
		);
	}
}

export function updateFunctionButtonCollapseAnchor() {
	if (!yttBtnBox) return;

	const buttons = Array.from(yttBtnBox.querySelectorAll<HTMLSpanElement>(":scope > span"));
	const order = buttonOrder(config.get("player.ui.functionButtons.order"));
	for (const button of buttons) {
		const index = order.findIndex((id) => button.classList.contains("yttweak-function-button-" + id));
		button.style.order = String(index);
	}
	buttons.sort((a, b) => Number(a.style.order) - Number(b.style.order));
	const firstVisibleButton = buttons.find((button) => getComputedStyle(button).display !== "none");
	buttons.forEach((button) => {
		button.classList.toggle("yttweak-function-button-collapse-anchor", button === firstVisibleButton);
	});
}

export function refreshFunctionButtonLayout() {
	document.body.classList.toggle(
		"yttweak-player-collapse-function-buttons",
		shouldCollapsePlayerControls(config.get("player.ui.functionButtons.collapseButtons")),
	);
}

function applyFunctionButtonCollapseState() {
	refreshFunctionButtonLayout();
	updateFunctionButtonCollapseAnchor();
}

export function updateFuncBtnStatus(enable = true) {
	enable ? enableFunctionCount++ : enableFunctionCount--;
	if (yttBtnBox) yttBtnBox.style.display = enableFunctionCount <= 0 ? "none" : "flex";
	applyFunctionButtonCollapseState();
}

const widgetButtons = [
	...widgets,
	{
		key: null,
		button: subtitleButton.key,
		id: subtitleButton.icon,
		icon: subtitleButton.path,
		message: "caption_panel",
	} as const,
].map(({ key, button, id, icon, message }) => {
	let control: HTMLSpanElement | undefined;
	function refresh() {
		if (!control) return;
		control.style.display = config.get(button) ? "flex" : "none";
		if (key) control.setAttribute("aria-pressed", String(widgetStates.get(key)?.active ?? false));
		else control.setAttribute("aria-haspopup", "dialog");
	}
	const plugin: Plugin = {
		initPlayer() {
			createBox();
			if (!yttBtnBox || control) return;
			control = document.createElement("span");
			control.className = "yttweak-function-button-" + id + " yttweak-widget-button";
			if (key) widgetStates.get(key)!.refresh = refresh;
			control.title = i18n[message];
			control.setAttribute("aria-label", i18n[message]);
			control.setAttribute("role", "button");
			control.tabIndex = 0;
			const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("viewBox", "0 0 24 24");
			const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
			path.setAttribute("d", icon);
			svg.append(path);
			control.append(svg);
			control.onclick = (event) => {
				event.stopPropagation();
				event.preventDefault();
				touchPlayer();
				if (!key) return toggleSubtitlePanel(selectSubtitleTrack);
				const state = widgetStates.get(key);
				const id = watchVideoId(location.href);
				if (state && id && config.get(`${key}.musicOnly` as const)) {
					if (state.override === id && state.active) {
						state.override = "";
						state.sync();
						return;
					}
					if (!state.active) {
						state.override = id;
						if (config.get(key)) return state.sync();
					}
				}
				// Wait for storage confirmation so the isolated loader sees the new state too.
				wirelessRedstone.send("setConfig", { settings: { [key]: !config.get(key) } });
			};
			control.onkeydown = (event) => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				event.stopPropagation();
				if (!event.repeat) control?.click();
			};
			yttBtnBox.appendChild(control);
			refresh();
			updateFunctionButtonCollapseAnchor();
		},
		enable() {
			refresh();
			updateFuncBtnStatus(true);
		},
		disable() {
			refresh();
			updateFuncBtnStatus(false);
		},
		configUpdate(previous, next) {
			if (key && previous[key] !== next[key]) refresh();
			return false;
		},
	};
	return [button, plugin] as const;
});

export default {
	...Object.fromEntries(widgetButtons),
	"player.ui.functionButtons.enableRotateButton": {
		initPlayer() {
			createBox();

			if (!yttBtnRotate) {
				yttBtnRotate = document.createElement("span");
				yttBtnRotate.className = "yttweak-function-button-rotate";
				yttBtnRotate.title = i18n.rotate;
				yttBtnRotate.setAttribute("text", `${rotation}`);
				yttBtnRotate.onclick = () => {
					rotateVideo(90);
				};
				yttBtnBox?.appendChild(yttBtnRotate);
				updateFunctionButtonCollapseAnchor();
			}
		},
		enable() {
			document.body.classList.add("yttweak-player-enable-rotate-button");
			updateFuncBtnStatus(true);
		},
		disable() {
			document.body.classList.remove("yttweak-player-enable-rotate-button");
			rotation = 0;
			yttBtnRotate?.setAttribute("text", "0");
			updatePlayerTransformStyle();
			updateFuncBtnStatus(false);
		},
	},
	"player.ui.functionButtons.enableMirrorButton": {
		initPlayer() {
			createBox();

			// mirror button
			if (!yttBtnMirror) {
				yttBtnMirror = document.createElement("span");
				yttBtnMirror.className = "yttweak-function-button-mirror";
				yttBtnMirror.title = i18n.mirror;
				yttBtnMirror.setAttribute("text", `➡`);
				yttBtnMirror.onclick = () => {
					toggleMirrorVideo();
				};
				yttBtnBox?.appendChild(yttBtnMirror);
				updateFunctionButtonCollapseAnchor();
			}
		},
		enable() {
			document.body.classList.add("yttweak-player-enable-mirror-button");
			updateFuncBtnStatus(true);
		},
		disable() {
			document.body.classList.remove("yttweak-player-enable-mirror-button");
			isMirror = false;
			yttBtnMirror?.setAttribute("text", "➡");
			updatePlayerTransformStyle();
			updateFuncBtnStatus(false);
		},
	},
	"player.ui.functionButtons.enableScreenshotButton": {
		initPlayer() {
			createBox();

			if (!yttBtnScreenshot) {
				yttBtnScreenshot = document.createElement("span");
				yttBtnScreenshot.className = "yttweak-function-button-screenshot";
				yttBtnScreenshot.title = i18n.capture_frame;
				yttBtnScreenshot.setAttribute("role", "button");
				yttBtnScreenshot.setAttribute("aria-label", i18n.capture_frame);
				yttBtnScreenshot.onclick = (event) => {
					event.preventDefault();
					event.stopPropagation();
					downloadCurrentVideoFrame();
				};
				yttBtnBox?.appendChild(yttBtnScreenshot);
				updateFunctionButtonCollapseAnchor();
			}
		},
		enable() {
			document.body.classList.add("yttweak-player-enable-screenshot-button");
			updateFuncBtnStatus(true);
		},
		disable() {
			document.body.classList.remove("yttweak-player-enable-screenshot-button");
			updateFuncBtnStatus(false);
		},
	},
	"player.ui.functionButtons.collapseButtons": {
		initPlayer(signal) {
			watchPlayerControlTaps(signal);
			watchPlayerControlLayout(signal, refreshFunctionButtonLayout);
			applyFunctionButtonCollapseState();
		},
		videoSrcChange() {
			applyFunctionButtonCollapseState();
		},
		configUpdate(oldConfig, newConfig) {
			const hasUpdate =
				oldConfig["player.ui.functionButtons.order"] !== newConfig["player.ui.functionButtons.order"] ||
				oldConfig["player.ui.functionButtons.collapseButtons"] !== newConfig["player.ui.functionButtons.collapseButtons"] ||
				oldConfig["player.ui.collapseSpeedButtons"] !== newConfig["player.ui.collapseSpeedButtons"] ||
				oldConfig["player.ui.speedButtons"]?.join(",") !== newConfig["player.ui.speedButtons"]?.join(",") ||
				oldConfig["player.ui.enableSpeedButtons"] !== newConfig["player.ui.enableSpeedButtons"] ||
				oldConfig["other.playerNetworkSpeed.mode"] !== newConfig["other.playerNetworkSpeed.mode"] ||
				oldConfig["other.playerNetworkSpeed.trackPageTraffic"] !== newConfig["other.playerNetworkSpeed.trackPageTraffic"];

			if (hasUpdate) {
				applyFunctionButtonCollapseState();
			}
			return false;
		},
	},
} as Record<string, Plugin>;
