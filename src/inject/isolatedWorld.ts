import { isMemoryReply, type MemoryRequest, type MemoryReply } from "@/memory";
import { watchSettings } from "@/util/settingsStorage";
import { TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS, isExtensionIncognito } from "@/util/telemetry";
import { createLogger } from "../logger";
import wirelessRedstone from "./wirelessRedstone";

const logger = createLogger("IsolatedWorld");

function initTelemetryPageHeartbeat() {
	if (
		window !== window.top ||
		isExtensionIncognito() ||
		typeof browser?.runtime?.sendMessage !== "function" ||
		typeof window.setInterval !== "function"
	) {
		return;
	}

	let lastPingAt = 0;
	let timer: number | undefined;

	const stop = () => {
		if (timer !== undefined) {
			window.clearInterval(timer);
			timer = undefined;
		}
		if (typeof document !== "undefined") {
			document.removeEventListener("visibilitychange", onVisible);
		}
		window.removeEventListener?.("pagehide", stop);
	};

	const ping = () => {
		if (!browser?.runtime?.id) {
			stop();
			return;
		}
		lastPingAt = Date.now();
		void browser.runtime.sendMessage({ type: "telemetry:pageHeartbeat", incognito: false }).catch(() => {});
	};

	const onTimer = () => {
		if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
		ping();
	};

	const onVisible = () => {
		if (document.visibilityState === "visible" && Date.now() - lastPingAt >= TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS) {
			ping();
		}
	};

	ping();
	timer = window.setInterval(onTimer, TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS);
	if (typeof document !== "undefined") {
		document.addEventListener("visibilitychange", onVisible);
	}
	window.addEventListener?.("pagehide", stop, { once: true });
}

