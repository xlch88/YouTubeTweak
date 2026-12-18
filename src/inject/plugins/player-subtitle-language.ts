import { preferredTrack, captionCode, promoteCaption } from "../../util/subtitleTracks";
import { watchVideoId } from "@/util/watchVideoId";
import wirelessRedstone from "../wirelessRedstone";
import { toggleSubtitlePanel, closeSubtitlePanel } from "../util/subtitlePanel";
import { clearCaptionTranslations, routeNativeCaption } from "../util/captionTranslation";
import { subtitleTargetLanguage } from "../util/translate";
import config from "../config";
import memory from "../memory";
import { activePlayer } from "../shared/player";
import type { Plugin } from "../types";

type CaptionTrack = {
	languageCode: string;
	displayName?: string;
	languageName?: string;
	name?: string;
	kind?: string;
	vss_id?: string;
	translationLanguage?: { languageCode?: string };
};

export function cycleSubtitleTrack() {
	const player = activePlayer.player;
	if (!player || typeof player.getOption !== "function" || typeof player.setOption !== "function") return null;

	const tracks: CaptionTrack[] = player.getOption("captions", "tracklist", { includeAsr: true }) || [];
	if (!tracks.length) return { label: "", hasTracks: false };

	const current = player.getOption("captions", "track") as CaptionTrack | undefined;
	const currentId = captionIdentity(current);
	const currentIndex = tracks.findIndex((track) => captionIdentity(track) === currentId);
	const nextTrack = tracks[(currentIndex + 1) % tracks.length];
	selectSubtitleTrack(nextTrack);

	const label = nextTrack.displayName || nextTrack.languageName || nextTrack.name || nextTrack.languageCode;
	return { label, hasTracks: true };
}
let appliedVideoId = "";
let retryTimer: number | undefined;
let selectionRevision = 0;
let manualSelectionPending = false;
let observed = "";

export function selectSubtitleTrack(track: CaptionTrack) {
	const player = activePlayer.player;
	if (!player) return;
	if (!player.isSubtitlesOn()) player.toggleSubtitlesOn();
	player.setOption("captions", "track", track);
	acceptTrack(track);
}

function acceptTrack(track?: CaptionTrack) {
	const player = activePlayer.player;
	const id = watchVideoId(location.href);
	if (!track?.languageCode || !id || player?.getVideoData?.()?.video_id !== id || player.classList.contains("ad-showing")) return;
	const code = captionCode(track);
	manualSelectionPending = false;
	const previous = observed;
	observed = code;
	appliedVideoId = id;
	window.clearTimeout(retryTimer);
	selectionRevision++;
	// A manual selection wins for this video. Only advanced mode changes the saved ranking.
	if (!config.get("player.settings.subtitleCustom")) {
		if (config.get("player.settings.saveSubtitleLanguageByVideo")) {
			void memory.setMany([{ channelId: `video_${id}`, key: "l", value: encodeURIComponent(captionIdentity(track)) }], "local");
		}
		return;
	}
	const tracks: CaptionTrack[] = player.getOption("captions", "tracklist", { includeAsr: true }) || [];
	const primary = preferredTrack(tracks, config.get("player.settings.subtitleLanguages"));
	const fallback = !primary ? tracks.find((t) => captionCode(t) === previous) : undefined;
	const selection = routeNativeCaption(id, code, primary ?? fallback, subtitleTargetLanguage(), config.getAll());
	const key = selection === "primary" ? "player.settings.subtitleLanguages" : "player.settings.secondaryLanguages";
	const order = config.get(key);
	// Keep the native source when the secondary choice would displace an unconfigured primary.
	if (selection === "secondary" && fallback && previous !== code) {
		observed = previous;
		player.setOption("captions", "track", fallback);
	}
	if (order[0] !== code) wirelessRedstone.send("setConfig", { settings: { [key]: promoteCaption(order, code) } });
	// The native track and its translation can alternate without changing either list.
	else if (previous !== code && config.get("player.settings.secondaryEnabled")) refreshSubtitles();
}

export function refreshSubtitles() {
	const player = activePlayer.player;
	if (!player?.isSubtitlesOn()) return;
	// Toggling CC can bring back the previous language instead of the one just selected.
	if (player.getOptions?.("captions")?.includes("reload")) {
		player.setOption("captions", "reload", true);
		return;
	}
	observed = "";
	const id = player.getVideoData?.()?.video_id;
	player.toggleSubtitles();
	setTimeout(() => {
		if (activePlayer.player === player && player.getVideoData?.()?.video_id === id) player.toggleSubtitlesOn();
	}, 100);
}

function captionIdentity(track?: CaptionTrack) {
	return track?.languageCode
		? JSON.stringify({
				languageCode: track.languageCode,
				kind: track.kind || "",
				vss_id: track.vss_id || "",
				translationLanguage: track.translationLanguage?.languageCode || "",
			})
		: "";
}

