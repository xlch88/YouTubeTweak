import { widgets } from "../../util/functionButtons";
import { adjacentSpeed, clampSpeed, getEnabledSpeeds, getWheelSpeed, interpolateSpeed } from "../shared/speed";
import { watchVideoId } from "../../util/watchVideoId";
import { isMusicVideo } from "../../util/musicVideo";
import config from "../config";
import { createPitchButton } from "../util/pitch";
import { activePlayer, metadata, shortsPlayer, videoPlayer } from "../shared/player";
import { createLogger } from "../../logger";
import { getChannelId, touchPlayer } from "../util/helper";
import { shouldCollapsePlayerControls, watchPlayerControlLayout } from "../util/playerControlCollapse";

import type { Plugin } from "../types";
import memory from "../memory";
import type { MemoryChange } from "@/memory";

const logger = createLogger("player-speedButton");

const speedButtons: HTMLSpanElement[] = [];
let speedButtonDiv: HTMLDivElement | null = null;
let activeSpeedButton: HTMLSpanElement | null = null;
let speedSliderValue: HTMLDivElement | null = null;
let lastPlaybackSpeed = 1;
let sliderTimer: ReturnType<typeof setTimeout> | undefined;
let isDraggingSpeedSlider = false;
let hasDraggedSpeedSlider = false;
let dragStartX = 0;
let dragStartSpeedButton: HTMLSpanElement | null = null;
let suppressNextSpeedClick = false;
let speedMemoryTimer: ReturnType<typeof setTimeout> | undefined;
let pendingSpeedMemory: MemoryChange[] = [];
let speedRevision = 0;
type StartingSpeed = { id: string; channel: string; revision?: number; speed?: number };
const startingSpeeds = new WeakMap<HTMLVideoElement, StartingSpeed>();

const SLIDER_DISPLAY_MS = 500;
const DRAG_THRESHOLD = 3;
const SLIDER_TRACK_SIDE_OFFSET = 24;

function formatSpeed(speed: number) {
	return String(Number(speed.toFixed(4)));
}

function nearlyEqual(a: number, b: number) {
	return Math.abs(a - b) < 0.001;
}

function playbackVideoId() {
	return activePlayer.player?.id === "shorts-player"
		? activePlayer.player.getVideoData?.()?.video_id
		: new URL(location.href).searchParams.get("v");
}

function getSpeedButtonSpeed(button: HTMLSpanElement) {
	return Number(button.getAttribute("speed"));
}

function isEnabledSpeed(speed: number, enabledSpeeds: number[]) {
	return enabledSpeeds.some((enabledSpeed) => nearlyEqual(enabledSpeed, speed));
}

function isSpeedSliderEnabled() {
	return config.get("player.ui.enableSpeedButtons") && config.get("player.ui.enableSpeedSlider") && getEnabledSpeeds().length > 1;
}

export function getCurrentPlaybackSpeed() {
	const speed = Number(activePlayer.videoStream?.playbackRate ?? activePlayer.player?.getPlaybackRate?.() ?? lastPlaybackSpeed);
	return Number.isFinite(speed) && speed > 0 ? speed : lastPlaybackSpeed;
}

function findFallbackSpeedButton(speed: number, enabledSpeeds = getEnabledSpeeds()) {
	let fallback = null as HTMLSpanElement | null;
	for (const button of speedButtons) {
		const buttonSpeed = getSpeedButtonSpeed(button);
		if (!isEnabledSpeed(buttonSpeed, enabledSpeeds)) continue;
		if (!fallback || Math.abs(buttonSpeed - speed) < Math.abs(getSpeedButtonSpeed(fallback) - speed)) {
			fallback = button;
		}
	}
	return fallback;
}

