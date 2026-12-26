import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { branding, getActiveTab, watchVideoId } from "../../util/popup";
import type { SubtitleRequest } from "@/util/subtitleExport";

type InsightsData = {
	playback?: { codecs: string; volume: string };
	video: Record<string, any> | null;
	videoNext: Record<string, any> | null;
	anonymousVideo: Record<string, any> | null;
	anonymousVideoNext: Record<string, any> | null;
	regions: { code: string; name: string }[];
	error: string | null;
};

type VideoPreview = {
	title: string;
	thumbnail: string;
};

export function useInsightsData() {
	// Responses are replaced as a whole. Don't proxy every field of large watch responses.
	const music = ref(false);
	const video = computed(() => insightsData.value?.video || insightsData.value?.anonymousVideo || null);
	const captionsData = computed(() => video.value?.captions?.playerCaptionsTracklistRenderer || {});
	const captionTracks = computed<Record<string, any>[]>(() => captionsData.value.captionTracks || []);
	let refreshTimer: number | undefined;
	async function refreshMusic(tabId: number) {
		try {
			const result = await browser.tabs.sendMessage(tabId, {
				action: "getInsightsData",
				payload: { videoId: activeVideoId.value, needCaptions: !captionTracks.value.length },
			});
			if (disposed) return;
			if (result?.id && result.id === activeVideoId.value && insightsData.value) {
				if (result.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length) {
					insightsData.value = { ...insightsData.value, video: { ...insightsData.value.video, captions: result.captions } };
				}
				if (
					result.playback?.codecs !== insightsData.value.playback?.codecs ||
					result.playback?.volume !== insightsData.value.playback?.volume
				)
					insightsData.value = { ...insightsData.value, playback: result.playback };
			} else {
				insightsData.value = result?.video ? result : null;
				activeVideoId.value = result?.video ? result.id : "";
			}
		} catch {
			insightsData.value = null;
			activeVideoId.value = "";
		} finally {
			if (!disposed) refreshTimer = window.setTimeout(() => refreshMusic(tabId), 1500);
		}
	}
	const insightsData = shallowRef<InsightsData | null>(null);
	const videoPreview = ref<VideoPreview | null>(null);
	const loadFailed = ref(false);
	const disconnected = ref(false);
	const opening = ref(false);
	const tabResolved = ref(false);
	const isWatchPage = ref(false);
	const verificationState = ref<"idle" | "loading" | "loaded" | "error">("idle");
	const activeTabId = ref<number | null>(null);
	const activeVideoId = ref("");
	const videoChanged = ref(false);
	const formatsRequested = ref(false);
	const formatsLoading = ref(false);
	const formatsError = ref<string | null>(null);
	const extraFormats = ref<Record<string, any>[]>([]);

	function onTabUpdated(tabId: number, change: { url?: string; status?: string }, tab: { url?: string }) {
		if (music.value || tabId !== activeTabId.value) return;
		// Leaving YouTube can produce only a status update with the destination URL redacted.
		if ((change.url !== undefined || change.status) && watchVideoId(change.url ?? tab.url) !== activeVideoId.value)
			videoChanged.value = true;
	}
	const readingCaptions = ref(true);
	let disposed = false;
	onBeforeUnmount(() => {
		disposed = true;
		window.clearTimeout(refreshTimer);
		browser.tabs.onUpdated.removeListener(onTabUpdated);
	});

	async function reopenVideo() {
		const tabId = activeTabId.value;
		if (opening.value || disposed || videoChanged.value || tabId === null || video.value || !disconnected.value) return;
		opening.value = true;
		try {
			const { url, windowId } = await browser.tabs.get(tabId);
			if (disposed || videoChanged.value || video.value || !disconnected.value) return;
			if (!url || watchVideoId(url) !== activeVideoId.value) {
				videoChanged.value = true;
				return;
			}
			await browser.tabs.create({ windowId, url, active: true });
		} catch (error) {
			opening.value = false;
			loadFailed.value = true;
			console.error("Failed to reopen video:", error);
		}
	}

	async function requestSubtitles(options: Omit<SubtitleRequest, "videoId">) {
		if (music.value && activeTabId.value !== null)
			return browser.tabs.sendMessage(activeTabId.value, {
				action: "exportSubtitles",
				payload: { ...options, videoId: activeVideoId.value },
			});
		return requestVideoData("exportSubtitles", { ...options, videoId: activeVideoId.value });
	}
	// Only the top frame registers the insights listener. Safari can return an empty reply from a stale tab.
	let targetMainFrame = false;
	async function requestVideoData(
		action:
			| "getInsightsData"
			| "getInsightsCaptions"
			| "getInsightsVerificationData"
			| "getInsightsRegionsData"
			| "getInsightsFormats"
			| "exportSubtitles",
		payload?: SubtitleRequest,
	) {
		const tabId = activeTabId.value;
		const videoId = activeVideoId.value;
		if (tabId === null || !videoId || videoChanged.value) return null;
		// The formats response has no video ID. Check both ends of the request and observe SPA navigation in between.
		if (watchVideoId((await browser.tabs.get(tabId)).url) !== videoId || videoChanged.value) {
			videoChanged.value = true;
			return null;
		}
		const data = targetMainFrame
			? await browser.tabs.sendMessage(tabId, { action, payload }, { frameId: 0 })
			: await browser.tabs.sendMessage(tabId, { action, payload });
		const ids = [
			watchVideoId((await browser.tabs.get(tabId)).url),
			data?.video?.videoDetails?.videoId,
			data?.videoNext?.currentVideoEndpoint?.watchEndpoint?.videoId,
			data?.anonymousVideo?.videoDetails?.videoId,
			data?.anonymousVideoNext?.currentVideoEndpoint?.watchEndpoint?.videoId,
		];
		if (videoChanged.value || ids.some((id) => id != null && id !== videoId)) {
			videoChanged.value = true;
			return null;
		}
		return data;
	}

	onMounted(async () => {
		browser.tabs.onUpdated.addListener(onTabUpdated);
		try {
			const tab = await getActiveTab();
			if (disposed) return;
			if (tab?.id != null && tab.url?.startsWith("https://music.youtube.com/")) {
				music.value = true;
				activeTabId.value = tab.id;
				await refreshMusic(tab.id);
				return;
			}
			const videoId = watchVideoId(tab?.url);
			isWatchPage.value = Boolean(videoId);
			if (tab?.id == null || !videoId) return;

			activeTabId.value = tab.id;
			activeVideoId.value = videoId;
			videoPreview.value = {
				title: tab.title?.replace(/\s*-\s*YouTube$/i, "") || videoId,
				thumbnail: import.meta.env.MODE === "demo" ? "" : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
			};
			tabResolved.value = true;
			// The popup can open before the content script or the current player is ready.
			let missingReplies = 0;
			for (const delay of [0, 250, 500, 1000, 1500, 2500, 4000, 6000, 8000]) {
				if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
				if (disposed || videoChanged.value) return;
				try {
					insightsData.value = await requestVideoData("getInsightsData");
				} catch (error) {
					if (!/receiving end does not exist|could not establish connection|message port closed/i.test(String(error)))
						throw error;
					insightsData.value = null;
				}
				if (disposed || videoChanged.value) return;
				if (branding.isSafari) {
					if (insightsData.value) {
						missingReplies = 0;
						disconnected.value = false;
					} else {
						missingReplies++;
						targetMainFrame = !targetMainFrame;
						disconnected.value = missingReplies >= 4;
					}
				}
				if (insightsData.value?.video || insightsData.value?.error === "main-world-timeout") break;
			}
			loadFailed.value = !insightsData.value?.video;
			if (insightsData.value?.error) console.warn("Failed to load immediate insights data:", insightsData.value.error);

			if (disconnected.value) return;
			verificationState.value = "loading";
			void requestVideoData("getInsightsVerificationData")
				.then((data) => {
					if (disposed || videoChanged.value) return;
					if (data?.error) throw new Error(data.error);
					if (!insightsData.value) return;

					insightsData.value = {
						...insightsData.value,
						anonymousVideo: data?.anonymousVideo || null,
						anonymousVideoNext: data?.anonymousVideoNext || null,
					};
					verificationState.value = "loaded";
				})
				.catch((e) => {
					verificationState.value = "error";
					console.error("Failed to verify insights data without cookies:", e);
				});
			void requestVideoData("getInsightsRegionsData")
				.then((data) => {
					if (disposed || videoChanged.value || !insightsData.value) return;
					insightsData.value = { ...insightsData.value, regions: data?.regions || [] };
					if (data?.error) console.warn("Failed to load YouTube regions:", data.error);
				})
				.catch((e) => console.error("Failed to load YouTube regions:", e));

			// Only request the track list on retries, never the entire watch response.
			for (const delay of [300, 700, 1500, 3000, 5000, 8000]) {
				if (!insightsData.value?.video || captionTracks.value.length) break;
				if (delay >= 3000) readingCaptions.value = false;
				await new Promise((resolve) => setTimeout(resolve, delay));
				if (disposed || videoChanged.value) return;
				const captions = await requestVideoData("getInsightsCaptions");
				if (disposed || videoChanged.value || captions?.error) return;
				if (captions?.playerCaptionsTracklistRenderer?.captionTracks?.length)
					insightsData.value = { ...insightsData.value, video: { ...insightsData.value.video, captions } };
			}
		} catch (e) {
			loadFailed.value = true;
			console.error("Failed to load insights data:", e);
		} finally {
			readingCaptions.value = false;
			tabResolved.value = true;
		}
	});

	function requestFormats() {
		if (music.value || disconnected.value || formatsRequested.value || !activeTabId.value) return;
		formatsRequested.value = true;
		formatsLoading.value = true;
		formatsError.value = null;
		void requestVideoData("getInsightsFormats")
			.then((result) => {
				if (disposed || videoChanged.value) return;
				extraFormats.value = Array.isArray(result?.formats) ? result.formats : [];
				if (!extraFormats.value.length) {
					formatsRequested.value = false;
					formatsError.value = result?.error || "no-formats";
				}
				if (result?.error) {
					console.warn("Failed to load all additional media formats:", result.error);
				}
			})
			.catch((error) => {
				formatsRequested.value = false;
				formatsError.value = error instanceof Error ? error.message : String(error);
				console.error("Failed to load additional media formats:", error);
			})
			.finally(() => {
				formatsLoading.value = false;
			});
	}

	return {
		music,
		insightsData,
		videoPreview,
		loadFailed,
		disconnected,
		opening,
		reopenVideo,
		tabResolved,
		isWatchPage,
		verificationState,
		activeTabId,
		activeVideoId,
		videoChanged,
		readingCaptions,
		video,
		captionsData,
		captionTracks,
		formatsRequested,
		formatsLoading,
		formatsError,
		extraFormats,
		requestSubtitles,
		requestFormats,
	};
}