export default function isolatedWorld() {
	if (!["www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(location.host)) return;

	logger.log("Initializing isolated world...");

	wirelessRedstone.init("isolated");
	const config = watchSettings(
		(newValue) => wirelessRedstone.send("configUpdate", { settings: { newValue } }),
		(error) => logger.error("Failed to load settings, retrying:", error),
	);
	const reloadNoticeMessages = {
		chromeApiOffline: browser.i18n.getMessage("reload_notice_chrome_api_offline", __APP_BRANDING__.compactName),
		reloadOnToggle: browser.i18n.getMessage("reload_notice_on_toggle"),
		reloadCurrentPage: browser.i18n.getMessage("reload_notice_current_page"),
		reloadAllYouTubePages: browser.i18n.getMessage("reload_notice_all_youtube_pages"),
	};

	Object.assign(wirelessRedstone.handlers, {
		async memoryRequest(request: MemoryRequest, reply: (result: MemoryReply) => void) {
			try {
				if (!["get", "set", "delete"].includes(request?.action)) throw new Error("Invalid page memory operation");
				const result: unknown = await browser.runtime.sendMessage({ type: "memoryRequest", request });
				if (!isMemoryReply(result))
					throw new Error("Missing or invalid memory response from background; reload the extension and YouTube page.");
				if (!result.ok) {
					console.error("[YTTweak] Memory request failed:", request.action, result.error);
					result.message = browser.i18n.getMessage(
						/quota/i.test(result.error) ? "memory_notice_quota" : "memory_notice_save_failed",
					);
				}
				reply(result);
			} catch (error) {
				console.error("[YTTweak] Memory request failed:", request?.action, error);
				reply({
					ok: false,
					error: error instanceof Error ? error.message : String(error),
					message: browser.i18n.getMessage("memory_notice_save_failed"),
				});
			}
		},
		getVideoSubtitleMemory(videoId: string, reply: (result: string | null) => void) {
			browser.runtime
				.sendMessage({ type: "getVideoSubtitleMemory", videoId })
				.then(reply)
				.catch((error) => {
					logger.error("Failed to read video subtitle memory:", error);
					reply(null);
				});
		},
		setVideoSubtitleMemory(data: { videoId: string; value: string }, reply: (result: boolean) => void) {
			browser.runtime
				.sendMessage({ type: "setVideoSubtitleMemory", videoId: data.videoId, value: data.value })
				.then(reply)
				.catch((error) => {
					logger.error("Failed to save video subtitle memory:", error);
					reply(false);
				});
		},
		async getConfig(keys: string[], reply: (result: Record<string, unknown>) => void) {
			const { settings, memory } = await config;
			reply(
				keys?.includes("memory")
					? {
							settings,
							memory,
							filterReveal: browser.i18n.getMessage("filter_reveal"),
							translateLyrics: browser.i18n.getMessage("translate_lyrics"),
							retryTranslation: browser.i18n.getMessage("retry_translation"),
							musicSpeed: browser.i18n.getMessage("music_speed"),
							musicGain: browser.i18n.getMessage("music_gain"),
							pitchLabel: browser.i18n.getMessage("pitch_label"),
							metronome: {
								name: browser.i18n.getMessage("metronome_name"),
								auto: browser.i18n.getMessage("metronome_auto"),
								meter: browser.i18n.getMessage("metronome_meter"),
								division: browser.i18n.getMessage("metronome_division"),
								first: browser.i18n.getMessage("metronome_first"),
								volume: browser.i18n.getMessage("metronome_volume"),
								preview: browser.i18n.getMessage("metronome_preview"),
								mute: browser.i18n.getMessage("metronome_mute"),
								disable: browser.i18n.getMessage("metronome_disable"),
								listening: browser.i18n.getMessage("metronome_listening"),
								waiting: browser.i18n.getMessage("metronome_waiting"),
								speed: browser.i18n.getMessage("metronome_speed"),
							},
						}
					: { settings },
			);
		},
		async setConfig(data: { settings: unknown }, reply: (result: boolean) => void) {
			try {
				const result = await browser.runtime.sendMessage({
					type: "memoryRequest",
					incognito: isExtensionIncognito(),
					request: { action: "patchSettings", settings: data.settings },
				});
				if (!isMemoryReply(result) || !result.ok || result.value !== true) throw new Error(result?.error || "Settings save failed");
				reply(true);
			} catch (error) {
				logger.error("Failed to set config:", error);
				reply(false);
			}
		},
		getReloadNoticeMessages(type: "chromeApiOffline" | "reloadOnToggle", reply: (result: Record<string, string>) => void) {
			reply({
				message: reloadNoticeMessages[type],
				reloadCurrentPage: reloadNoticeMessages.reloadCurrentPage,
				reloadAllYouTubePages: reloadNoticeMessages.reloadAllYouTubePages,
			});
		},
		reloadAllYouTubeTabs() {
			browser.runtime.sendMessage({ type: "reloadAllYouTubeTabs" }).catch((e) => {
				logger.error("Failed to reload all YouTube tabs:", e);
			});
		},
	});
	if (window === window.top) {
		initTelemetryPageHeartbeat();
		browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
			// Recovery must also work if the page's experiment bootstrap failed.
			if (message?.action === "resetExperimentFlags" && message.origin === location.origin) {
				try {
					localStorage.removeItem("YTTweak-ExperimentFlags");
					sendResponse(true);
				} catch {
					sendResponse(false);
				}
				return;
			}
			if (
				![
					"getExperimentFlags",
					"getAnonymousExperimentFlags",
					"saveExperimentFlags",
					"getInsightsData",
					"getInsightsLyrics",
					"getInsightsCaptions",
					"exportSubtitles",
					"getInsightsVerificationData",
					"getInsightsRegionsData",
					"getInsightsFormats",
					"getInsightsLanguageVersion",
				].includes(message?.action)
			)
				return;

			const timeout = window.setTimeout(
				() => {
					if (callbackId) delete wirelessRedstone.callbackStack[callbackId];
					sendResponse({ error: "main-world-timeout" });
				},
				message.action === "getExperimentFlags" || message.action === "saveExperimentFlags" ? 2000 : 15000,
			);
			const callbackId = wirelessRedstone.send(
				message.action,
				message.action === "saveExperimentFlags" ||
					message.action === "getAnonymousExperimentFlags" ||
					message.action === "getInsightsLyrics" ||
					message.action === "getInsightsData" ||
					message.action === "exportSubtitles"
					? message.payload
					: message.action === "getInsightsLanguageVersion"
						? { videoId: message.payload?.videoId, language: message.payload?.language }
						: null,
				(data) => {
					window.clearTimeout(timeout);
					sendResponse(data);
				},
			);
			return true;
		});
	}

	let chromeApiStatusChecker: number | undefined;
	Object.assign(wirelessRedstone.handlers, {
		enableChromeApiStatusChecker(isEnable: boolean) {
			window.clearInterval(chromeApiStatusChecker);
			chromeApiStatusChecker = undefined;
			if (!isEnable) return;

			chromeApiStatusChecker = window.setInterval(() => {
				if (browser?.runtime?.id) return;
				wirelessRedstone.send("chromeApiOffline", true);
				window.clearInterval(chromeApiStatusChecker);
				chromeApiStatusChecker = undefined;
			}, 1000);
		},
	});

	window.__YT_TWEAK__ = {
		WORLD: "isolated",
	};
}
