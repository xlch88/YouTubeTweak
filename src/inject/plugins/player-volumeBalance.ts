import { createLogger } from "../../logger";
import { watchVideoId } from "../../util/watchVideoId";
import fetchHooker from "../fetchHooker";
import { i18n } from "../i18n";
import { getAudioChain } from "../shared/audio";
import { videoPlayer } from "../shared/player";
import type { Plugin } from "../types";
import wirelessRedstone from "../wirelessRedstone";
import { balanceDb, balanceGain, balanceLabel, measureTrack, playerLoudness, selectedAudioFormat } from "./player-volumeBalance/loudness";
import { audioClusters, audioRequest } from "./player-volumeBalance/sabr";

const logger = createLogger("volume-balance");
let enabled = false;
let playerSignal: AbortSignal | undefined;
let binding: AbortController | undefined;
let pending: { source: Request; audio: NonNullable<ReturnType<typeof audioRequest>> } | undefined;
type Track = {
	id: string;
	key?: string;
	controller: AbortController;
	phase: "waiting" | "reading" | "measuring" | "metadata" | "done";
	lufs?: number;
	label?: HTMLSpanElement;
	labelSize?: ResizeObserver;
	correct?: (value: number) => void;
};
let active: Track | undefined;

// Observe only player requests in the page MAIN world. Read a copy before fetch consumes the body.
function capture(url: string, input: RequestInfo | URL, init?: RequestInit) {
	if (!url.includes("/videoplayback") || !url.includes("sabr=") || location.pathname !== "/watch") return;
	const endpoint = new URL(url, location.href);
	if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".googlevideo.com") || endpoint.pathname !== "/videoplayback") return;
	if (init?.body instanceof ReadableStream) return;
	const source = new Request(input instanceof Request ? input.clone() : input, init);
	if (source.method !== "POST") return;
	void source
		.arrayBuffer()
		.then((body) => {
			if (!enabled || body.byteLength > 65536) return;
			const audio = audioRequest(new Uint8Array(body));
			if (!audio) return;
			pending = { source, audio };
			sync();
		})
		.catch(() => {
			/* A malformed or cancelled request must not affect the player. */
		});
}

function reset() {
	active?.labelSize?.disconnect();
	active?.label?.remove();
	active?.controller.abort();
	active = undefined;
}

function renderBalance(track: Track) {
	if (track !== active) return;
	const button = videoPlayer.player?.querySelector(".ytp-volume-area :is(button.ytp-volume-icon, button.ytp-mute-button)");
	if (!button) return;
	const lufs = track.correct ? track.lufs : undefined;
	const loading =
		track.phase === "reading" ||
		track.phase === "measuring" ||
		(track.phase === "waiting" && !track.key && !videoPlayer.videoStream?.readyState);
	if (!loading && lufs === undefined) {
		track.labelSize?.disconnect();
		track.label?.remove();
		return;
	}
	const label = (track.label ??= document.createElement("span"));
	if (label.parentElement !== button) {
		label.className = "yttweak-volume-balance";
		label.dataset.name = i18n.volume_balance;
		label.setAttribute("aria-hidden", "true");
		const multiplier = document.createElement("span");
		label.replaceChildren(multiplier);
		button.append(label);

		// The volume slider animates next to the timestamp. Reserve the multiplier first.
		const area = button.closest(".ytp-volume-area")!;
		const time = area.closest(".ytp-left-controls")?.querySelector(".ytp-time-contents, .ytp-time-display .ytp-time-current");
		track.labelSize?.disconnect();
		track.labelSize = new ResizeObserver(() => {
			const icon = button.getBoundingClientRect();
			const timeLeft = time?.getBoundingClientRect().left;
			const end = timeLeft && timeLeft > icon.left ? timeLeft : area.getBoundingClientRect().right;
			const available = Math.max(0, end - icon.left - 4);
			const left = Math.max(0, Math.min(icon.width / 2 + 4, available - multiplier.getBoundingClientRect().width));
			label.style.left = left + "px";
			label.style.setProperty("--balance-width", available - left + "px");
		});
		if (time) track.labelSize.observe(time);
		track.labelSize.observe(area);
		track.labelSize.observe(button);
		track.labelSize.observe(multiplier);
	}
	const text = loading || lufs === undefined ? "..." : balanceLabel(lufs);
	if (label.textContent !== text) label.firstElementChild!.textContent = text;
	label.title = i18n.volume_balance_title
		.replace("{original}", lufs === undefined ? "..." : lufs.toFixed(2) + " LUFS")
		.replace("{balanced}", lufs === undefined ? "..." : (lufs + balanceDb(lufs)).toFixed(2) + " LUFS");
}