function updateSpeedButtonState(speed: number, preferredButton?: HTMLSpanElement | null) {
	const enabledSpeeds = getEnabledSpeeds();
	const exactButton = speedButtons.find((button) => {
		const buttonSpeed = getSpeedButtonSpeed(button);
		return nearlyEqual(buttonSpeed, speed) && isEnabledSpeed(buttonSpeed, enabledSpeeds);
	});
	const nextActiveButton =
		exactButton ||
		(isSpeedSliderEnabled() || document.body.hasAttribute("yttweak-collapse-speed-buttons") || preferredButton
			? preferredButton && isEnabledSpeed(getSpeedButtonSpeed(preferredButton), enabledSpeeds)
				? preferredButton
				: findFallbackSpeedButton(speed, enabledSpeeds)
			: null);

	if (activeSpeedButton && activeSpeedButton !== nextActiveButton) {
		activeSpeedButton.dataset.speedLabel = formatSpeed(getSpeedButtonSpeed(activeSpeedButton));
		activeSpeedButton.classList.remove("yttweak-speed-button-active");
	}
	activeSpeedButton = nextActiveButton ?? null;
	if (nextActiveButton) {
		const label = formatSpeed(speed);
		if (nextActiveButton.dataset.speedLabel !== label) nextActiveButton.dataset.speedLabel = label;
		nextActiveButton.classList.toggle("yttweak-speed-button-active", true);
	}
}

function getSliderProgress(speed: number) {
	const enabledSpeeds = getEnabledSpeeds();
	if (enabledSpeeds.length < 2) return 0;

	const clampedSpeed = clampSpeed(speed, enabledSpeeds);
	const lastIndex = enabledSpeeds.length - 1;
	if (nearlyEqual(clampedSpeed, enabledSpeeds[0])) return 0;
	if (nearlyEqual(clampedSpeed, enabledSpeeds[lastIndex])) return 1;

	for (let i = 0; i < lastIndex; i++) {
		const start = enabledSpeeds[i];
		const end = enabledSpeeds[i + 1];
		if (clampedSpeed >= start && clampedSpeed <= end) {
			const segmentProgress = (clampedSpeed - start) / (end - start);
			return (i + segmentProgress) / lastIndex;
		}
	}
	return clampedSpeed < enabledSpeeds[0] ? 0 : 1;
}

function updateSliderPosition(speed: number) {
	speedButtonDiv?.style.setProperty("--yttweak-speed-slider-progress", `${getSliderProgress(speed) * 100}%`);
	if (speedSliderValue) {
		speedSliderValue.innerText = `${formatSpeed(speed)}x`;
	}
}

function hideSpeedSlider() {
	if (sliderTimer) clearTimeout(sliderTimer);
	sliderTimer = undefined;
	speedButtonDiv?.classList.remove("yttweak-speed-slider-active");
	speedButtonDiv?.classList.remove("yttweak-speed-slider-hide-buttons");
}

function showSpeedSlider(keepVisible = false, hideButtons = true) {
	if (!speedButtonDiv) return;
	speedButtonDiv.classList.add("yttweak-speed-slider-active");
	speedButtonDiv.classList.toggle("yttweak-speed-slider-hide-buttons", hideButtons);
	if (sliderTimer) clearTimeout(sliderTimer);
	sliderTimer = undefined;
	if (keepVisible) return;
	sliderTimer = setTimeout(() => {
		speedButtonDiv?.classList.remove("yttweak-speed-slider-active");
		speedButtonDiv?.classList.remove("yttweak-speed-slider-hide-buttons");
		sliderTimer = undefined;
	}, SLIDER_DISPLAY_MS);
}

export function applySpeedButtonCollapseState(configChanged = false) {
	const collapsed =
		config.get("player.ui.enableSpeedButtons") && shouldCollapsePlayerControls(config.get("player.ui.collapseSpeedButtons"));
	if (collapsed !== document.body.hasAttribute("yttweak-collapse-speed-buttons")) {
		if (collapsed) document.body.setAttribute("yttweak-collapse-speed-buttons", "");
		else document.body.removeAttribute("yttweak-collapse-speed-buttons");
	} else if (!configChanged) return;
	updateSpeedButtonState(lastPlaybackSpeed);
}

