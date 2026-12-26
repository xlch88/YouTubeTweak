import { i18n } from "./i18n";
import { buttonSettings } from "../util/functionButtons";
import { isMemoryReply, type MemoryRequest, type MemoryReply } from "@/memory";
import { watchSettings } from "@/util/settingsStorage";
import { watchVideoId } from "../util/watchVideoId";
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
	async function refreshSettings() {
		try {
			await (await config).refresh();
		} catch (error) {
			logger.error("Failed to refresh settings:", error);
		}
	}
	if (__APP_BRANDING__.isSafari && browser.runtime.connect) {
		let port: chrome.runtime.Port | undefined;
		let retry: number | undefined;
		function connect() {
			try {
				port = browser.runtime.connect({ name: "settings" });
				port.onMessage.addListener(refreshSettings);
				port.onDisconnect.addListener(() => {
					if (port) retry = window.setTimeout(connect, 1000);
				});
			} catch (error) {
				logger.warn("Settings connection unavailable:", error);
			}
		}
		connect();
		window.addEventListener("pagehide", () => {
			window.clearTimeout(retry);
			const previous = port;
			port = undefined;
			previous?.disconnect();
		});
		window.addEventListener("pageshow", (event) => {
			if (event.persisted) connect();
		});
	}
	const messages = { ...i18n };
	for (const key of Object.keys(messages) as (keyof typeof messages)[]) {
		try {
			const value =
				key === "reload_notice_chrome_api_offline"
					? browser.i18n.getMessage(key, __APP_BRANDING__.displayName)
					: browser.i18n.getMessage(key);
			if (value?.trim()) messages[key] = value;
		} catch (error) {
			logger.warn("Using fallback translation for", key, error);
		}
	}

	let pending: HTMLScriptElement | undefined;
	Object.assign(wirelessRedstone.handlers, {
		async trackLoudness(data: { key: string; lufs?: number }, reply: (value: number | null) => void) {
			const id = watchVideoId(location.href);
			if (!id || typeof data?.key !== "string" || !data.key.startsWith(id + ":") || data.key.length > 160) return reply(null);
			// Bound local storage to 64 buckets of 16 tracks. Never expose other videos to the page.
			const bucket = "trackLoudness.v1." + id[0];
			try {
				const stored = (await browser.storage.local.get(bucket))[bucket];
				const entries = new Map<string, number>(Array.isArray(stored) ? stored : []);
				if (data.lufs === undefined) return reply(entries.get(data.key) ?? null);
				if (!Number.isFinite(data.lufs) || data.lufs < -70 || data.lufs > 12) return reply(null);
				entries.delete(data.key);
				entries.set(data.key, data.lufs);
				await browser.storage.local.set({ [bucket]: [...entries].slice(-16) });
			} catch (error) {
				logger.warn("Track loudness cache unavailable:", error);
				reply(null);
			}
		},
		async loadMetronome(request: string | null) {
			if (window !== window.top || location.hostname !== "www.youtube.com") return;
			pending?.remove();
			pending = undefined;
			if (typeof request !== "string" || !request || location.pathname !== "/watch") return;
			let script: HTMLScriptElement | undefined;
			function finish(error?: unknown) {
				if (pending !== script) return;
				pending = undefined;
				script?.remove();
				if (error !== undefined) {
					document.dispatchEvent(new Event("yttweak-metronome-" + request));
					logger.warn("Failed to load metronome script", error);
				}
			}
			try {
				script = document.createElement("script");
				pending = script;
				const { settings } = await config;
				if (pending !== script) return;
				if (!settings["other.widgets.metronome"] || location.pathname !== "/watch") return finish();
				const labels: Record<string, string> = {};
				for (const key of __METRONOME_KEYS__) {
					try {
						const value = browser.i18n.getMessage(key);
						if (value?.trim()) labels[key] = value;
					} catch (error) {
						logger.warn("Using fallback translation for", key, error);
					}
				}
				if (__PRELOAD_METRONOME__) {
					document.dispatchEvent(new CustomEvent("yttweak-load-metronome", { detail: JSON.stringify({ request, labels }) }));
					return finish();
				}
				script.src = browser.runtime.getURL("/metronome.js");
				script.dataset.request = request;
				script.dataset.messages = JSON.stringify(labels);
				script.onload = () => finish();
				script.onerror = (event) => finish(event);
				document.head.append(script);
			} catch (error) {
				finish(error ?? "Script injection failed");
			}
		},
		async memoryRequest(request: MemoryRequest, reply: (result: MemoryReply) => void) {
			try {
				if (!["get", "set", "delete"].includes(request?.action)) throw new Error("Invalid page memory operation");
				const result: unknown = await browser.runtime.sendMessage({ type: "memoryRequest", request });
				if (!isMemoryReply(result))
					throw new Error("Missing or invalid memory response from background; reload the extension and YouTube page.");
				if (!result.ok) console.error("[YTTweak] Memory request failed:", request.action, result.error);
				reply(result);
			} catch (error) {
				console.error("[YTTweak] Memory request failed:", request?.action, error);
				reply({
					ok: false,
					error: error instanceof Error ? error.message : String(error),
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
			reply({
				settings,
				...(keys?.includes("memory") && { memory }),
				...(keys?.includes("messages") && { messages, uiLanguage: browser.i18n.getUILanguage?.() }),
			});
		},
		async openSettings(data: { tab: string; panel: string }, reply: (result: boolean) => void) {
			if (!data || !navigator.userActivation?.isActive || window !== window.top) return reply(false);
			reply(await browser.runtime.sendMessage({ type: "openSettings", tab: data.tab, panel: data.panel }).catch(() => false));
		},
		async setConfig(data: { settings: unknown }, reply: (result: boolean) => void) {
			try {
				const result = await browser.runtime.sendMessage({
					type: "memoryRequest",
					incognito: isExtensionIncognito(),
					request: { action: "patchSettings", settings: data.settings },
				});
				if (!isMemoryReply(result) || !result.ok || result.value !== true) throw new Error(result?.error || "Settings save failed");
				if (__APP_BRANDING__.isSafari) await refreshSettings();
				reply(true);
			} catch (error) {
				logger.error("Failed to set config:", error);
				reply(false);
			}
		},
		reloadAllYouTubeTabs() {
			browser.runtime.sendMessage({ type: "reloadAllYouTubeTabs" }).catch((e) => {
				logger.error("Failed to reload all YouTube tabs:", e);
			});
		},
	});
	if (window === window.top) {
		window.addEventListener(
			"contextmenu",
			(event) => {
				if (!event.isTrusted || !(event.target instanceof Element)) return;
				const route = buttonSettings(event.target);
				if (!route) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				browser.runtime
					.sendMessage({ type: "openSettings", ...route })
					.catch((error) => logger.error("Failed to open settings:", error));
			},
			true,
		);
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
