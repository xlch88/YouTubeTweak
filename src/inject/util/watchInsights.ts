import { watchVideoId } from "../../util/watchVideoId";
import logger from "../../logger";
import wirelessRedstone from "../wirelessRedstone";
import { activePlayer, metadata, playbackStats, shortsPlayer, videoPlayer } from "../shared/player";
import { clearSubtitleCache, exportSubtitles } from "./insightsSubtitles";
import { getInsightsLanguageVersion } from "./insightsLanguageVersions";
import { youtubeiAPIv1 } from "./youtubei";

function parseYouTubeRegions(data: Record<string, any>) {
	const regions = new Map<string, string>();
	const queue: any[] = [data];

	for (let index = 0; index < queue.length; index++) {
		const value = queue[index];
		if (!value || typeof value !== "object") continue;

		const renderer = value.compactLinkRenderer;
		const countryAction = renderer?.serviceEndpoint?.signalServiceEndpoint?.actions?.find(
			(action: Record<string, any>) => action.selectCountryCommand,
		);
		const code = countryAction?.selectCountryCommand?.gl;
		const name = renderer?.title?.simpleText || renderer?.title?.runs?.map((run: Record<string, any>) => run.text).join("");
		if (/^[A-Z]{2}$/.test(code) && name) regions.set(code, name);

		Object.values(value).forEach((child) => {
			if (child && typeof child === "object") queue.push(child);
		});
	}

	return [...regions].map(([code, name]) => ({ code, name }));
}