function applySpeedButtonConfigState() {
	if (speedButtonDiv) {
		const pitchButton = speedButtonDiv.querySelector(".yttweak-pitch-toggle");
		if (!config.get("player.ui.showPitchButton")) pitchButton?.remove();
		else if (!pitchButton) speedButtonDiv.append(createPitchButton());
	}
	if (config.get("player.ui.enableSpeedButtons")) {
		document.body.setAttribute("yttweak-enable-speed-button", config.get("player.ui.speedButtons").join(" "));
	} else {
		document.body.removeAttribute("yttweak-enable-speed-button");
	}

	if (isSpeedSliderEnabled()) {
		document.body.setAttribute("yttweak-enable-speed-slider", "");
	} else {
		document.body.removeAttribute("yttweak-enable-speed-slider");
		hideSpeedSlider();
	}

	applySpeedButtonCollapseState(true);
	updateSliderPosition(lastPlaybackSpeed);
}

function flushPlaybackSpeed() {
	clearTimeout(speedMemoryTimer);
	speedMemoryTimer = undefined;
	const changes = pendingSpeedMemory;
	pendingSpeedMemory = [];
	if (changes.length) void memory.setMany(changes);
}

function persistPlaybackSpeed(speed: number, delay = 0) {
	clearTimeout(speedMemoryTimer);
	pendingSpeedMemory = [];
	if (config.get("player.settings.saveSpeed")) {
		pendingSpeedMemory.push({ channelId: "", key: "s", value: speed });
	}
	if (config.get("player.settings.saveSpeedByChannel")) {
		const channelId = getChannelId();
		if (channelId) {
			pendingSpeedMemory.push({ channelId, key: "s", value: speed });
		}
	}
	if (delay) speedMemoryTimer = setTimeout(flushPlaybackSpeed, delay);
	else flushPlaybackSpeed();
}

function syncPlaybackSpeed(speed: number, preferredButton?: HTMLSpanElement | null) {
	speedRevision++;
	if (shortsPlayer.pending) shortsPlayer.pending.speed = false;
	lastPlaybackSpeed = speed;
	updateSpeedButtonState(speed, preferredButton);
	updateSliderPosition(speed);
}

export function watchPlaybackSpeed(player: NonNullable<typeof videoPlayer.player>) {
	lastPlaybackSpeed = getCurrentPlaybackSpeed();
	const isTemporarySpeed = () =>
		player.classList.contains("ytp-unified-seek-active") && !player.classList.contains("ytp-unified-seek-shrinking");
	async function onPlaybackRateChange() {
		const id = watchVideoId(location.href);
		if (
			player !== activePlayer.player ||
			!id ||
			player.classList.contains("ad-showing") ||
			player.getVideoData?.()?.video_id !== id ||
			player.getPlayerResponse?.()?.videoDetails?.videoId !== id ||
			!activePlayer.videoStream ||
			activePlayer.videoStream.readyState < HTMLMediaElement.HAVE_FUTURE_DATA
		)
			return;

		const speed = player.getPlaybackRate();
		// Extension writes (including temporary shortcuts and restores) already updated the UI.
		if (!Number.isFinite(speed) || speed <= 0 || nearlyEqual(speed, lastPlaybackSpeed)) return;
		// YouTube sets the hold marker just after the rate event and starts shrinking
		// it just after release. Normal changes during the exit animation still count.
		if (isTemporarySpeed()) return;
		const revision = speedRevision;
		await Promise.resolve();
		if (revision !== speedRevision || player !== activePlayer.player || speed !== player.getPlaybackRate() || isTemporarySpeed()) return;
		syncPlaybackSpeed(speed, findFallbackSpeedButton(speed));
		persistPlaybackSpeed(speed, 250);
	}
	player.addEventListener("onPlaybackRateChange", onPlaybackRateChange);
	return () => player.removeEventListener("onPlaybackRateChange", onPlaybackRateChange);
}

