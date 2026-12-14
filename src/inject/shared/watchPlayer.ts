import logger from "../../logger";
import { watchVideoId } from "../../util/watchVideoId";
import type { Plugin } from "../types";
import { metadata, shortsPlayer, videoPlayer } from "./player";

export function trackWatchPlayer(plugins: Record<string, Plugin>) {
	let binding: AbortController | undefined;
	let leftControls: Element | null = null;
	let lastSource: string | null = null;
	let lastVideoId = "";

	function publishSource() {
		const { player, videoStream } = videoPlayer;
		if (!player || !videoStream || shortsPlayer.player || videoStream.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
		// A MediaSource URL can outlive the video. Navigation can also finish before the player switches.
		const id = watchVideoId(location.href);
		if (videoStream.src === lastSource && (!id || id === lastVideoId)) return;
		metadata.video = metadata.videoNext = null;
		if (id) {
			try {
				const playing = player.getVideoData?.()?.video_id;
				if (playing && playing !== id) return;
				const response = player.getPlayerResponse?.();
				if (response?.videoDetails?.videoId && response.videoDetails.videoId !== id) return;
				metadata.video = response ?? null;
				metadata.videoNext = player.getWatchNextResponse?.() ?? null;
			} catch (error) {
				logger.warn("Unable to read player metadata:", error);
			}
		}
		const previous = lastSource;
		lastSource = videoStream.src;
		lastVideoId = id;
		for (const [name, plugin] of Object.entries(plugins)) {
			if (!plugin.videoSrcChange) continue;
			try {
				Promise.resolve(plugin.videoSrcChange(previous, lastSource)).catch((error) =>
					logger.error("Plugin video source change failed:", name, error),
				);
			} catch (error) {
				logger.error("Plugin video source change failed:", name, error);
			}
		}
	}

	function sync() {
		let player =
			shortsPlayer.player || (location.hostname === "www.youtube.com" && location.pathname.startsWith("/shorts/"))
				? null
				: document.querySelector<NonNullable<typeof videoPlayer.player>>("ytd-player #movie_player");
		// On direct watch loads YouTube moves the same player from #player-api into ytd-player.
		if (!player && !shortsPlayer.player && location.hostname === "www.youtube.com" && location.pathname === "/watch") {
			player = document.querySelector("#player-api #movie_player");
		}
		if (player?.closest?.("#inline-preview-player")) player = null;
		const left = player?.querySelector(".ytp-left-controls") ?? null;
		const controls = left?.parentElement as HTMLDivElement | null;
		const video = player?.querySelector<HTMLVideoElement>(".video-stream");
		if (!player || !controls || !video) {
			if (!binding) return;
			binding.abort();
			binding = undefined;
			videoPlayer.player = videoPlayer.controls = videoPlayer.videoStream = null;
			leftControls = lastSource = null;
			metadata.video = metadata.videoNext = null;
			return;
		}

		const sameVideo = videoPlayer.player === player && videoPlayer.videoStream === video;
		if (sameVideo && controls === videoPlayer.controls && left === leftControls) return publishSource();
		binding?.abort();
		binding = new AbortController();
		const { signal } = binding;
		videoPlayer.player = player;
		videoPlayer.controls = controls;
		videoPlayer.videoStream = video;
		leftControls = left;
		if (!sameVideo) lastSource = null;

		video.addEventListener("canplay", sync, { signal });
		const observer = new MutationObserver(sync);
		observer.observe(video.parentElement ?? player, { childList: true });
		observer.observe(controls, { childList: true });
		signal.addEventListener("abort", () => observer.disconnect(), { once: true });

		for (const [name, plugin] of Object.entries(plugins)) {
			if (!plugin.initPlayer) continue;
			try {
				Promise.resolve(plugin.initPlayer(signal)).catch((error) => logger.error("Plugin player init failed:", name, error));
			} catch (error) {
				logger.error("Plugin player init failed:", name, error);
			}
		}
		publishSource();
	}

	document.addEventListener("yt-navigate-finish", sync);
	function discoverPlayer(event: Event) {
		const video = event.target;
		if (video instanceof HTMLVideoElement && video !== videoPlayer.videoStream && video.closest("#movie_player")) sync();
	}
	document.addEventListener("loadstart", discoverPlayer, true);
	document.addEventListener("loadedmetadata", discoverPlayer, true);
	sync();
	return sync;
}
