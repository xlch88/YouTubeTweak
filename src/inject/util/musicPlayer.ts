import config from "../config";
import { createPitchButton, syncPitch } from "./pitch";
import type { videoPlayer } from "../shared/player";
import { ensureAudioChain } from "../shared/audio";
import { getEnabledSpeeds, getWheelSpeed, interpolateSpeed } from "../shared/speed";
import { stepVolumeMultiplier, volumeMultipliers } from "../../util/volumeBooster";

let binding:
	{ bar: Element; player: Element; video: HTMLVideoElement; controls: HTMLElement; settings: string; dispose: () => void } | undefined;

export function syncMusicPlayer() {
	const player = document.querySelector<NonNullable<typeof videoPlayer.player>>("#movie_player");
	const video = player?.querySelector("video");
	const bar =
		document.querySelector<HTMLElement>("ytmusic-player-bar[slot=player-bar]") ??
		document.querySelector<HTMLElement>("ytmusic-player-bar");
	syncPitch(player, video ?? null);
	if (!bar || !player || !video || typeof player.getVolume !== "function") return;
	const right = bar.querySelector<HTMLElement>(".right-controls");
	// The expanded mobile player hides both player bars and renders its own controls.
	const host =
		getComputedStyle(bar).visibility === "hidden"
			? document.querySelector<HTMLElement>("ytmusic-player-page ytmusic-player-controls .content-info-wrapper")
			: right && getComputedStyle(right).display !== "none"
				? right
				: bar.querySelector<HTMLElement>(".middle-controls");
	if (!host) return;
	const speed = config.get("music.speed"),
		gain = config.get("music.gain");
	const saveSpeed = config.get("music.saveSpeed"),
		saveGain = config.get("music.saveGain"),
		saveVolume = config.get("music.saveVolume");
	const wheel = config.get("music.wheel");
	const allowReduction = config.get("player.settings.allowVolumeReduction");
	const settings = [
		speed,
		gain,
		config.get("music.showPitchButton"),
		saveSpeed,
		saveGain,
		saveVolume,
		wheel,
		config.get("player.ui.speedButtons"),
		allowReduction,
	].join(":");
	if (binding?.video === video && binding.player === player && binding.bar === bar && binding.settings === settings) {
		if (binding.controls.parentElement !== host) {
			host.insertBefore(binding.controls, host === right ? host.firstChild : host.querySelector(".middle-controls-buttons"));
		}
		return;
	}
	binding?.dispose();

	const listeners = new AbortController();
	const { signal } = listeners;
	const controls = document.createElement("div");
	controls.className = "yttweak-music-controls";
	controls.dir = "ltr";
	host.insertBefore(controls, host === right ? host.firstChild : host.querySelector(".middle-controls-buttons"));

	// Keep preferences on the Music origin, independent of watch-page speed and gain.
	function remember(key: string, value: number, enabled: boolean) {
		try {
			if (enabled) localStorage.setItem("YTTweak-Music-" + key, String(value));
			else localStorage.removeItem("YTTweak-Music-" + key);
		} catch {
			/* Storage can be disabled. Playback controls still work. */
		}
	}
	function restore(key: string, enabled: boolean) {
		if (!enabled) {
			remember(key, 1, false);
			return NaN;
		}
		try {
			return Number(localStorage.getItem("YTTweak-Music-" + key) ?? NaN);
		} catch {
			return NaN;
		}
	}

	const savedSpeed = restore("speed", saveSpeed);
	const savedGain = restore("gain", saveGain);
	const savedVolume = restore("volume", saveVolume);
	const rates = getEnabledSpeeds();
	let rate = savedSpeed >= 0.25 && savedSpeed <= 10 ? savedSpeed : video.playbackRate;
	let multiplier = volumeMultipliers.includes(savedGain) && (savedGain > 1 || allowReduction) ? savedGain : 1;
	let preset = multiplier === 1 ? 2 : multiplier;
	let node: GainNode | undefined;
	const current = document.createElement("button");
	const track = document.createElement("div");
	const booster = document.createElement("button");
	if (speed && rates.length) {
		const group = document.createElement("div");
		group.className = "speed";
		current.title = config.musicSpeed || "Playback speed";
		current.setAttribute("aria-expanded", "false");
		track.className = "rates";
		track.setAttribute("role", "group");
		track.setAttribute("aria-label", current.title);
		group.append(current, track);
		controls.append(group);

		function expand(open: boolean) {
			if (open === (current.getAttribute("aria-expanded") === "true")) return;
			if (open) track.style.maxWidth = Math.max(48, current.getBoundingClientRect().left - 8) + "px";
			current.setAttribute("aria-expanded", String(open));
		}
		group.onpointerenter = (event) => {
			if (event.pointerType === "mouse") expand(true);
		};
		group.onpointerleave = (event) => {
			if (event.pointerType === "mouse" && !track.hasPointerCapture(pointerId)) {
				pointerId = -1;
				expand(false);
			}
		};
		current.onclick = () => expand(true);
		window.addEventListener("resize", () => expand(false), { signal });
		group.addEventListener("focusout", (event) => {
			if (!group.contains(event.relatedTarget as Node | null)) expand(false);
		});
		group.onkeydown = (event) => {
			if (event.key === "Escape") {
				current.focus();
				expand(false);
			}
		};
		let pointerId = -1;
		let startX = 0;
		let dragged = false;
		for (const value of rates) {
			const button = document.createElement("button");
			button.textContent = value + "×";
			button.onclick = (event) => {
				if (!dragged || !event.detail) applyRate(value);
				if (event instanceof PointerEvent && event.pointerType === "touch") expand(false);
			};
			track.append(button);
		}
		group.onpointerdown = (event) => {
			dragged = false;
			if (event.pointerType === "touch" || event.button !== 0 || rates.length < 2 || !config.get("player.ui.enableSpeedSlider"))
				return;
			startX = event.clientX;
			pointerId = event.pointerId;
		};
		group.onpointermove = (event) => {
			if (pointerId !== event.pointerId || (!dragged && Math.abs(event.clientX - startX) < 3)) return;
			if (!dragged && event.clientX >= track.getBoundingClientRect().right) return;
			dragged = true;
			track.setPointerCapture(pointerId);
			const first = track.firstElementChild!.getBoundingClientRect();
			applyRate(interpolateSpeed(event.clientX, first.left + first.width / 2, first.width * (rates.length - 1), rates));
		};
		group.onpointerup = group.onpointercancel = (event) => {
			pointerId = -1;
			if (event.pointerType === "mouse" && !group.matches(":hover")) expand(false);
		};
	}
	if (speed && config.get("music.showPitchButton")) controls.append(createPitchButton());
	if (gain) {
		booster.className = "gain";
		booster.title = config.musicGain || "Volume boost";
		booster.onclick = () => {
			multiplier = multiplier === 1 ? preset : 1;
			void applyGain();
		};
		controls.append(booster);
	}

	function updateSpeed(value: number) {
		current.dataset.value = Number(value.toFixed(4)) + "×";
		current.classList.toggle("active", value !== 1);
		current.setAttribute("aria-label", current.title + " " + current.dataset.value);
		rates.forEach((n, i) => track.children[i]?.setAttribute("aria-pressed", String(Math.abs(value - n) < 0.001)));
	}

	const applyRate = (value?: number) => {
		if (!speed) return;
		if (value !== undefined) {
			rate = value;
			remember("speed", rate, saveSpeed);
		}
		if (video.playbackRate !== rate) {
			if (player.getAvailablePlaybackRates?.()?.includes(rate)) player.setPlaybackRate(rate);
			if (video.playbackRate !== rate) video.playbackRate = rate;
		}
		updateSpeed(rate);
	};
	const applyGain = async () => {
		if (!gain) return;
		if (multiplier !== 1 && !node) {
			const chain = await ensureAudioChain(video);
			if (signal.aborted) return;
			if (!chain) multiplier = 1;
			node = chain?.gain;
		}
		node?.gain.setTargetAtTime(multiplier, node.context.currentTime, 0.015);
		if (multiplier !== 1) preset = multiplier;
		booster.dataset.value = preset + "×";
		booster.setAttribute("aria-label", booster.title + " " + booster.dataset.value);
		booster.setAttribute("aria-pressed", String(multiplier !== 1));
		remember("gain", multiplier, saveGain);
	};

	const onWheel = (event: WheelEvent) => {
		if (event.ctrlKey || event.metaKey || !event.deltaY || !(event.target instanceof Element)) return;
		const direction = event.deltaY < 0 ? 1 : -1;
		if (booster.contains(event.target)) {
			multiplier = stepVolumeMultiplier(multiplier, direction, allowReduction);
			void applyGain();
		} else if (
			event.target.closest(".yttweak-music-controls .speed") &&
			rates.length > 1 &&
			config.get("player.ui.enableSpeedSlider")
		) {
			applyRate(getWheelSpeed(video.playbackRate, event.deltaY));
		} else return;
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	controls.addEventListener("wheel", onWheel, { signal, capture: true, passive: false });
	if (wheel) {
		bar.addEventListener(
			"wheel",
			(event) => {
				if (event.ctrlKey || event.metaKey || !event.deltaY || !(event.target instanceof Element)) return;
				if (!event.target.closest("#volume-slider,.volume")) return;
				player.setVolume(Math.min(100, Math.max(0, Math.round(player.getVolume()) + (event.deltaY < 0 ? 5 : -5))));
				event.preventDefault();
				event.stopImmediatePropagation();
			},
			{ signal, capture: true, passive: false },
		);
	}
	// Music shows a focus ring on modifier keys even after a mouse click.
	controls.addEventListener(
		"mousedown",
		(event) => {
			if (event.button === 0) event.preventDefault();
		},
		{ signal },
	);
	controls.addEventListener("click", (event) => event.stopPropagation(), { signal });

	const onTrack = () => {
		if (!saveSpeed) rate = 1;
		video.addEventListener("canplay", () => applyRate(), { once: true, signal });
		if (!saveGain) multiplier = 1;
		void applyGain();
	};
	video.addEventListener("loadedmetadata", onTrack, { signal });
	if (video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) video.addEventListener("canplay", () => applyRate(), { once: true, signal });
	video.addEventListener(
		"ratechange",
		() => {
			if (!speed) return;
			// Music can reset to 1× at any point. Manual changes update rate before this event.
			if (video.playbackRate === 1 && rate !== 1) return applyRate();
			updateSpeed(video.playbackRate);
		},
		{ signal },
	);
	if (saveVolume) {
		if (savedVolume >= 0 && savedVolume <= 100 && player.getVolume() !== savedVolume) player.setVolume(savedVolume);
		video.addEventListener(
			"volumechange",
			() => {
				const volume = player.getVolume();
				if (Number.isFinite(volume) && !video.muted) remember("volume", volume, true);
			},
			{ signal },
		);
	}
	applyRate();
	void applyGain();
	binding = {
		bar,
		player,
		video,
		controls,
		settings,
		dispose() {
			listeners.abort();
			controls.remove();
			node?.gain.setTargetAtTime(1, node.context.currentTime, 0.015);
			if (speed && !config.get("music.speed")) {
				video.playbackRate = 1;
			}
		},
	};
}
