import { rememberSubtitleLanguage, selectPreferredSubtitle } from "./player-subtitle-language";
import { watchVideoId } from "@/util/watchVideoId";
import memory from "../memory";
import type { MemoryChange } from "@/memory";
import config from "../config";
import type { Plugin } from "../types";
import { activePlayer, shortsPlayer } from "../shared/player";
import { bodyClass, getChannelId } from "../util/helper";

let restoreTimer: number | undefined;
let revision = 0;

async function restoreSubtitleStatus() {
	const player = activePlayer.player;
	const videoId = watchVideoId(location.href);
	const currentRevision = revision;
	const video = activePlayer.videoStream;
	const pending = shortsPlayer.pending;
	if (!player || !videoId || player.getVideoData?.()?.video_id !== videoId) return;
	const channelId = getChannelId();
	const globalStatus = config.get("player.settings.saveSubtitleStatus") ? await memory.get("", "c") : null;
	const channelStatus = config.get("player.settings.saveSubtitleStatusByChannel") && channelId ? await memory.get(channelId, "c") : null;
	if (
		currentRevision !== revision ||
		activePlayer.videoStream !== video ||
		pending !== shortsPlayer.pending ||
		(pending && channelId && getChannelId() !== channelId) ||
		activePlayer.player !== player ||
		watchVideoId(location.href) !== videoId ||
		player.getVideoData?.()?.video_id !== videoId
	)
		return;
	const status = channelStatus ?? globalStatus;
	if (status === "1" && !player.isSubtitlesOn()) {
		player.toggleSubtitlesOn();
		if (player.id === "shorts-player") selectPreferredSubtitle(true);
	}
	if (status === "0" && player.isSubtitlesOn()) player.toggleSubtitles();
}

export function scheduleSubtitleRestore() {
	window.clearTimeout(restoreTimer);
	revision++;
	const video = activePlayer.videoStream;
	const id = watchVideoId(location.href);
	restoreTimer = window.setTimeout(() => {
		if (video === activePlayer.videoStream && id === watchVideoId(location.href)) void restoreSubtitleStatus();
	}, 300);
}

function persistSubtitleStatus(isOn: boolean, manualTrack = false) {
	if (shortsPlayer.pending) shortsPlayer.pending.subtitles = false;
	if (isOn && !manualTrack && activePlayer.player?.id === "shorts-player") selectPreferredSubtitle(true);
	const channelId = getChannelId();
	const changes: MemoryChange[] = [];
	if (config.get("player.settings.saveSubtitleStatusByChannel") && channelId)
		changes.push({ channelId, key: "c", value: isOn ? "1" : "0" });
	if (config.get("player.settings.saveSubtitleStatus")) changes.push({ channelId: "", key: "c", value: isOn ? "1" : "0" });
	if (changes.length) void memory.setMany(changes);
}

export function toggleSubtitlesWithMemory() {
	const player = activePlayer.player;
	if (!player || (player.id === "shorts-player" && player.getVideoData?.()?.video_id !== watchVideoId(location.href))) return null;
	const wasOn = Boolean(player.isSubtitlesOn?.());
	window.clearTimeout(restoreTimer);
	revision++;
	if (wasOn) player.toggleSubtitles?.();
	else player.toggleSubtitlesOn?.();
	const isOn = Boolean(player.isSubtitlesOn?.());
	if (isOn !== wasOn && !player.classList.contains("ad-showing")) {
		persistSubtitleStatus(isOn);
	}
	return isOn;
}

function rememberSubtitleToggle(event: Event, manualTrack = false) {
	if (!event.isTrusted) return;
	const player = activePlayer.player;
	const videoId = watchVideoId(location.href);
	if (!player || !videoId || player.getVideoData?.()?.video_id !== videoId || player.classList.contains("ad-showing")) return;
	const wasOn = player.isSubtitlesOn();
	window.clearTimeout(restoreTimer);
	revision++;
	window.setTimeout(() => {
		if (activePlayer.player !== player || watchVideoId(location.href) !== videoId || player.getVideoData?.()?.video_id !== videoId)
			return;
		const isOn = player.isSubtitlesOn();
		if (wasOn === isOn) {
			// Some Shorts layouts have no native C binding.
			if (event.type === "keydown" && player.id === "shorts-player") toggleSubtitlesWithMemory();
			return;
		}
		persistSubtitleStatus(isOn, manualTrack);
	}, 0);
}

export default {
	"player.settings.shortsCaptionsBottom": bodyClass("yttweak-shorts-captions-bottom"),
	"player.settings.saveSubtitleStatusByChannel": {
		setup() {
			document.addEventListener("yt-navigate-start", () => {
				window.clearTimeout(restoreTimer);
				revision++;
			});
			document.addEventListener(
				"keydown",
				(event) => {
					if (event.key.toLowerCase() !== "c" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
					if (
						!(event.target instanceof Element) ||
						event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")
					)
						return;
					rememberSubtitleToggle(event);
				},
				true,
			);
			document.addEventListener(
				"click",
				(event) => {
					if (!event.isTrusted || !(event.target instanceof Element)) return;
					if (activePlayer.player?.id === "shorts-player") {
						const item = event.target.closest<HTMLElement & { data?: { entitySelectorType?: string } }>(
							".ytListItemViewModelLayoutWrapper",
						);
						if (
							item?.data?.entitySelectorType === "LIST_ITEM_VIEW_MODEL_ENTITY_SELECTOR_TYPE_CAPTION_LANGUAGE_SELECTION_TEXT"
						) {
							// Shorts can close the same dropdown it just reused for the language picker.
							const sheet = item.closest("yt-sheet-view-model");
							const dropdown = sheet?.closest<HTMLElement & { opened?: boolean; open?: () => void }>("tp-yt-iron-dropdown");
							requestAnimationFrame(() => {
								if (
									dropdown?.isConnected &&
									dropdown.opened === false &&
									!item.isConnected &&
									sheet?.querySelector('[role="menuitemradio"]') &&
									activePlayer.player?.id === "shorts-player"
								) {
									dropdown.open?.();
								}
							});
						}
						if (event.target.closest("ytd-shorts .ytmClosedCaptioningButtonButton")) rememberSubtitleToggle(event);
						const radio = event.target.closest('yt-sheet-view-model yt-list-item-view-model[role="menuitemradio"]');
						if (!radio || event.target instanceof HTMLLabelElement) return;
						const sheet = radio.closest("yt-sheet-view-model") as any;
						const index = Array.from(sheet.querySelectorAll("yt-list-item-view-model")).indexOf(radio);
						const data = sheet.rawProps?.data;
						const row = (typeof data === "function" ? data() : data)?.content?.listViewModel?.listItems?.[index]
							?.listItemViewModel;
						const actions = row?.rendererContext?.commandContext?.onTap?.innertubeCommand?.signalServiceEndpoint?.actions;
						const choice = actions?.[0]?.captionLanguageSelectActionCommand;
						if (!choice) return;
						rememberSubtitleLanguage(choice.isAutoTranslated ? choice.languageCode : undefined);
						rememberSubtitleToggle(event, true);
					} else if (
						event.target.closest("#movie_player .ytp-subtitles-button, #movie_player .ytp-settings-menu [role='menuitemradio']")
					) {
						rememberSubtitleToggle(event);
					}
				},
				true,
			);
		},
		videoSrcChange: scheduleSubtitleRestore,
	},
} satisfies Record<string, Plugin>;
