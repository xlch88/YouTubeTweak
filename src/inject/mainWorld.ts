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
const plugins = Object.assign(
	{},
	...Object.values(import.meta.glob<Record<string, { default: Function }>>("./plugins/*.{js,ts}", { eager: true })).map((m) => m.default),
) as Record<string, Plugin>;

if (music) {
	const supported = new Set([
		"comment.nickname",
		"comment.autoShowMore",
		"comment.autoTranslate",
		"comment.lineByLineTranslate",
		"comment.showManualTranslateButtonForSkippedLanguages",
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
	import.meta.glob("./plugins_before/*.{js,ts}", { eager: true }) as Record<string, { default: Function }>,
).map((m) => m.default);

const YouTubeTweakApp = {
	async init() {
		await this.waitBody();
		await config.init();
		this.initPlugins();
		this.initElementCatcher();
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

			const oldConfig = data.settings.oldValue;
			const newConfig = data.settings.newValue;
			let needsReload = false;

			for (const [key, value] of Object.entries(newConfig)) {
				if (oldConfig[key] !== value) {
					if (plugins[key]?.enable || plugins[key]?.disable) {
						try {
							plugins[key][value ? "enable" : "disable"]?.();
						} catch (e) {
							logger.error("plugin error:", e);
						}
						logger.log(`plugin status change:`, key, value);

						if (plugins[key]?.options?.reloadOnToggle) {
							logger.info("plugin status change. need to reload page !!!");
							needsReload = true;
						}
					}
				}
			}

			Object.entries(plugins).map((p) => {
				try {
					const pluginNewStatus = p[0];
					const plugin = p[1];

					if (plugin.configUpdate && plugin.configUpdate(oldConfig, newConfig)) {
						pluginNewStatus ? plugin.enable?.() : plugin.disable?.();
						logger.log(`plugin config update:`, p);
					}
				} catch (e) {
					logger.error("plugin error:", e);
				}
			});

			if (needsReload) showReloadNotice("reloadOnToggle");
		};
	},
	initElementCatcher() {
		setInterval(() => {
			// catch comments
			let queryComments;
			if ((queryComments = document.querySelectorAll(music ? "ytmusic-comments" : "ytd-comments"))) {
				for (const commentEl of queryComments as NodeListOf<HTMLDivElement>) {
					if (commentEl.getAttribute("yttweak") === "hooked") continue;
					commentEl.setAttribute("yttweak", "hooked");

					let commentUpdateListener: Record<string, (mutations: MutationRecord[]) => void> = {};
					const commentWatcher = new MutationObserver((mutations) => {
						Object.values(commentUpdateListener).forEach((v) => v(mutations));
					});
					commentWatcher.observe(commentEl, {
						subtree: true,
						childList: true,
					});
					logger.debug("new comment:", commentEl);

					const commentParentWatcher = new MutationObserver((mutations) => {
						if (!document.body.contains(commentEl)) {
							logger.debug("comment removed:", commentEl);
							commentWatcher.disconnect();
							commentEl.removeAttribute("yttweak");
							commentParentWatcher.disconnect();
							commentUpdateListener = {};
						}
					});
					commentParentWatcher.observe(commentEl.parentElement as Node, {
						subtree: false,
						childList: true,
					});

					Object.entries(plugins).map((p) => {
						try {
							p[1].initComments?.(commentEl, (func) => {
								commentUpdateListener[p[0]] = func;
							});
						} catch (e) {
							logger.error("plugin error:", e);
						}
					});
				}
			}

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
			// catch video player
			let player: typeof videoPlayer.player, controls: typeof videoPlayer.controls, videoStream: typeof videoPlayer.videoStream;
			const shorts = location.hostname === "www.youtube.com" && location.pathname.startsWith("/shorts/");
			if (shorts || shortsPlayer.player) syncShorts(shorts);
			if (!shorts && (player = document.querySelector("ytd-player #movie_player")) && player.getAttribute("yttweak") !== "hooked") {
				if ((controls = player.querySelector(".ytp-left-controls"))) {
					controls = controls.parentElement as HTMLDivElement;

					if ((videoStream = player.querySelector(".video-stream"))) {
						player.isHookedYouTubeTweak = true;
						player.setAttribute("yttweak", "hooked");

						videoPlayer.player = player;
						videoPlayer.controls = controls;
						videoPlayer.videoStream = videoStream;

						function onVideoSrcChange(oldValue: string | null, newValue: string) {
							if (shortsPlayer.player || videoStream !== videoPlayer.videoStream) return;
							metadata.video = null;
							metadata.videoNext = null;
							if (new URL(window.location.href).pathname === "/watch") {
								try {
									metadata.video = videoPlayer.player?.getPlayerResponse?.() || null;
								} catch (error) {
									logger.warn("Unable to read player response:", error);
								}
								try {
									metadata.videoNext = videoPlayer.player?.getWatchNextResponse?.() || null;
								} catch (error) {
									logger.warn("Unable to read watch next response:", error);
								}
							}

							logger.debug("video src changed", {
								oldValue,
								newValue,
							});
							for (const [name, plugin] of Object.entries(plugins)) {
								try {
									Promise.resolve(plugin.videoSrcChange?.(oldValue, newValue)).catch((error) =>
										logger.error("Plugin video source change failed:", name, error),
									);
								} catch (error) {
									logger.error("Plugin video source change failed:", name, error);
								}
							}
						}

						let observer = new MutationObserver((mutationList) => {
							mutationList.forEach((mutation) => {
								if (mutation.type !== "attributes" || mutation.attributeName !== "src") return;

								const handler = () => {
									videoStream?.removeEventListener("canplay", handler);
									onVideoSrcChange(
										mutation.oldValue as string,
										(mutation.target as HTMLVideoElement).getAttribute("src") as string,
									);
								};
								videoStream?.addEventListener("canplay", handler, { once: true });
							});
						});
						observer.observe(videoPlayer.videoStream, { attributes: true, attributeOldValue: true, attributeFilter: ["src"] });

						for (const [name, plugin] of Object.entries(plugins)) {
							try {
								Promise.resolve(plugin.initPlayer?.()).catch((error) =>
									logger.error("Plugin player init failed:", name, error),
								);
							} catch (error) {
								logger.error("Plugin player init failed:", name, error);
							}
						}
						onVideoSrcChange(null, videoStream.src);
					}
				}
			}

			syncPitch(activePlayer.player, activePlayer.videoStream, metadata.video);

			// catch watch metadata
			const watchMetadata = document.querySelector<HTMLElement>('ytd-watch-metadata:not([yttweak="hooked"])');
			if (watchMetadata) {
				watchMetadata.setAttribute("yttweak", "hooked");

				const watchMetadataUpdateListeners: Record<string, (mutations: MutationRecord[]) => void> = {};
				new MutationObserver((mutations) => {
					Object.values(watchMetadataUpdateListeners).forEach((listener) => listener(mutations));
				}).observe(watchMetadata, {
					subtree: true,
					childList: true,
					characterData: true,
				});

				Object.entries(plugins).forEach(([pluginName, plugin]) => {
					try {
						plugin.initWatchMetadata?.(watchMetadata, (listener) => {
							watchMetadataUpdateListeners[pluginName] = listener;
						});
					} catch (e) {
						logger.error("plugin error:", e);
					}
				});
			}
		}, 300);
	},
};

export default async function mainWorld() {
	if (music) {
		wirelessRedstone.init("main");
		initMusicInsights();
		await YouTubeTweakApp.init();
		window.__YT_TWEAK__ = { WORLD: "main", plugins };
		return;
	}
	if (["www.youtube.com", "m.youtube.com"].includes(location.host)) {
		for (const init of pluginsDocumentStart) init();

		let fetchHookerIsEnabled = false;
		let xmlHttpRequestHookerIsEnabled = false;
		if (localStorage.getItem("YTTweak-EnableFetchHooker")) {
			fetchHookerIsEnabled = true;
			fetchHooker.init();
		}
		if (localStorage.getItem("YTTweak-EnableXMLHttpRequestHooker")) {
			xmlHttpRequestHookerIsEnabled = true;
			xmlHttpRequestHooker.init();
		}

		wirelessRedstone.init("main");
		initWatchInsights();
		await YouTubeTweakApp.init();

		if (Object.keys(fetchHooker.hooks).length > 0) {
			if (!fetchHookerIsEnabled) {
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
			if (fetchHookerIsEnabled) {
				logger.warn("fetchHooker is enabled, but has no hooks!");
				localStorage.removeItem("YTTweak-EnableFetchHooker");
				debugger;
				location.reload();
			}
		}

		if (Object.keys(xmlHttpRequestHooker.hooks).length > 0) {
			if (!xmlHttpRequestHookerIsEnabled) {
				logger.warn("xmlHttpRequestHooker is not enabled, but has hooks! Enable it now.");
				localStorage.setItem("YTTweak-EnableXMLHttpRequestHooker", "1");
				debugger;
				location.reload();
				return;
			}
		} else {
			if (xmlHttpRequestHookerIsEnabled) {
				logger.warn("xmlHttpRequestHooker is enabled, but has no hooks!");
				localStorage.removeItem("YTTweak-EnableXMLHttpRequestHooker");
				debugger;
				location.reload();
				return;
			}
		}

		window.__YT_TWEAK__ = {
			WORLD: "main",
			plugins,
			videoPlayer,
			metadata,
			youtubeiAPIv1,
			fetchHookerIsEnabled: fetchHookerIsEnabled,
			xmlHttpRequestHookerIsEnabled: xmlHttpRequestHookerIsEnabled,
		};

		logger.debug(window.__YT_TWEAK__);
	}
}