async function setPlaybackSpeed(
	speed: number,
	options: { persist?: boolean; persistDelay?: number; preferredButton?: HTMLSpanElement | null } = {},
) {
	speed = Number(Math.min(Math.max(speed, 0.1), 16).toFixed(4));
	syncPlaybackSpeed(speed, options.preferredButton);
	activePlayer.player?.setPlaybackRate(speed);
	if (activePlayer.videoStream) activePlayer.videoStream.playbackRate = speed;
	logger.info("Set playback rate:", speed);

	if (options.persist) {
		persistPlaybackSpeed(speed, options.persistDelay ?? 0);
	}
	return speed;
}

export function applyPlaybackSpeed(speed: number, options: { persist?: boolean; persistDelay?: number } = {}) {
	return setPlaybackSpeed(speed, {
		...options,
		preferredButton: findFallbackSpeedButton(speed),
	});
}

export async function stepPlaybackSpeed(direction: 1 | -1, step: number | "buttons") {
	const currentSpeed = getCurrentPlaybackSpeed();
	let nextSpeed = currentSpeed;

	if (step === "buttons") {
		const enabledSpeeds = getEnabledSpeeds();
		nextSpeed = enabledSpeeds.length >= 2 ? adjacentSpeed(currentSpeed, direction, enabledSpeeds) : currentSpeed + direction * 0.25;
	} else {
		const safeStep = Number.isFinite(step) && step > 0 ? step : 0.25;
		nextSpeed = currentSpeed + direction * safeStep;
	}

	return applyPlaybackSpeed(nextSpeed, { persist: true, persistDelay: 250 });
}

function getSpeedFromSliderClientX(clientX: number) {
	const enabledSpeeds = getEnabledSpeeds();
	if (!speedButtonDiv || enabledSpeeds.length < 2) return getCurrentPlaybackSpeed();

	const rect = speedButtonDiv.querySelector(".yttweak-speed-button-track")!.getBoundingClientRect();
	return interpolateSpeed(clientX, rect.left + SLIDER_TRACK_SIDE_OFFSET, rect.width - SLIDER_TRACK_SIDE_OFFSET * 2, enabledSpeeds);
}

function getEventSpeedButton(target: EventTarget | null) {
	return target instanceof Element ? (target.closest(".yttweak-speed-button") as HTMLSpanElement | null) : null;
}

export function handleSpeedWheel(e: WheelEvent) {
	if (!isSpeedSliderEnabled()) return;

	e.preventDefault();
	e.stopPropagation();
	touchPlayer();

	const nextSpeed = getWheelSpeed(getCurrentPlaybackSpeed(), e.deltaY);
	showSpeedSlider();
	void setPlaybackSpeed(nextSpeed, { preferredButton: findFallbackSpeedButton(nextSpeed) });
	persistPlaybackSpeed(nextSpeed, 250);
}

function handleSpeedPointerDown(e: PointerEvent) {
	if (!isSpeedSliderEnabled() || e.button !== 0) return;
	flushPlaybackSpeed();

	touchPlayer();
	isDraggingSpeedSlider = true;
	hasDraggedSpeedSlider = false;
	dragStartX = e.clientX;
	dragStartSpeedButton = getEventSpeedButton(e.target);
	updateSliderPosition(getCurrentPlaybackSpeed());
}

function handleDocumentPointerMove(e: PointerEvent) {
	if (!isDraggingSpeedSlider || !isSpeedSliderEnabled()) return;
	if (!hasDraggedSpeedSlider && Math.abs(e.clientX - dragStartX) < DRAG_THRESHOLD) return;

	const currentSpeed = getCurrentPlaybackSpeed();
	const speed = getSpeedFromSliderClientX(e.clientX);
	if (!hasDraggedSpeedSlider && nearlyEqual(speed, currentSpeed)) return;

	if (!hasDraggedSpeedSlider) {
		try {
			speedButtonDiv?.setPointerCapture(e.pointerId);
		} catch {}
	}
	hasDraggedSpeedSlider = true;
	e.preventDefault();
	e.stopPropagation();
	touchPlayer();
	showSpeedSlider(true);
	void setPlaybackSpeed(speed, { preferredButton: findFallbackSpeedButton(speed) });
}

