import type { WidgetKey } from "../../defaultConfig";
import { isMusicVideo } from "../../util/musicVideo";
import { watchVideoId } from "../../util/watchVideoId";
import config from "../config";
import type { Plugin } from "../types";
import { metadata, videoPlayer } from "./player";

export type WidgetTarget = {
	id: string;
	video: HTMLVideoElement;
	player: NonNullable<typeof videoPlayer.player>;
	playerSignal?: AbortSignal;
};

export function createWidget(key: WidgetKey, mount: (target: WidgetTarget) => void, unmount: (reason?: "disabled") => void) {
	const musicOnly = `${key}.musicOnly` as const;
	let enabled: AbortController | undefined;
	let playerSignal: AbortSignal | undefined;
	let pending: HTMLVideoElement | undefined;

	function clearPending() {
		if (!pending) return;
		pending.removeEventListener("timeupdate", sync);
		playerSignal?.removeEventListener("abort", clearPending);
		pending = undefined;
	}

	function sync() {
		if (!enabled) return;
		const { videoStream: video, player } = videoPlayer;
		const id = watchVideoId(location.href);
		if (!id || location.pathname !== "/watch" || !video?.isConnected || !player || playerSignal?.aborted) {
			clearPending();
			return unmount();
		}
		if (config.get(musicOnly)) {
			const playing = player.getVideoData?.()?.video_id;
			const music = playing && playing !== id ? undefined : isMusicVideo(id, player.getPlayerResponse?.(), metadata.video);
			// A reused player can publish its new category after navigation and canplay.
			if (music === undefined) {
				if (pending !== video) {
					clearPending();
					pending = video;
					video.addEventListener("timeupdate", sync);
					playerSignal?.addEventListener("abort", clearPending, { once: true });
				}
				return unmount();
			}
			if (!music) {
				clearPending();
				return unmount();
			}
		}
		clearPending();
		mount({ id, player, video, playerSignal });
	}

	return {
		enable() {
			if (enabled) return sync();
			if (window.top !== window || location.hostname !== "www.youtube.com") return;
			enabled = new AbortController();
			document.addEventListener("yt-navigate-finish", sync, { signal: enabled.signal });
			document.addEventListener("yt-page-data-updated", sync, { signal: enabled.signal });
			sync();
		},
		disable() {
			enabled?.abort();
			enabled = undefined;
			clearPending();
			unmount("disabled");
		},
		initPlayer(signal) {
			clearPending();
			unmount();
			playerSignal = signal;
			sync();
		},
		configUpdate(previous, next) {
			return previous[musicOnly] !== next[musicOnly];
		},
		videoSrcChange: sync,
	} satisfies Plugin;
}
