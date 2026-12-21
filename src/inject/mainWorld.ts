import { syncPitch } from "./util/pitch";
import { syncMusicPlayer } from "./util/musicPlayer";
import { initMusicInsights } from "./util/musicInsights";
import { initWatchInsights } from "./util/watchInsights";
import config from "./config";
import logger from "../logger";
import { youtubeiAPIv1 } from "./util/youtubei";
import wirelessRedstone from "./wirelessRedstone";
import "./style.scss";
import { syncShorts } from "./util/shorts";
import fetchHooker from "./fetchHooker";
import { activePlayer, metadata, shortsPlayer, videoPlayer } from "./shared/player";
import { trackWatchPlayer } from "./shared/watchPlayer";
import { trackPluginElements, updatePlugins } from "./shared/plugins";
import type { Plugin } from "./types";
import xmlHttpRequestHooker from "./xmlHttpRequestHooker";
import { showReloadNotice } from "./util/reloadNotice";

declare global {
	interface Window {
		__YT_TWEAK__?: {
			WORLD: string;
			plugins?: Record<string, Plugin>;
			videoPlayer?: typeof videoPlayer;
			metadata?: typeof metadata;
			youtubeiAPIv1?: typeof youtubeiAPIv1;
			fetchHookerIsEnabled?: boolean;
			xmlHttpRequestHookerIsEnabled?: boolean;
		};
	}
}

const music = location.hostname === "music.youtube.com";
const plugins: Record<string, Plugin> = {};
for (const module of Object.values(import.meta.glob<{ default: Record<string, Plugin> }>("./plugins/*.{js,ts}", { eager: true }))) {
	for (const [name, plugin] of Object.entries(module.default)) {
		if (Object.hasOwn(plugins, name)) throw new Error("Duplicate plugin: " + name);
		plugins[name] = plugin;
	}
}

if (music) {
	const supported = new Set([
		"comment.nickname",
		"comment.autoShowMore",
		"comment.autoTranslate",
		"comment.blockedUsers",
		"other.filters.enable",
		"other.filters.items",
		"other.customCss.music",
		"translate.enable.videoTitle",
		"translate.enable.videoListTitle",
		"translate.enable.lyrics",
	]);
	for (const key of Object.keys(plugins)) if (!supported.has(key)) delete plugins[key];
}

const pluginsDocumentStart = Object.values(
	import.meta.glob("./plugins_before/*.{js,ts}", { eager: true }) as Record<string, { default: () => void }>,
).map((m) => m.default);

const YouTubeTweakApp = {
	async init() {
		await this.waitBody();
		try {
			await config.init();
		} catch (error) {
			logger.error("Configuration unavailable", error);
			showReloadNotice("unavailable");
			return false;
		}
		this.initPlugins();
		this.initElementCatcher();
		return true;
	},
	waitBody() {
		if (document.body) return Promise.resolve();

		return new Promise((resolve) => {
			const observer = new MutationObserver(() => {
				if (document.body) {
					observer.disconnect();
					resolve(undefined);
				}
			});

			observer.observe(document.documentElement, { childList: true });
		});
	},
	initPlugins() {
		for (const [pluginName, plugin] of Object.entries(plugins)) {
			if (plugin.setup) {
				logger.info(`plugin init:`, pluginName);
				try {
					plugin.setup();
				} catch (e) {
					logger.error("plugin error:", e);
				}
			}
		}
		for (const [key, value] of Object.entries(config.getAll())) {
			if (value && plugins[key]?.enable) {
				logger.info(`plugin enable:`, key);

				try {
					plugins[key]?.enable();
				} catch (e) {
					logger.error("plugin error:", e);
				}
			}
		}

		config.onUpdate = (data) => {
			if (!data.settings) return;

			if (updatePlugins(plugins, data.settings.oldValue, data.settings.newValue)) showReloadNotice("reloadOnToggle");
		};
	},
	initElementCatcher() {
		const syncWatch = music ? null : trackWatchPlayer(plugins);
		const syncComments = trackPluginElements(plugins, music ? "ytmusic-comments" : "ytd-comments", "initComments");
		const syncGuide =
			!music && config.get("rollback.sidebar")
				? trackPluginElements(plugins, "ytd-guide-renderer, ytd-mini-guide-renderer", "initGuide")
				: null;
		const syncMetadata = music ? null : trackPluginElements(plugins, "ytd-watch-metadata", "initWatchMetadata");
		setInterval(() => {
			syncComments();
			if (music) {
				syncMusicPlayer();
				const page = document.querySelector<
					HTMLElement & {
						polymerController?: { tabs?: { tabRenderer?: { content?: { sectionListRenderer?: { targetId?: string } } } }[] };
					}
				>("ytmusic-player-page");
				const tabs = page?.querySelectorAll<HTMLElement>("tp-yt-paper-tab.tab-header");
				if (!tabs) return;
				const data = page?.polymerController?.tabs;
				tabs.forEach((tab, index) => {
					const hide = config.get("comment.hideMusic") && !!data?.[index]?.tabRenderer?.content?.sectionListRenderer?.targetId;
					if (hide && tab.getAttribute("aria-selected") === "true") tabs[0]?.click();
					tab.classList.toggle("yttweak-hide-comments", hide);
				});
				return;
			}
			const shorts = location.hostname === "www.youtube.com" && location.pathname.startsWith("/shorts/");
			if (shorts || shortsPlayer.player) syncShorts(shorts);
			syncWatch?.();
			syncPitch(activePlayer.player, activePlayer.videoStream, metadata.video);

			syncGuide?.();
			syncMetadata?.();
		}, 300);
	},
};