function apply(video: HTMLVideoElement, lufs: number, signal: AbortSignal, smooth: boolean) {
	const chain = getAudioChain(video);
	if (!chain) return;
	const { context, gain } = chain;
	const balance = context.createGain();
	const limiter = context.createDynamicsCompressor();
	limiter.threshold.value = -1;
	limiter.knee.value = 6;
	limiter.ratio.value = 20;
	limiter.attack.value = 0.003;
	limiter.release.value = 0.1;
	// Keep the booster's multiplier independent and leave analyser taps in place.
	gain.disconnect(context.destination);
	gain.connect(balance).connect(limiter).connect(context.destination);
	function update(gradual = false) {
		const target = balanceGain(lufs, videoPlayer.player?.getVolume?.(), video.volume);
		balance.gain.setTargetAtTime(target, context.currentTime, gradual ? 0.8 : target < balance.gain.value ? 0.015 : 0.15);
	}
	video.addEventListener("volumechange", () => update(), { signal });
	signal.addEventListener(
		"abort",
		() => {
			gain.disconnect(balance);
			balance.disconnect();
			limiter.disconnect();
			gain.connect(context.destination);
		},
		{ once: true },
	);
	update(smooth);
	if (context.state === "suspended") void context.resume().catch(() => {});
	return (value: number) => {
		lufs = value;
		update(video.currentTime > 0);
	};
}

function finish(track: Track, video: HTMLVideoElement, lufs: number, source: "metadata" | "cache" | "measurement") {
	track.phase = source === "metadata" ? "metadata" : "done";
	if (source === "measurement") wirelessRedstone.send("trackLoudness", { key: track.key, lufs });
	if (track.correct) track.correct(lufs);
	else track.correct = apply(video, lufs, track.controller.signal, source === "measurement");
	track.lufs = lufs;
	renderBalance(track);
}

function readCache(key: string) {
	return new Promise<number | null>((resolve) => {
		const timer = setTimeout(() => {
			if (callbackId) delete wirelessRedstone.callbackStack[callbackId];
			resolve(null);
		}, 1000);
		const callbackId = wirelessRedstone.send("trackLoudness", { key }, (value) => {
			clearTimeout(timer);
			resolve(typeof value === "number" && value >= -70 && value <= 12 ? value : null);
		});
	});
}