export function initWatchInsights() {
	document.addEventListener("yt-navigate-start", clearSubtitleCache);
	wirelessRedstone.handlers.exportSubtitles = async (data, reply) => {
		reply(await exportSubtitles(activePlayer.player, data));
	};
	wirelessRedstone.handlers.getInsightsCaptions = (_data, reply) => {
		const video = activePlayer.player?.getPlayerResponse?.();
		reply(video?.videoDetails?.videoId === watchVideoId(location.href) ? video?.captions || null : null);
	};
	wirelessRedstone.handlers.getInsightsData = (_data, reply) => {
		const videoId = watchVideoId(location.href);
		if (!videoId) {
			reply({
				video: null,
				videoNext: null,
				anonymousVideo: null,
				anonymousVideoNext: null,
				regions: [],
				error: "not-watch-page",
			});
			return;
		}

		if (location.pathname.startsWith("/shorts/")) {
			const video = shortsPlayer.player?.getPlayerResponse?.();
			const matches = video?.videoDetails?.videoId === videoId;
			reply({
				video: matches ? video : null,
				videoNext: null,
				anonymousVideo: null,
				anonymousVideoNext: null,
				regions: [],
				error: matches ? null : "video-changed",
			});
			return;
		}
		metadata.video = videoPlayer.player?.getPlayerResponse?.() || metadata.video;
		metadata.videoNext = videoPlayer.player?.getWatchNextResponse?.() || metadata.videoNext;

		// During SPA navigation the player can still expose the previous video's responses.
		const status = metadata.video?.playabilityStatus?.status;
		const current = metadata.video?.videoDetails?.videoId === videoId || (!metadata.video?.videoDetails && status && status !== "OK");
		const nextId = metadata.videoNext?.currentVideoEndpoint?.watchEndpoint?.videoId;
		reply({
			video: current ? metadata.video : null,
			playback: current ? playbackStats(videoPlayer.player) : null,
			videoNext: current && (!nextId || nextId === videoId) ? metadata.videoNext : null,
			anonymousVideo: null,
			anonymousVideoNext: null,
			regions: [],
			error: null,
		});
	};
	wirelessRedstone.handlers.getInsightsVerificationData = async (_data, reply) => {
		const videoId = watchVideoId(location.href);
		if (!videoId) {
			reply({ anonymousVideo: null, anonymousVideoNext: null, error: "not-watch-page" });
			return;
		}

		try {
			const data = await youtubeiAPIv1(
				"/get_watch",
				{
					playerRequest: { videoId },
					watchNextRequest: { videoId },
				},
				"en",
				"US",
				false,
			);
			metadata.anonymousVideo = Array.isArray(data) ? data.find((item) => item?.playerResponse)?.playerResponse || null : null;
			reply({
				anonymousVideo: metadata.anonymousVideo,
				anonymousVideoNext: Array.isArray(data) ? data.find((item) => item?.watchNextResponse)?.watchNextResponse || null : null,
				error: null,
			});
		} catch (e) {
			logger.error("Failed to get anonymous insights data:", e);
			metadata.anonymousVideo = null;
			reply({
				anonymousVideo: null,
				anonymousVideoNext: null,
				error: e instanceof Error ? e.message : String(e),
			});
		}
	};
	wirelessRedstone.handlers.getInsightsRegionsData = async (_data, reply) => {
		try {
			const ytcfg = (window as any).ytcfg;
			const data = await youtubeiAPIv1(
				"/account/account_menu",
				{},
				ytcfg?.get("HL") || document.documentElement.lang || navigator.language,
				ytcfg?.get("GL") || "US",
			);
			reply({ regions: parseYouTubeRegions(data), error: null });
		} catch (e) {
			logger.error("Failed to get YouTube regions:", e);
			reply({ regions: [], error: e instanceof Error ? e.message : String(e) });
		}
	};
	wirelessRedstone.handlers.getInsightsLanguageVersion = async (data, reply) => {
		reply(await getInsightsLanguageVersion(data));
	};
	wirelessRedstone.handlers.getInsightsFormats = async (_data, reply) => {
		const videoId = watchVideoId(location.href);
		if (!videoId) {
			reply({ formats: [], error: "not-watch-page" });
			return;
		}

		const signatureTimestamp = Number((window as any).ytcfg?.get("STS")) || 20660;
		const clients = [
			{
				clientName: "ANDROID_VR",
				clientVersion: "1.65.10",
				deviceMake: "Oculus",
				deviceModel: "Quest 3",
				androidSdkVersion: 32,
				userAgent:
					"com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
				osName: "Android",
				osVersion: "12L",
			},
			{
				clientName: "VISIONOS",
				clientVersion: "1.02",
				deviceMake: "Apple",
				deviceModel: "RealityDevice17,1",
				userAgent:
					"Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
				osName: "visionOS",
				osVersion: "26.5.23O471",
			},
		];
		const results = await Promise.allSettled(
			clients.map((client) => {
				const controller = new AbortController();
				const timeout = window.setTimeout(() => controller.abort(), 10000);

				return youtubeiAPIv1(
					"/player",
					{
						context: { client: { ...client, hl: "en", gl: "US" } },
						videoId,
						playbackContext: {
							contentPlaybackContext: {
								html5Preference: "HTML5_PREF_WANTS",
								signatureTimestamp,
							},
						},
						contentCheckOk: true,
						racyCheckOk: true,
					},
					"en",
					"US",
					false,
					controller.signal,
				).finally(() => window.clearTimeout(timeout));
			}),
		);
		const formats: Record<string, any>[] = [];
		const errors: string[] = [];

		results.forEach((result, index) => {
			if (result.status === "rejected") {
				errors.push(
					`${clients[index].clientName}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`,
				);
				return;
			}
			if (result.value?.videoDetails?.videoId && result.value.videoDetails.videoId !== videoId) {
				errors.push(`${clients[index].clientName}: wrong-video`);
				return;
			}

			const clientFormats = [
				...(result.value?.streamingData?.formats || []),
				...(result.value?.streamingData?.adaptiveFormats || []),
			];
			formats.push(...clientFormats);
			if (!clientFormats.length) {
				errors.push(
					`${clients[index].clientName}: ${result.value?.playabilityStatus?.status || "no-formats"}${
						result.value?.playabilityStatus?.reason ? ` (${result.value.playabilityStatus.reason})` : ""
					}`,
				);
			}
		});

		reply({ formats, error: errors.length ? errors.join("; ") : null });
	};
}