function rememberedTrack(value: string, tracks: CaptionTrack[], player: NonNullable<typeof activePlayer.player>) {
	// Older versions saved the native track identity, including YouTube's optional translation.
	try {
		const saved = JSON.parse(decodeURIComponent(value));
		const source = tracks.find(
			(track) =>
				!track.translationLanguage &&
				track.languageCode === saved.languageCode &&
				(track.kind || "") === (saved.kind || "") &&
				(!saved.vss_id || track.vss_id === saved.vss_id),
		);
		if (!source || !saved.translationLanguage) return source;
		const translationLanguage = player
			.getOption("captions", "translationLanguages")
			?.find((item: CaptionTrack) => item.languageCode === saved.translationLanguage);
		if (translationLanguage) return { ...source, translationLanguage };
	} catch {
		// Invalid or missing tracks fall back to the user's language priorities.
	}
}

export function selectPreferredSubtitle(reset = false) {
	if (manualSelectionPending) return;
	window.clearTimeout(retryTimer);
	const revision = ++selectionRevision;
	if (reset) appliedVideoId = "";
	const custom = config.get("player.settings.subtitleCustom");
	const languages = config.get(custom ? "player.settings.subtitleLanguages" : "player.settings.subtitleSourceLanguages", []);
	const remember = !custom && config.get("player.settings.saveSubtitleLanguageByVideo");
	if (!custom && !remember && !languages.length) return;

	const videoId = watchVideoId(location.href);
	if (!videoId || appliedVideoId === videoId) return;
	let saved: string | null = null;
	let attempts = 0;

	const apply = () => {
		if (revision !== selectionRevision || watchVideoId(location.href) !== videoId) return;
		const player = activePlayer.player;
		if (!player || typeof player.getOption !== "function" || typeof player.setOption !== "function") return;
		if (!player.isSubtitlesOn()) return;
		try {
			const tracks: CaptionTrack[] = player.getOption("captions", "tracklist", { includeAsr: true }) || [];
			if (player.classList.contains("ad-showing") || player.getVideoData?.().video_id !== videoId || !tracks.length) {
				if (++attempts < 40) retryTimer = window.setTimeout(apply, 250);
				return;
			}
			let preferred = (saved ? rememberedTrack(saved, tracks, player) : undefined) ?? preferredTrack(tracks, languages);
			if (custom && typeof preferred === "string" && config.get("player.settings.secondaryEnabled")) {
				const source = preferredTrack(tracks, config.get("player.settings.secondaryLanguages"), preferred);
				if (source && typeof source !== "string") preferred = source;
			}
			const active = player.getOption("captions", "track") as CaptionTrack | undefined;
			if (typeof preferred === "string" && active?.translationLanguage && active.translationLanguage.languageCode !== preferred) {
				const source = tracks.find((t) => t.languageCode === active.languageCode && t.kind === active.kind);
				if (source) player.setOption("captions", "track", source);
			}
			if (
				preferred &&
				typeof preferred !== "string" &&
				captionIdentity(player.getOption("captions", "track")) !== captionIdentity(preferred)
			) {
				player.setOption("captions", "track", preferred);
				const selected = player.getOption("captions", "track") as CaptionTrack | undefined;
				if (captionIdentity(selected) !== captionIdentity(preferred)) {
					if (++attempts < 40) retryTimer = window.setTimeout(apply, 250);
					return;
				}
			}
			const current = player.getOption("captions", "track");
			observed = current?.languageCode ? captionCode(current) : "";
			appliedVideoId = videoId;
		} catch {
			if (++attempts < 40) retryTimer = window.setTimeout(apply, 250);
		}
	};
	// Coalesce player startup events and wait for the on/off preference before reading local memory.
	retryTimer = window.setTimeout(async () => {
		if (remember && activePlayer.player?.isSubtitlesOn()) saved = await memory.get(`video_${videoId}`, "l", "local");
		apply();
	}, 450);
}