function handleDocumentPointerUp(e: PointerEvent) {
	if (!isDraggingSpeedSlider) return;

	touchPlayer();
	const clickedSpeedButton = !hasDraggedSpeedSlider && e.type !== "pointercancel" ? dragStartSpeedButton : null;
	if (hasDraggedSpeedSlider) persistPlaybackSpeed(lastPlaybackSpeed);
	suppressNextSpeedClick = hasDraggedSpeedSlider || !!clickedSpeedButton;
	isDraggingSpeedSlider = false;
	hasDraggedSpeedSlider = false;
	dragStartSpeedButton = null;
	hideSpeedSlider();
	if (clickedSpeedButton) {
		e.preventDefault();
		e.stopPropagation();
		void setPlaybackSpeed(getSpeedButtonSpeed(clickedSpeedButton), { persist: true, preferredButton: clickedSpeedButton });
	}
	if (suppressNextSpeedClick) {
		setTimeout(() => {
			suppressNextSpeedClick = false;
		}, 0);
	}
}

async function restoreEarlySpeed() {
	const { player, videoStream: video } = videoPlayer;
	if (!player || !video || shortsPlayer.player || location.hostname !== "www.youtube.com" || location.pathname !== "/watch") return;
	const id = watchVideoId(location.href);
	if (!id || startingSpeeds.get(video)?.id === id || video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
	try {
		if (player.classList.contains("ad-showing") || player.getVideoData?.()?.video_id !== id || !player.setPlaybackRate) return;
		const response = player.getPlayerResponse?.();
		const channel = getChannelId();
		if (response?.videoDetails?.videoId !== id || !channel) return;
		if (config.get("player.settings.keepMusicVideosAtNormalSpeed") && isMusicVideo(id, response, metadata.video) === undefined) return;

		const start: StartingSpeed = { id, channel };
		startingSpeeds.set(video, start);
		start.speed = await setMemorySpeed(true);
		start.revision = speedRevision;
	} catch (error) {
		if (startingSpeeds.get(video)?.id === id) startingSpeeds.delete(video);
		logger.warn("Early speed restore failed:", error);
	}
}

export async function setMemorySpeed(early = false) {
	const revision = ++speedRevision;
	const { player, videoStream } = activePlayer;
	const pending = shortsPlayer.pending;
	const videoId = playbackVideoId();
	if (
		config.get("player.settings.keepMusicVideosAtNormalSpeed") &&
		isMusicVideo(videoId, activePlayer.player?.getPlayerResponse?.(), metadata.video)
	) {
		return setPlaybackSpeed(1);
	}

	if (!videoId) return;

	const initialRate = videoStream?.playbackRate;
	let speed;
	const channelId = getChannelId();

	if (!channelId && activePlayer.player?.id !== "shorts-player") return;
	if (channelId && config.get("player.settings.saveSpeedByChannel")) {
		const memorySpeed = await memory.get(channelId, "s");
		if (memorySpeed) {
			speed = memorySpeed;
			logger.info(`Set playback rate(memory ${channelId}):`, speed);
		}
	}

	if (!speed && revision === speedRevision && config.get("player.settings.saveSpeed")) {
		const memorySpeed = await memory.get("", "s");
		if (memorySpeed) {
			speed = memorySpeed;
			logger.info(`Set playback rate(memory default):`, speed);
		}
	}
	if (!speed) return;
	if (
		revision !== speedRevision ||
		activePlayer.player !== player ||
		activePlayer.videoStream !== videoStream ||
		pending !== shortsPlayer.pending ||
		playbackVideoId() !== videoId ||
		(pending && (watchVideoId(location.href) !== videoId || (channelId && getChannelId() !== channelId)))
	)
		return;
	if (
		early &&
		(!player ||
			!videoStream?.isConnected ||
			videoStream.playbackRate !== initialRate ||
			player.classList.contains("ad-showing") ||
			player.getVideoData?.()?.video_id !== videoId ||
			player.getPlayerResponse?.()?.videoDetails?.videoId !== videoId ||
			getChannelId() !== channelId)
	)
		return;
	return setPlaybackSpeed(Number(speed));
}

export function mountSpeedButtonStrip() {
	if (!videoPlayer.controls || !speedButtonDiv) {
		return;
	}

	const parent = videoPlayer.buttonBar ?? videoPlayer.controls;
	if (speedButtonDiv.parentElement !== parent) {
		parent.insertBefore(
			speedButtonDiv,
			parent.querySelector(videoPlayer.buttonBar ? ".yttweak-in-page-fullscreen-button" : ".ytp-right-controls"),
		);
	}
}

export default {
	"player.ui.enableSpeedButtons": {
		setup() {
			window.addEventListener("pagehide", flushPlaybackSpeed);
			document.addEventListener("yt-navigate-start", () => {
				speedRevision++;
				if (videoPlayer.videoStream) startingSpeeds.delete(videoPlayer.videoStream);
				flushPlaybackSpeed();
				isDraggingSpeedSlider = false;
				hasDraggedSpeedSlider = false;
				dragStartSpeedButton = null;
			});
		},
		enable() {
			applySpeedButtonConfigState();
		},
		disable() {
			document.body.removeAttribute("yttweak-enable-speed-button");
			document.body.removeAttribute("yttweak-enable-speed-slider");
			document.body.removeAttribute("yttweak-collapse-speed-buttons");
			hideSpeedSlider();
		},
		initPlayer(signal) {
			if (videoPlayer.player) signal.addEventListener("abort", watchPlaybackSpeed(videoPlayer.player), { once: true });
			void restoreEarlySpeed();
			videoPlayer.videoStream?.addEventListener("loadedmetadata", () => void restoreEarlySpeed(), { signal });
			if (!speedButtonDiv) {
				speedButtonDiv = document.createElement("div");
				speedButtonDiv.className = "yttweak-speed-buttons";
				const speedSlider = document.createElement("div");
				const speedSliderTrack = document.createElement("div");
				const speedSliderFill = document.createElement("div");
				const speedSliderThumb = document.createElement("div");
				const speedButtonTrack = document.createElement("div");
				speedSliderValue = document.createElement("div");
				speedSlider.className = "yttweak-speed-slider";
				speedSliderTrack.className = "yttweak-speed-slider-track";
				speedSliderFill.className = "yttweak-speed-slider-fill";
				speedSliderThumb.className = "yttweak-speed-slider-thumb";
				speedButtonTrack.className = "yttweak-speed-button-track";
				speedSliderValue.className = "yttweak-speed-slider-value";
				speedSliderTrack.append(speedSliderFill, speedSliderThumb);
				speedSlider.append(speedSliderValue);
				speedSlider.append(speedSliderTrack);
				speedButtonDiv.appendChild(speedSlider);
				speedButtonDiv.append(speedButtonTrack);
				speedButtonDiv.addEventListener("wheel", handleSpeedWheel, { passive: false });
				speedButtonDiv.addEventListener("pointerdown", handleSpeedPointerDown);
				document.addEventListener("pointermove", handleDocumentPointerMove, true);
				document.addEventListener("pointerup", handleDocumentPointerUp, true);
				document.addEventListener("pointercancel", handleDocumentPointerUp, true);

				for (let speed of [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 5, 10]) {
					const speedButton = document.createElement("span");
					speedButton.className = `yttweak-speed-button`;
					speedButton.setAttribute("speed", `${speed}`);
					speedButton.dataset.speedLabel = formatSpeed(speed);
					speedButton.onclick = async () => {
						if (suppressNextSpeedClick) {
							suppressNextSpeedClick = false;
							return;
						}
						touchPlayer();
						await setPlaybackSpeed(speed, { persist: true, preferredButton: speedButton });
					};
					speedButtons.push(speedButton);
					speedButtonTrack.appendChild(speedButton);
				}
			}

			mountSpeedButtonStrip();
			watchPlayerControlLayout(signal, applySpeedButtonCollapseState);
			applySpeedButtonConfigState();
		},
		videoSrcChange() {
			lastPlaybackSpeed = getCurrentPlaybackSpeed();
			applySpeedButtonConfigState();
			const video = videoPlayer.videoStream;
			const start = video && startingSpeeds.get(video);
			if (video && start) {
				startingSpeeds.delete(video);
				if (start.id === watchVideoId(location.href) && start.channel === getChannelId()) {
					// A source load can reset the rate after the early restore. Never undo a manual choice.
					if (
						start.revision === speedRevision &&
						start.speed &&
						start.speed !== 1 &&
						video.playbackRate === 1 &&
						!videoPlayer.player?.classList.contains("ad-showing")
					)
						return setPlaybackSpeed(start.speed);
					return;
				}
			}
			return setMemorySpeed();
		},
		configUpdate(oldConfig, newConfig) {
			if (
				oldConfig["player.settings.saveSpeed"] !== newConfig["player.settings.saveSpeed"] ||
				oldConfig["player.settings.saveSpeedByChannel"] !== newConfig["player.settings.saveSpeedByChannel"] ||
				oldConfig["player.settings.keepMusicVideosAtNormalSpeed"] !== newConfig["player.settings.keepMusicVideosAtNormalSpeed"]
			) {
				speedRevision++;
				if (videoPlayer.videoStream) startingSpeeds.delete(videoPlayer.videoStream);
			}
			const oldSpeedButtons = oldConfig["player.ui.speedButtons"] ?? config.get("player.ui.speedButtons");
			const newSpeedButtons = newConfig["player.ui.speedButtons"] ?? config.get("player.ui.speedButtons");
			const hasUpdate =
				oldSpeedButtons.join(",") !== newSpeedButtons.join(",") ||
				oldConfig["player.ui.collapseSpeedButtons"] !== newConfig["player.ui.collapseSpeedButtons"] ||
				oldConfig["player.ui.showPitchButton"] !== newConfig["player.ui.showPitchButton"] ||
				oldConfig["player.ui.enableSpeedSlider"] !== newConfig["player.ui.enableSpeedSlider"] ||
				oldConfig["player.ui.speedSliderWheelMode"] !== newConfig["player.ui.speedSliderWheelMode"] ||
				oldConfig["player.ui.speedSliderStep"] !== newConfig["player.ui.speedSliderStep"] ||
				oldConfig["player.ui.functionButtons.collapseButtons"] !== newConfig["player.ui.functionButtons.collapseButtons"] ||
				widgets.some(({ button }) => oldConfig[button] !== newConfig[button]) ||
				oldConfig["player.ui.functionButtons.enableRotateButton"] !== newConfig["player.ui.functionButtons.enableRotateButton"] ||
				oldConfig["player.ui.functionButtons.enableMirrorButton"] !== newConfig["player.ui.functionButtons.enableMirrorButton"] ||
				oldConfig["player.ui.functionButtons.enableScreenshotButton"] !==
					newConfig["player.ui.functionButtons.enableScreenshotButton"] ||
				oldConfig["player.ui.enableVolumeBooster"] !== newConfig["player.ui.enableVolumeBooster"] ||
				oldConfig["other.playerNetworkSpeed.mode"] !== newConfig["other.playerNetworkSpeed.mode"] ||
				oldConfig["other.playerNetworkSpeed.trackPageTraffic"] !== newConfig["other.playerNetworkSpeed.trackPageTraffic"];

			if (hasUpdate) {
				applySpeedButtonConfigState();
			}
			return false;
		},
	},
} as Record<string, Plugin>;
