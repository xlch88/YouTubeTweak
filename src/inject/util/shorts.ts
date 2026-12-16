import { i18n } from "../i18n";
import { createPitchButton } from "./pitch";
import { watchVideoId } from "@/util/watchVideoId";
import { scheduleSubtitleRestore } from "../plugins/player-subtitle";
import { selectPreferredSubtitle } from "../plugins/player-subtitle-language";
import { mountNetworkSpeed } from "../plugins/player-network-speed";
import config from "../config";
import { currentShortResponse, shortsPlayer } from "../shared/player";
import {
	isMirror,
	rotation,
	captureVideoScreenshot,
	resetVideoRotationAndMirror,
	rotateVideo,
	toggleMirrorVideo,
} from "../plugins/player-function-buttons";
import { getEnabledSpeeds } from "../shared/speed";
import { applyPlaybackSpeed, handleSpeedWheel, setMemorySpeed } from "../plugins/player-speedButton";
import { getBoosterLabel, adjustVolumeBooster, syncBoosterState, toggleVolumeBooster } from "../plugins/player-volumeBooster";
import { setQuality } from "../plugins/player-lockQuality";

let toolbar: HTMLDivElement | undefined;
let originalVolume: number | undefined;

function animateIcon(button: HTMLButtonElement, frames: PropertyIndexedKeyframes) {
	if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
		button.animate(frames, { pseudoElement: "::before", duration: 220, easing: "ease-out" });
}

function syncActionButtons(bar: HTMLElement) {
	const rotate = bar.querySelector<HTMLButtonElement>(".rotate")!;
	const angle = rotation + "°";
	if (rotate.dataset.value !== angle) {
		if (rotate.dataset.value) animateIcon(rotate, { transform: ["rotate(-90deg)", "rotate(0deg)"] });
		rotate.dataset.value = angle;
		rotate.title = i18n.rotate + " · " + angle;
	}
	const mirror = bar.querySelector<HTMLButtonElement>(".mirror")!;
	if (mirror.getAttribute("aria-pressed") !== String(isMirror)) mirror.setAttribute("aria-pressed", String(isMirror));
	const boost = bar.querySelector<HTMLButtonElement>(".volume-booster")!;
	const enabled = String(config.get("player.settings.volumeBooster"));
	const value = getBoosterLabel() + "×";
	if (boost.getAttribute("aria-pressed") !== enabled || boost.dataset.value !== value) {
		if (boost.dataset.value) animateIcon(boost, { transform: ["scale(1)", "scale(1.22)", "scale(1)"] });
		boost.setAttribute("aria-pressed", enabled);
		boost.dataset.value = value;
		boost.title = i18n.music_gain + " · " + value;
		boost.setAttribute("aria-label", boost.title);
	}
}

function createToolbar() {
	const bar = document.createElement("div");
	bar.className = "yttweak-shorts";
	const speed = document.createElement("div");
	speed.className = "speeds";
	const rates = document.createElement("div");
	rates.className = "rates";
	speed.append(rates);
	speed.addEventListener(
		"wheel",
		(event) => {
			if (rates.scrollWidth > rates.clientWidth) {
				event.preventDefault();
				event.stopPropagation();
				rates.scrollLeft += event.deltaX || event.deltaY;
			} else handleSpeedWheel(event);
		},
		{ passive: false },
	);
	const actions = document.createElement("div");
	actions.className = "actions";
	bar.append(speed, actions);

	for (const [name, title, action] of [
		["rotate", i18n.rotate, () => rotateVideo()],
		["mirror", i18n.mirror, toggleMirrorVideo],
		["screenshot", i18n.capture_frame, captureVideoScreenshot],
		["volume-booster", i18n.toggle_booster, toggleVolumeBooster],
	] as const) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = name;
		button.title = title;
		button.setAttribute("aria-label", title);
		button.onclick = () => {
			void action();
			syncActionButtons(bar);
			if (name === "screenshot") animateIcon(button, { opacity: [1, 0.2, 1] });
		};
		if (name === "volume-booster") {
			button.addEventListener(
				"wheel",
				(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (event.deltaY) adjustVolumeBooster(event.deltaY < 0 ? 1 : -1);
					syncActionButtons(bar);
				},
				{ passive: false },
			);
		}
		actions.append(button);
	}
	document.body.append(bar);
	return bar;
}