export function rememberSubtitleLanguage(translation?: string) {
	if (
		!config.get("player.settings.subtitleCustom") &&
		!config.get("player.settings.saveSubtitleLanguageByVideo") &&
		!config.get("player.settings.subtitleSourceLanguages").length
	)
		return;
	const player = activePlayer.player;
	const videoId = watchVideoId(location.href);
	if (!player || !videoId || player.getVideoData?.().video_id !== videoId || player.classList.contains("ad-showing")) return;
	const track = player.getOption("captions", "track") as CaptionTrack | undefined;
	const before = captionIdentity(track);
	const revision = ++selectionRevision;
	manualSelectionPending = true;
	window.clearTimeout(retryTimer);
	window.setTimeout(() => {
		if (revision !== selectionRevision) return;
		manualSelectionPending = false;
		if (activePlayer.player !== player || watchVideoId(location.href) !== videoId || player.getVideoData?.().video_id !== videoId)
			return;
		// Some Shorts menus turn captions off when selecting an automatic translation.
		if (translation && !player.isSubtitlesOn()) {
			const source = track?.languageCode ? track : player.getOption("captions", "tracklist", { includeAsr: true })?.[0];
			const language = player
				.getOption("captions", "translationLanguages")
				?.find((item: CaptionTrack) => item.languageCode === translation);
			if (source && language) {
				player.toggleSubtitlesOn();
				player.setOption("captions", "track", { ...source, translationLanguage: language });
			}
		}
		const after = captionIdentity(player.getOption("captions", "track"));
		if (after && after !== before && player.isSubtitlesOn()) {
			acceptTrack(player.getOption("captions", "track"));
		} else if (player.id !== "shorts-player") selectPreferredSubtitle();
	}, 0);
}

export default {
	"player.settings.subtitleLanguages": {
		setup() {
			document.addEventListener("yt-navigate-start", () => {
				window.clearTimeout(retryTimer);
				appliedVideoId = observed = "";
				clearCaptionTranslations();
				closeSubtitlePanel();
				selectionRevision++;
				manualSelectionPending = false;
			});
			document.addEventListener("yt-navigate-finish", () => selectPreferredSubtitle());
			document.addEventListener(
				"click",
				(event) => {
					if (
						event.isTrusted &&
						event.target instanceof Element &&
						event.target.closest("#movie_player .ytp-settings-menu [role='menuitemradio']")
					)
						rememberSubtitleLanguage();
				},
				true,
			);
		},
		initPlayer(signal) {
			const player = activePlayer.player;
			if (!player) return;
			const select = () => selectPreferredSubtitle();
			document.addEventListener(
				"contextmenu",
				(event) => {
					if (
						!(event.target instanceof Element) ||
						!player.contains(event.target) ||
						!event.target.closest(".ytp-subtitles-button")
					)
						return;
					event.preventDefault();
					event.stopImmediatePropagation();
					toggleSubtitlePanel(selectSubtitleTrack);
				},
				{ capture: true, signal },
			);
			// YouTube does not consistently emit an event for setOption("captions", "track").
			const timer = window.setInterval(() => {
				if (
					!config.get("player.settings.subtitleCustom") ||
					manualSelectionPending ||
					player !== activePlayer.player ||
					!appliedVideoId ||
					appliedVideoId !== watchVideoId(location.href) ||
					player.classList.contains("ad-showing")
				)
					return;
				if (!player.isSubtitlesOn?.()) {
					observed = "";
					return;
				}
				const track = player.getOption?.("captions", "track");
				if (!track?.languageCode) return;
				const code = captionCode(track);
				if (observed && observed !== code) acceptTrack(track);
				else observed = code;
			}, 350);
			select();
			player.addEventListener("onApiChange", select);
			const observer = new MutationObserver((records) => {
				if (records.some((record) => record.target instanceof Element && record.target.matches(".ytp-subtitles-button"))) select();
			});
			signal.addEventListener(
				"abort",
				() => {
					observer.disconnect();
					window.clearInterval(timer);
					closeSubtitlePanel();
					player.removeEventListener("onApiChange", select);
				},
				{ once: true },
			);
			observer.observe(player, {
				subtree: true,
				attributes: true,
				attributeFilter: ["aria-pressed"],
			});
		},
		videoSrcChange() {
			selectPreferredSubtitle();
		},
		configUpdate(oldConfig, newConfig) {
			const modeChanged = oldConfig["player.settings.subtitleCustom"] !== newConfig["player.settings.subtitleCustom"];
			if (
				modeChanged ||
				oldConfig["player.settings.secondaryEnabled"] !== newConfig["player.settings.secondaryEnabled"] ||
				oldConfig["player.settings.subtitleLanguages"] !== newConfig["player.settings.subtitleLanguages"]
			)
				clearCaptionTranslations();
			if (modeChanged) {
				window.clearTimeout(retryTimer);
				appliedVideoId = observed = "";
				manualSelectionPending = false;
				selectionRevision++;
				closeSubtitlePanel();
				selectPreferredSubtitle();
				return false;
			}
			const key = newConfig["player.settings.subtitleCustom"]
				? "player.settings.subtitleLanguages"
				: "player.settings.subtitleSourceLanguages";
			if (
				oldConfig[key] !== newConfig[key] ||
				(!newConfig["player.settings.subtitleCustom"] &&
					oldConfig["player.settings.saveSubtitleLanguageByVideo"] !== newConfig["player.settings.saveSubtitleLanguageByVideo"])
			)
				selectPreferredSubtitle(true);
			return false;
		},
	},
} satisfies Record<string, Plugin>;
