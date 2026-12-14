import config from "../config";
import memory from "../memory";
import { isMusicVideo } from "../../util/musicVideo";
import type { videoPlayer } from "../shared/player";

type PitchTarget = {
	player: NonNullable<typeof videoPlayer.player>;
	video: HTMLVideoElement;
	videoId: string;
	channelId: string;
	key: "p" | "m" | "n" | undefined;
	byChannel: boolean;
	follow: boolean;
};

let current: PitchTarget | undefined;

function enabled() {
	return location.hostname === "music.youtube.com"
		? config.get("music.speed") && config.get("music.showPitchButton")
		: config.get("player.ui.enableSpeedButtons") && config.get("player.ui.showPitchButton");
}

function applyPitch(follow: boolean) {
	if (current) {
		current.follow = follow;
		current.video.preservesPitch = !follow;
	}
	for (const button of document.querySelectorAll(".yttweak-pitch-toggle")) {
		button.setAttribute("aria-pressed", String(follow));
	}
}

// The player can reuse the same video element across tracks, including Shorts.
export function syncPitch(player: typeof videoPlayer.player, video: HTMLVideoElement | null, metadata?: Record<string, any> | null) {
	const videoId = player && video && enabled() ? player.getVideoData?.()?.video_id : null;
	const automatic = location.hostname === "www.youtube.com" && config.get("player.settings.autoPitchForMusic");
	const byChannel = location.hostname === "music.youtube.com" || config.get("player.settings.saveSpeedByChannel");
	const sameVideo = current && current.player === player && current.video === video && current.videoId === videoId;
	if (current && sameVideo && current.key && (current.key !== "p") === automatic && current.byChannel === byChannel) {
		if (current.video.preservesPitch === current.follow) current.video.preservesPitch = !current.follow;
		return;
	}
	const response = videoId ? player?.getPlayerResponse?.() : null;
	const details = response?.videoDetails;
	if (!player || !video || !videoId || details?.videoId !== videoId || !details.channelId) {
		if (current) applyPitch(false);
		current = undefined;
		return;
	}
	if (current && current.video !== video) applyPitch(false);
	const music = automatic ? isMusicVideo(videoId, response, metadata) : undefined;
	const key = !automatic ? "p" : music === undefined ? undefined : music ? "m" : "n";
	if (sameVideo && !key && current?.key === undefined) return;
	current = { player, video, videoId, channelId: details.channelId, key, byChannel, follow: !video.preservesPitch };
	if (!key) return applyPitch(false);
	void restorePitch(current);
}

function pitchMemoryIds({ channelId, key, byChannel }: PitchTarget) {
	if (key !== "p") return byChannel ? [channelId] : [];
	const memoryIds: string[] = [];
	if (location.hostname === "music.youtube.com") {
		memoryIds.push("music_" + channelId);
		if (config.get("music.saveSpeed")) memoryIds.push("music__DEFAULT_");
	} else {
		if (byChannel) memoryIds.push(channelId);
		if (config.get("player.settings.saveSpeed")) memoryIds.push("");
	}
	return memoryIds;
}

async function restorePitch(target: PitchTarget) {
	if (!target.key) return;
	for (const id of pitchMemoryIds(target)) {
		const saved = await memory.get(id, target.key);
		if (current !== target || !enabled() || target.player.getVideoData?.()?.video_id !== target.videoId) return;
		if (saved === null) continue;
		applyPitch(saved === "1");
		return;
	}
	applyPitch(target.key === "m");
}

export function createPitchButton() {
	const button = document.createElement("button");
	button.type = "button";
	button.className = "yttweak-pitch-toggle";
	button.title = config.pitchLabel || "Pitch follows playback speed";
	button.setAttribute("aria-label", button.title);
	button.setAttribute("aria-pressed", String(current?.follow ?? false));
	button.onpointerdown = (event) => event.stopPropagation();
	button.onclick = (event) => {
		event.stopPropagation();
		if (!current || !enabled() || current.player.getVideoData?.()?.video_id !== current.videoId) return;
		// A manual choice supersedes any pending read for this track.
		current = { ...current, follow: !current.follow };
		applyPitch(current.follow);
		const { key, follow } = current;
		if (!key) return;
		// Automatic mode stores only deviations from the category default.
		const value = key !== "p" && follow === (key === "m") ? undefined : follow ? "1" : "0";
		const ids = pitchMemoryIds(current);
		if (ids.length) void memory.setMany(ids.map((channelId) => ({ channelId, key, value })));
	};
	return button;
}
