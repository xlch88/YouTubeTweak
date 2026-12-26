import { watchVideoId } from "../../util/watchVideoId";

export const videoPlayer = {
	box: null,
	/**
	 * YouTube player element with API
	 */
	player: null as
		| null
		| (HTMLDivElement & {
				getAvailableQualityLevels: () => string[];
				getPlaybackRate: () => number;
				setPlaybackQuality: (quality: string) => void;
				setPlaybackQualityRange: (quality: string) => void;
				setPlaybackRate: (playbackRate: number) => void;
				isSubtitlesOn: () => boolean;
				playVideo: () => void;
				toggleSubtitles: () => void;
				toggleSubtitlesOn: () => void;
				[key: string]: any;
		  }),
	controls: null as null | HTMLDivElement,
	buttonBar: null as null | HTMLDivElement,
	videoStream: null as null | HTMLVideoElement,
	playerApi: null as null,
};
// Long-form plugins keep their own controls. Shared actions follow the visible player.
export const shortsPlayer = {
	player: null as typeof videoPlayer.player,
	videoStream: null as HTMLVideoElement | null,
	pending: null as null | { id: string; attempts: number; speed: boolean; subtitles: boolean; quality: boolean },
};

// The URL, player and response do not switch to the next Short atomically.
export function currentShortResponse() {
	const { player, videoStream } = shortsPlayer;
	const id = watchVideoId(location.href);
	if (
		!id ||
		!player ||
		!videoStream ||
		player.querySelector("video") !== videoStream ||
		player.classList.contains("ad-showing") ||
		player.getVideoData?.()?.video_id !== id
	)
		return;
	const response = player.getPlayerResponse?.();
	return response?.videoDetails?.videoId === id ? response : undefined;
}
export const activePlayer = {
	get player() {
		return shortsPlayer.player ?? videoPlayer.player;
	},
	get videoStream() {
		return shortsPlayer.videoStream ?? videoPlayer.videoStream;
	},
};

export const metadata = {
	video: null as null | Record<string, any>,
	videoNext: null as null | Record<string, any>,
	anonymousVideo: null as null | Record<string, any>,
};

export function playbackStats(player: typeof videoPlayer.player) {
	const stats = player?.getStatsForNerds?.();
	return {
		codecs: typeof stats?.codecs === "string" ? stats.codecs.replace(/^0\s*\/\s*|\s*\/\s*0$/g, "") : "",
		volume: typeof stats?.volume === "string" ? stats.volume : "",
	};
}