// The same player and video can survive several Shorts. The URL may update after loadedmetadata.
export function syncShorts(enabled: boolean) {
	const player = enabled ? document.querySelector<NonNullable<typeof shortsPlayer.player>>("ytd-shorts #shorts-player") : null;
	const video = player?.querySelector("video");
	const rect = player?.getBoundingClientRect();
	if (
		originalVolume !== undefined &&
		(video !== shortsPlayer.videoStream || !rect?.width || !rect.height || !config.get("player.settings.maxVolume"))
	) {
		if (shortsPlayer.videoStream?.volume === 1) shortsPlayer.videoStream.volume = originalVolume;
		originalVolume = undefined;
	}
	if (!player || !video || !rect?.width || !rect.height) {
		if (shortsPlayer.player) {
			toolbar?.remove();
			toolbar = undefined;
			shortsPlayer.pending = null;
			shortsPlayer.player = shortsPlayer.videoStream = null;
			mountNetworkSpeed();
			resetVideoRotationAndMirror();
			void syncBoosterState();
		}
		return;
	}

	const id = player.getVideoData?.()?.video_id;
	if (shortsPlayer.player !== player || shortsPlayer.videoStream !== video || shortsPlayer.pending?.id !== id) {
		shortsPlayer.player = player;
		shortsPlayer.videoStream = video;
		mountNetworkSpeed();
		shortsPlayer.pending = id ? { id, attempts: 0, speed: true, subtitles: true, quality: true } : null;
		resetVideoRotationAndMirror();
	}
	if (config.get("player.settings.maxVolume") && player.getVolume?.() === 100) {
		if (video.volume !== 1) {
			originalVolume = video.volume;
			video.volume = 1;
		}
	} else originalVolume = undefined;

	const pending = shortsPlayer.pending;
	if (
		pending &&
		id === watchVideoId(location.href) &&
		video.readyState >= HTMLMediaElement.HAVE_METADATA &&
		!player.classList.contains("ad-showing") &&
		(pending.speed || pending.subtitles || pending.quality)
	) {
		if (pending.attempts === 0) {
			selectPreferredSubtitle(true);
			void syncBoosterState();
		}
		// Only wait for the data each action actually needs. Fall back to global preferences after 6 seconds.
		const response = currentShortResponse();
		const renderer = response?.microformat?.playerMicroformatRenderer;
		const expired = ++pending.attempts >= 20;
		if (pending.quality && (response || expired)) pending.quality = !setQuality() && !expired;
		if (pending.subtitles && (expired || renderer?.ownerProfileUrl || !config.get("player.settings.saveSubtitleStatusByChannel"))) {
			pending.subtitles = false;
			scheduleSubtitleRestore();
		}
		if (
			pending.speed &&
			(expired ||
				((renderer?.ownerProfileUrl || !config.get("player.settings.saveSpeedByChannel")) &&
					(renderer?.category || !config.get("player.settings.keepMusicVideosAtNormalSpeed"))))
		) {
			pending.speed = false;
			void setMemorySpeed();
		}
	}

	player.classList.toggle(
		"yttweak-time-right",
		config.get("player.ui.progress.enableTag") && config.get("player.ui.progress.tagPosition") === "bottom-right",
	);
	if (config.get("player.settings.shortsCaptionsBottom")) {
		const info = player
			.closest("ytd-reel-video-renderer-cow, ytd-reel-video-renderer")
			?.querySelector(".ytReelPlayerOverlayViewModelMetadataContainer, #player-overlay #metadata")
			?.getBoundingClientRect();
		const bottom = info && info.right > rect.left + 1 && info.left < rect.right ? rect.bottom - info.top + 12 : 0;
		const offset = Math.max(60, Math.min(bottom, rect.height / 2)) + "px";
		if (player.style.getPropertyValue("--yttweak-shorts-caption-bottom") !== offset)
			player.style.setProperty("--yttweak-shorts-caption-bottom", offset);
	}

	toolbar ??= createToolbar();
	const mode = config.get("player.ui.functionButtons.collapseButtons");
	toolbar.classList.toggle("collapsed", mode === "always" || (mode === "auto" && (rect.left < 56 || rect.height < 360)));
	const left = rect.left >= 56 ? rect.left - 52 : rect.left + 10;
	toolbar.style.left = left + "px";
	toolbar.style.top = rect.top + rect.height / 2 + "px";
	toolbar.style.maxHeight = Math.max(40, rect.height - 24) + "px";
	const speed = toolbar.querySelector<HTMLElement>(".speeds")!;
	const speeds = getEnabledSpeeds();
	const hidden = !config.get("player.ui.enableSpeedButtons") || !speeds.length;
	if (speed.hidden !== hidden) speed.hidden = hidden;
	// Keep the strip anchored to a selected speed, even when 1× is removed.
	const anchor = speeds.reduce((best, rate, i) => (Math.abs(rate - 1) < Math.abs(speeds[best] - 1) ? i : best), 0);
	const showPitch = config.get("player.ui.showPitchButton");
	const stripWidth = (speeds.length + Number(showPitch)) * 40;
	const offset = Math.max(0, Math.min(left - 4, Math.max(anchor * 40, left + stripWidth - innerWidth + 4)));
	speed.style.setProperty("--speed-offset", offset + "px");
	const layout = [showPitch, ...speeds].join();
	const changed = speed.dataset.speeds !== layout;
	if (changed) {
		speed.dataset.speeds = layout;
		const buttons = speeds.map((value) => {
			const button = document.createElement("button");
			button.type = "button";
			button.textContent = value + "×";
			button.value = String(value);
			button.onclick = () => void applyPlaybackSpeed(value, { persist: true });
			return button;
		});
		if (showPitch) buttons.push(createPitchButton());
		speed.querySelector(".rates")!.replaceChildren(...buttons);
	}
	const rate = String(video.playbackRate);
	if (changed || speed.dataset.rate !== rate) {
		speed.dataset.rate = rate;
		for (const button of speed.querySelectorAll<HTMLButtonElement>("button[value]")) {
			button.setAttribute("aria-pressed", String(button.value === rate));
		}
	}
	syncActionButtons(toolbar);
}