function sync() {
	const { player, videoStream: video } = videoPlayer;
	if (!enabled || !binding || !video || !player) return;
	const id = watchVideoId(location.href);
	const response = player.getPlayerResponse?.();
	if (
		!id ||
		location.pathname !== "/watch" ||
		player.classList.contains("ad-showing") ||
		response?.videoDetails?.videoId !== id ||
		response.videoDetails.isLive
	)
		return reset();

	const stats = player.getStatsForNerds?.();
	const itag = Number(stats?.codecs?.match(/(?:opus|mp4a|ac-3|ec-3)[^()]*\((\d+)\)/i)?.[1]);
	const format = selectedAudioFormat(response.streamingData?.adaptiveFormats ?? [], itag, pending?.audio, stats?.volume);
	const metadata = playerLoudness(response.playerConfig?.audioConfig, format);
	const length = Number(format?.contentLength);
	const duration = Number(format?.approxDurationMs);
	const key =
		format?.audioChannels === 2 &&
		format.mimeType.includes("opus") &&
		Number.isSafeInteger(length) &&
		length > 0 &&
		Number.isFinite(duration) &&
		duration > 0
			? [id, format.itag, format.lastModified, format.audioTrack?.id, length].join(":")
			: undefined;

	if (
		active?.id !== id ||
		(key && active.key && active.key !== key) ||
		(metadata === undefined && key && active.phase === "metadata") ||
		(metadata !== undefined && (active.phase === "reading" || active.phase === "measuring"))
	) {
		reset();
		active = { id, controller: new AbortController(), phase: "waiting" };
	}
	const track = active;
	const { signal } = track.controller;
	if (metadata !== undefined) {
		track.key = key;
		if (track.phase !== "metadata" || !track.correct || track.lufs !== metadata) finish(track, video, metadata, "metadata");
		return;
	}
	if (!key || !format || track.phase !== "waiting") return renderBalance(track);
	if (!track.key) {
		track.key = key;
		track.phase = "reading";
		renderBalance(track);
		void readCache(key).then((cached) => {
			if (signal.aborted) return;
			if (cached === null) {
				track.phase = "waiting";
				sync();
				return;
			}
			finish(track, video, cached, "cache");
		});
		return;
	}
	if (
		!pending ||
		pending.audio.itag !== format.itag ||
		String(pending.audio.modified) !== format.lastModified ||
		typeof AudioDecoder === "undefined"
	)
		return renderBalance(track);
	const { source, audio } = pending;
	track.phase = "measuring";
	renderBalance(track);
	void measureTrack(audioClusters(source, audio, length, signal), duration, signal)
		.then((lufs) => {
			if (signal.aborted) return;
			if (lufs === null || !Number.isFinite(lufs)) {
				track.phase = "done";
				renderBalance(track);
				return;
			}
			sync();
			if (signal.aborted) return;
			finish(track, video, lufs, "measurement");
		})
		.catch(() => {
			track.phase = "done";
			renderBalance(track);
			if (!signal.aborted) logger.warn("Could not measure this audio track, keeping current gain.");
		});
}

function bindPlayer() {
	const { player, videoStream } = videoPlayer;
	if (!enabled || !playerSignal || playerSignal.aborted || binding || !player || !videoStream) return;
	binding = new AbortController();
	const { signal } = binding;
	let showingAd = player.classList.contains("ad-showing");
	const ads = new MutationObserver(() => {
		const current = player.classList.contains("ad-showing");
		if (current === showingAd) return;
		showingAd = current;
		sync();
	});
	ads.observe(player, { attributes: true, attributeFilter: ["class"] });
	const controls = new MutationObserver(() => {
		if (active && !active.label?.isConnected) renderBalance(active);
	});
	const left = player.querySelector(".ytp-left-controls");
	if (left) controls.observe(left, { childList: true, subtree: true });
	videoStream.addEventListener("loadedmetadata", sync, { signal });
	videoStream.addEventListener("playing", sync, { signal });
	videoStream.addEventListener("emptied", reset, { signal });
	signal.addEventListener(
		"abort",
		() => {
			ads.disconnect();
			controls.disconnect();
			binding = undefined;
			reset();
		},
		{ once: true },
	);
	sync();
}

export default {
	"player.settings.volumeBalance": {
		enable() {
			enabled = true;
			fetchHooker.init();
			fetchHooker.requestObservers.add(capture);
			bindPlayer();
		},
		disable() {
			enabled = false;
			fetchHooker.requestObservers.delete(capture);
			pending = undefined;
			binding?.abort();
		},
		initPlayer(signal) {
			playerSignal = signal;
			signal.addEventListener("abort", () => binding?.abort(), { once: true });
			bindPlayer();
		},
		videoSrcChange: sync,
	},
} satisfies Record<string, Plugin>;
