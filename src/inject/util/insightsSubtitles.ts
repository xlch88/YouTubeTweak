import { formatAss, formatSubtitles, parseCues, type Json3, type SubtitleRequest } from "../../util/subtitleExport";
import { watchVideoId } from "../../util/watchVideoId";
import type { activePlayer } from "../shared/player";

type Track = { vssId: string; languageCode: string; kind?: string; url: string };
export type SubtitleTrack = Omit<Track, "url"> & { baseUrl: string };
const cache = new Map<string, string>();

function cacheKey(params: URLSearchParams) {
	return JSON.stringify(["v", "lang", "kind", "name", "tlang", "xtags"].map((k) => params.get(k) || ""));
}

export const clearSubtitleCache = () => cache.clear();

export function rememberSubtitles(url: URL, data: Json3, currentVideoId = watchVideoId(location.href)) {
	const params = url.searchParams;
	const videoId = params.get("v");
	if (!videoId || currentVideoId !== videoId || params.has("seq") || params.has("sq")) return;
	if (!Array.isArray(data?.events) || !data.events.some((event) => event?.segs?.some((seg) => seg?.utf8?.trim()))) return;
	// Snapshot before the translation plugin modifies the segments and positions.
	if (data.events.length <= 20000) {
		const raw = JSON.stringify(data);
		if (raw.length <= 2000000) {
			cache.set(cacheKey(params), raw);
			if (cache.size > 4) cache.delete(cache.keys().next().value!);
		}
	}
	return data;
}

export async function readSubtitleTrack(
	player: NonNullable<typeof activePlayer.player>,
	videoId: string,
	source: SubtitleTrack,
	language: string,
	signal: AbortSignal,
): Promise<Json3 | "limited" | "failed"> {
	const currentId = () => (location.hostname === "music.youtube.com" ? player.getVideoData?.()?.video_id : watchVideoId(location.href));
	const { languageCode, kind, vssId } = source;
	const matches = (track: Track) =>
		track.languageCode === languageCode && (track.kind || "") === (kind || "") && (!vssId || track.vssId === vssId);
	for (let attempt = 0; attempt < 2; attempt++) {
		if (signal.aborted || currentId() !== videoId || player?.getPlayerResponse?.()?.videoDetails?.videoId !== videoId) break;
		const track: Track | undefined =
			player.getAudioTrack?.()?.captionTracks?.find(matches) ??
			player
				.getAvailableAudioTracks?.()
				?.flatMap((audio: { captionTracks?: Track[] }) => audio.captionTracks || [])
				.find(matches);
		const url = new URL(track?.url || source.baseUrl, location.origin);
		const musicTrack = location.hostname === "music.youtube.com" && url.origin === "https://www.youtube.com";
		const params = url.searchParams;
		if (
			(!musicTrack && url.origin !== location.origin) ||
			url.pathname !== "/api/timedtext" ||
			params.get("v") !== videoId ||
			params.get("lang") !== languageCode
		)
			break;
		if (language) params.set("tlang", language);
		else params.delete("tlang");
		const cached = cache.get(cacheKey(params));
		if (cached) return JSON.parse(cached);
		params.set("fmt", "json3");
		// Keep the original client parameters on Music's signed caption URL.
		if (location.hostname !== "music.youtube.com") {
			const cfg = (window as any).ytcfg;
			params.set("c", cfg?.get("INNERTUBE_CLIENT_NAME") || "WEB");
			const version = cfg?.get("INNERTUBE_CLIENT_VERSION");
			if (version) params.set("cver", version);
		}
		try {
			const result = await fetch(url.href, { credentials: musicTrack ? "omit" : "include", signal, redirect: "error" });
			if (result.status === 429) return "limited";
			if (result.ok) {
				const data = rememberSubtitles(url, await result.json(), currentId());
				if (data) return data;
			} else if (result.status < 500) break;
		} catch {
			if (signal.aborted) break;
		}
		if (!attempt) await new Promise((resolve) => setTimeout(resolve, 400));
	}
	return "failed";
}
export async function exportSubtitles(player: typeof activePlayer.player, request: SubtitleRequest) {
	try {
		const { videoId, vssId, languageCode, kind, target, mode, format } = request;
		const currentId = () =>
			location.hostname === "music.youtube.com" ? player?.getVideoData?.()?.video_id : watchVideoId(location.href);
		const response = player?.getPlayerResponse?.();
		if (!player || !videoId || videoId !== currentId() || videoId !== response?.videoDetails?.videoId) return { error: "changed" };
		const renderer = response.captions?.playerCaptionsTracklistRenderer;
		const matches = (track: Track) =>
			track.languageCode === languageCode && (track.kind || "") === kind && (!vssId || track.vssId === vssId);
		const source = renderer?.captionTracks?.find(matches);
		if (
			!source ||
			!["original", "translationOnly", "bilingual"].includes(mode) ||
			!["srt", "vtt", "txt", "ass", "json3"].includes(format) ||
			(mode === "bilingual" && (format === "json3" || format === "ass"))
		)
			return { error: "failed" };
		if (
			mode !== "original" &&
			(!source.isTranslatable ||
				!target ||
				!renderer.translationLanguages?.some((l: { languageCode: string }) => l.languageCode === target))
		)
			return { error: "failed" };

		const signal = AbortSignal.timeout(12000);
		const original = mode === "translationOnly" ? null : await readSubtitleTrack(player, videoId, source, "", signal);
		if (typeof original === "string") return { error: original };
		const translation = mode === "original" ? null : await readSubtitleTrack(player, videoId, source, target, signal);
		if (typeof translation === "string") return { error: translation };
		if (currentId() !== videoId || player.getPlayerResponse?.()?.videoDetails?.videoId !== videoId) return { error: "changed" };
		const data = original ?? translation;
		if (!data) return { error: "failed" };
		if (format === "json3") return { text: JSON.stringify(data) };
		const automatic = kind === "asr";
		if (format === "ass") {
			const video = player.querySelector?.("video");
			const ratio = video?.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : undefined;
			return { text: formatAss(data, automatic, ratio) };
		}
		return {
			text: formatSubtitles(
				format,
				original ? parseCues(original, automatic) : [],
				translation ? parseCues(translation, automatic) : [],
			),
		};
	} catch {
		return { error: "failed" };
	}
}