export default async function mainWorld() {
	if (music) {
		wirelessRedstone.init("main");
		// Run before Music's unload handler, but read the live setting only on navigation.
		window.addEventListener(
			"beforeunload",
			(event) => {
				if (config.get("music.disableLeavePrompt")) event.stopImmediatePropagation();
			},
			true,
		);
		initMusicInsights();
		if (!(await YouTubeTweakApp.init())) return;
		window.__YT_TWEAK__ = { WORLD: "main", plugins };
		return;
	}
	if (["www.youtube.com", "m.youtube.com"].includes(location.host)) {
		for (const init of pluginsDocumentStart) init();

		const fetchAtDocumentStart = !!localStorage.getItem("YTTweak-EnableFetchHooker");
		if (fetchAtDocumentStart) fetchHooker.init();
		if (localStorage.getItem("YTTweak-EnableXMLHttpRequestHooker")) {
			xmlHttpRequestHooker.init();
		}

		wirelessRedstone.init("main");
		initWatchInsights();
		if (!(await YouTubeTweakApp.init())) return;

		if (Object.keys(fetchHooker.hooks).length > 0) {
			if (!fetchAtDocumentStart) {
				logger.warn("fetchHooker is not enabled, but has hooks! Enable it now.");
				localStorage.setItem("YTTweak-EnableFetchHooker", "1");
				debugger;
				location.reload();
				return;
			}

			fetchHooker.addHook("playerMetadata", {
				match: "/youtubei/v1/player",
				mutator: false,
				handler(data: any) {
					const url = new URL(window.location.href);
					if (url.pathname === "/watch" && typeof data?.videoDetails === "object") {
						if (url.searchParams.get("v") === data.videoDetails.videoId) {
							metadata.video = data;
							logger.debug("Get video metadata:", data);
						}
					}
				},
			});
			fetchHooker.addHook("playerMetadataNext", {
				match: "/youtubei/v1/next",
				mutator: false,
				handler(data: any) {
					const url = new URL(window.location.href);
					if (url.pathname === "/watch" && typeof data?.currentVideoEndpoint === "object") {
						if (url.searchParams.get("v") === data.currentVideoEndpoint?.watchEndpoint?.videoId) {
							metadata.videoNext = data;
							logger.debug("Get video next metadata:", data);
						}
					}
				},
			});
		} else {
			if (fetchAtDocumentStart) {
				logger.warn("fetchHooker is enabled, but has no hooks!");
				localStorage.removeItem("YTTweak-EnableFetchHooker");
				debugger;
				location.reload();
			}
		}

		if (!Object.keys(xmlHttpRequestHooker.hooks).length) localStorage.removeItem("YTTweak-EnableXMLHttpRequestHooker");

		window.__YT_TWEAK__ = {
			WORLD: "main",
			plugins,
			videoPlayer,
			metadata,
			youtubeiAPIv1,
			get fetchHookerIsEnabled() {
				return fetchHooker.initializedWindow === window;
			},
			get xmlHttpRequestHookerIsEnabled() {
				return Boolean((window as any).__HookedXHRInstalled);
			},
		};

		logger.debug(window.__YT_TWEAK__);
	}
}
