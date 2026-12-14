import type { videoPlayer } from "../mainWorld";
import wirelessRedstone from "../wirelessRedstone";
import { exportSubtitles } from "./insightsSubtitles";
import { getTargetLanguage, translateLyricLines } from "./translate";

export function playbackStats(player: typeof videoPlayer.player) {
	const stats = player?.getStatsForNerds?.();
	return {
		codecs: typeof stats?.codecs === "string" ? stats.codecs.replace(/^0\s*\/\s*|\s*\/\s*0$/g, "") : "",
		volume: typeof stats?.volume === "string" ? stats.volume : "",
	};
}

function musicPlayer() {
	return document.querySelector<NonNullable<typeof videoPlayer.player>>("#movie_player");
}

async function readMusic(path: "next" | "browse", body: Record<string, string>) {
	const response = await fetch("/youtubei/v1/" + path + "?prettyPrint=false", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ context: (window as any).ytcfg.get("INNERTUBE_CONTEXT"), ...body }),
	});
	if (!response.ok) throw new Error("Music HTTP " + response.status);
	return response.json();
}

export function initMusicInsights() {
	wirelessRedstone.handlers.getInsightsData = (previous, reply) => {
		const player = musicPlayer();
		const video = player?.getPlayerResponse?.();
		const id = video?.videoDetails?.videoId;
		if (!id || player?.getVideoData?.()?.video_id !== id || player?.classList.contains("ad-showing")) return reply({ id: "" });
		const playback = playbackStats(player);
		if (previous?.videoId === id) return reply({ id, playback });
		reply({ id, playback, video, videoNext: null, anonymousVideo: null, anonymousVideoNext: null, regions: [], error: null });
	};
	wirelessRedstone.handlers.exportSubtitles = async (data, reply) => reply(await exportSubtitles(musicPlayer(), data));
	let lyrics: { videoId: string; original: string; source: string } | undefined;
	wirelessRedstone.handlers.getInsightsLyrics = async ({ videoId, translate }, reply) => {
		try {
			if (!videoId || musicPlayer()?.getVideoData?.()?.video_id !== videoId) return reply({ error: "changed" });
			if (!lyrics || lyrics.videoId !== videoId) {
				const next = await readMusic("next", { videoId });
				const tabs = next.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs;
				if (!tabs) return reply({ error: "unavailable" });
				const lyricsTab = tabs.find((t: any) => t.tabRenderer?.endpoint?.browseEndpoint?.browseId?.startsWith("MPLY"))?.tabRenderer;
				const browseId = !lyricsTab?.unselectable && lyricsTab?.endpoint?.browseEndpoint?.browseId;
				if (!browseId) return reply({ videoId, original: "" });
				const data = await readMusic("browse", { browseId });
				const shelf = data.contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer;
				const original: string = shelf?.description?.runs
					?.map((r: { text: string }) => r.text)
					.join("")
					.replace(/\r\n?/g, "\n");
				if (!original) return reply({ error: "unavailable" });
				const source = shelf.footer?.runs?.map((r: { text: string }) => r.text).join("");
				if (musicPlayer()?.getVideoData?.()?.video_id !== videoId) return reply({ error: "changed" });
				lyrics = { videoId, original, source };
			}
			if (!translate) return reply(lyrics);
			const { original, source } = lyrics;
			const target = getTargetLanguage();
			const lines = original.split("\n");
			const { byLine } = await translateLyricLines(lines, target);
			if (musicPlayer()?.getVideoData?.()?.video_id !== videoId) return reply({ error: "changed" });
			reply({ videoId, original, source, target, translated: lines.map((line) => byLine.get(line.trim()) || line) });
		} catch {
			reply({ error: "unavailable" });
		}
	};
}
