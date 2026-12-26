import { isSettingsKey } from "@/util/settingsStorage";
import { READ_CHANGELOG_VERSION_STORAGE_KEY } from "@/util/versionNotice";
import { initSettingsWindows } from "@/util/settingsWindow";
import { createMemoryService, isMemoryStorageKey, PartialImportError, type MemoryReply } from "@/memory";
import { createTelemetryService, TELEMETRY_SYNC_STORAGE_KEY, type TelemetrySetLevelResult } from "@/util/telemetry";

async function reloadAllYouTubeTabs() {
	const tabs = await browser.tabs.query({ url: "*://*.youtube.com/*", discarded: false });
	// Never reload an unrelated tab if the browser ignores the URL filter or masks the URL.
	return Promise.allSettled(
		tabs.flatMap(({ id, url }) =>
			id != null && /^https?:\/\/(?:[\w-]+\.)*youtube\.com(?::\d+)?\//i.test(url ?? "") ? [browser.tabs.reload(id)] : [],
		),
	);
}

export function initBackground() {
	const splitContext =
		browser.runtime.getManifest().incognito === "split"
			? Promise.resolve()
					.then(() => browser.extension?.isAllowedIncognitoAccess?.())
					.catch(() => undefined)
					.then((allowed) => (allowed === false ? undefined : browser.extension?.inIncognitoContext === true))
			: undefined;
	const memory = createMemoryService(browser.storage, splitContext);
	const telemetry = createTelemetryService({
		isIncognito: async () => (await splitContext) === true,
	});
	// Safari can route both storage events and tabs.sendMessage to a different content world.
	// Reply on the port opened by the actual isolated script. Never forward storage values.
	if (typeof __APP_BRANDING__ !== "undefined" && __APP_BRANDING__.isSafari) {
		browser.runtime.onConnect.addListener((port) => {
			if (port.name !== "settings") return;
			const notify = (changes: object, area: string) => {
				if (area === "sync" && Object.keys(changes).some(isSettingsKey)) port.postMessage("refresh");
			};
			browser.storage.onChanged.addListener(notify);
			port.onDisconnect.addListener(() => browser.storage.onChanged.removeListener(notify));
			port.postMessage("refresh");
		});
	}
	browser.storage.onChanged.addListener((changes, area) => {
		if (area === "sync" || Object.keys(changes).some(isMemoryStorageKey)) memory.invalidate(area);
		if (area === "sync" && TELEMETRY_SYNC_STORAGE_KEY in changes) {
			telemetry.handleConsentChanged(changes[TELEMETRY_SYNC_STORAGE_KEY].newValue);
		}
	});
	browser.permissions?.onRemoved?.addListener?.((permissions) => {
		telemetry.handlePermissionsRemoved(permissions as { data_collection?: string[] });
	});

	browser.runtime.onInstalled.addListener((details) => {
		switch (details.reason) {
			case "install":
				browser.tabs.create({ url: "popup.html?action=installed" }).catch(() => {});
				break;

			case "update":
				browser.storage.local.set({ waitUpdate: false }).catch(() => {});
				browser.storage.local
					.get(READ_CHANGELOG_VERSION_STORAGE_KEY)
					.then((result) => {
						if (typeof result[READ_CHANGELOG_VERSION_STORAGE_KEY] === "string" || !details.previousVersion) return;
						return browser.storage.local.set({ [READ_CHANGELOG_VERSION_STORAGE_KEY]: details.previousVersion });
					})
					.catch(() => {});

				browser.storage.local
					.get("needReloadTabs")
					.then((result) => {
						if (!result.needReloadTabs) return;

						browser.storage.local.set({ needReloadTabs: false }).catch(() => {});
						reloadAllYouTubeTabs();
					})
					.catch((e) => {
						console.error("Error getting needReloadTabs:", e);
					});
				break;
		}

		console.log(details);
	});

	browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
		const senderIncognito = sender?.tab?.incognito === true || message?.incognito === true;
		if (typeof message?.type === "string" && message.type.startsWith("telemetry:")) {
			const handle = async () => {
				switch (message.type) {
					case "telemetry:getState": {
						const snapshot = await telemetry.getSnapshot();
						return senderIncognito ? { ...snapshot, incognito: true } : snapshot;
					}
					case "telemetry:pageHeartbeat":
					case "telemetry:popupOpened": {
						if (senderIncognito) return false;
						return telemetry.maybeSendHeartbeat();
					}
					case "telemetry:setLevel": {
						if (senderIncognito) {
							const snapshot = await telemetry.getSnapshot();
							return {
								ok: false,
								error: "incognito",
								snapshot: { ...snapshot, incognito: true },
							} satisfies TelemetrySetLevelResult;
						}
						const level = message.level;
						if (level !== 0 && level !== 1 && level !== 2 && level !== "deleteId" && level !== "resetId") {
							return { ok: false, error: "invalid_level" } satisfies TelemetrySetLevelResult;
						}
						const snapshot = await telemetry.setLevel(level);
						return { ok: true, snapshot } satisfies TelemetrySetLevelResult;
					}
					case "telemetry:markMenuSeen":
						if (senderIncognito) {
							const snapshot = await telemetry.getSnapshot();
							return { ...snapshot, incognito: true };
						}
						return telemetry.markMenuSeen();
					case "telemetry:getPreview":
						return telemetry.getPreview(message.trigger, message.level);
					default:
						return null;
				}
			};
			handle().then(sendResponse, (error) => {
				console.error("Telemetry message failed:", message.type, error);
				if (message.type === "telemetry:setLevel") {
					sendResponse({
						ok: false,
						error: error instanceof Error ? error.message : String(error),
					} satisfies TelemetrySetLevelResult);
				} else {
					sendResponse(null);
				}
			});
			return true;
		}
		if (message?.type === "memoryRequest") {
			// Keep the response channel open even without Promise-listener support.
			memory.handle(message.request).then(
				(value) => {
					// Shared storage events don't identify the private window that wrote a setting.
					const request = message.request;
					if (
						!senderIncognito &&
						(sender?.tab?.incognito === false || message.incognito === false) &&
						(request.action === "patchSettings" || request.action === "import") &&
						request.settings &&
						Object.keys(request.settings).length
					) {
						telemetry.handleSettingsSaved();
					}
					sendResponse({ ok: true, value } satisfies MemoryReply);
				},
				(error) => {
					console.error("Memory request failed:", error);
					sendResponse({
						ok: false,
						error: error instanceof Error ? error.message : String(error),
						syncApplied: error instanceof PartialImportError,
					} satisfies MemoryReply);
				},
			);
			return true;
		}
		if (["getVideoSubtitleMemory", "setVideoSubtitleMemory"].includes(message?.type)) {
			if (typeof message.videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(message.videoId)) {
				sendResponse(null);
				return;
			}
			if (message.type === "setVideoSubtitleMemory" && typeof message.value !== "string") {
				sendResponse(false);
				return;
			}
			memory
				.handle(
					message.type === "getVideoSubtitleMemory"
						? { action: "get", area: "local", channelId: `video_${message.videoId}`, key: "l" }
						: {
								action: "set",
								area: "local",
								changes: [{ channelId: `video_${message.videoId}`, key: "l", value: message.value }],
							},
				)
				.then(sendResponse, (error) => {
					console.error("Video subtitle memory request failed:", error);
					sendResponse(message.type === "getVideoSubtitleMemory" ? null : false);
				});
			return true;
		}
		if (message?.type !== "reloadAllYouTubeTabs") return;
		reloadAllYouTubeTabs().then(
			() => sendResponse(true),
			(error) => {
				console.error("Failed to reload YouTube tabs:", error);
				sendResponse(false);
			},
		);
		return true;
	});

	browser.runtime.onUpdateAvailable?.addListener?.((details) => {
		browser.storage.local.set({ waitUpdate: details.version }).catch(() => {});
	});
	try {
		initSettingsWindows();
	} catch (error) {
		console.warn("Standalone settings unavailable:", error);
	}
}
