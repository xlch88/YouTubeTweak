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

// A player click can bypass the music gate for this video without changing the preference.
type WidgetState = {
	active: boolean;
	override: string;
	sync: () => void;
	refresh?: () => void;
};
export const widgetStates = new Map<WidgetKey, WidgetState>();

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

	const state: WidgetState = { active: false, override: "", sync };
	widgetStates.set(key, state);

	function deactivate(reason?: "disabled") {
		unmount(reason);
		state.active = false;
		state.refresh?.();
	}

	function sync() {
		if (!enabled) return;
		const { videoStream: video, player } = videoPlayer;
		const id = watchVideoId(location.href);
		if (id !== state.override) state.override = "";
		if (!id || location.pathname !== "/watch" || !video?.isConnected || !player || playerSignal?.aborted) {
			clearPending();
			return deactivate();
		}
		if (config.get(musicOnly)) {
			const playing = player.getVideoData?.()?.video_id;
			const music = playing && playing !== id ? undefined : isMusicVideo(id, player.getPlayerResponse?.(), metadata.video);
			// A reused player can publish its new category after navigation and canplay.
			if (music) state.override = "";
			if (music === undefined && state.override !== id) {
				if (pending !== video) {
					clearPending();
					pending = video;
					video.addEventListener("timeupdate", sync);
					playerSignal?.addEventListener("abort", clearPending, { once: true });
				}
				return deactivate();
			}
			if (!music && state.override !== id) {
				clearPending();
				return deactivate();
			}
		}
		clearPending();
		mount({ id, player, video, playerSignal });
		state.active = true;
		state.refresh?.();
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
			state.override = "";
			deactivate("disabled");
		},
		initPlayer(signal) {
			clearPending();
			deactivate();
			playerSignal = signal;
			sync();
		},
		configUpdate(previous, next) {
			if (previous[musicOnly] === next[musicOnly]) return false;
			state.override = "";
			return true;
		},
		videoSrcChange: sync,
	} satisfies Plugin;
}
