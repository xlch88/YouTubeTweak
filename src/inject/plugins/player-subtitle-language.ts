import { preferredTrack, captionSide, captionCode, promoteCaption } from "../../util/subtitleTracks";
import { watchVideoId } from "@/util/watchVideoId";
import wirelessRedstone from "../wirelessRedstone";
import { toggleSubtitlePanel, closeSubtitlePanel } from "../util/subtitlePanel";
import config from "../config";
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

	window.clearTimeout(retryTimer);
	selectionRevision++;

	const isOn = Boolean(player.isSubtitlesOn?.());
	if (!isOn) {
		player.toggleSubtitlesOn?.();
	}

	const current = player.getOption("captions", "track") as CaptionTrack | undefined;
	const currentId = captionIdentity(current);
	const currentIndex = tracks.findIndex((track) => captionIdentity(track) === currentId);
	const nextTrack = tracks[(currentIndex + 1) % tracks.length];
	player.setOption("captions", "track", nextTrack);

	acceptTrack(player.getOption("captions", "track"));

	const label = nextTrack.displayName || nextTrack.languageName || nextTrack.name || nextTrack.languageCode;
	return { label, hasTracks: true };
}
let appliedVideoId = "";
let retryTimer: number | undefined;
let selectionRevision = 0;
let manualSelectionPending = false;
let observed = "";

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
	const primary = config.get("player.settings.subtitleLanguages");
	const secondary = config.get("player.settings.secondaryLanguages");
	const side = config.get("player.settings.secondaryEnabled") ? captionSide(code, primary, secondary) : "primary";
	const key = side === "primary" ? "player.settings.subtitleLanguages" : "player.settings.secondaryLanguages";
	const order = config.get(key);
	// Keep the native source when the secondary choice would displace an unconfigured primary.
	if (side === "secondary" && previous && previous !== code) {
		const tracks: CaptionTrack[] = player.getOption("captions", "tracklist", { includeAsr: true }) || [];
		const fallback = tracks.find((t) => captionCode(t) === previous);
		if (fallback && !preferredTrack(tracks, primary)) {
			observed = previous;
			player.setOption("captions", "track", fallback);
		}
	}
	if (order[0] !== code) wirelessRedstone.send("setConfig", { settings: { [key]: promoteCaption(order, code) } });
}

export function resetObservedCaption() {
	observed = "";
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

export function selectPreferredSubtitle(reset = false) {
	if (manualSelectionPending) return;
	window.clearTimeout(retryTimer);
	const revision = ++selectionRevision;
	if (reset) appliedVideoId = "";
	const languages = config.get("player.settings.subtitleLanguages", []);

	const videoId = watchVideoId(location.href);
	if (!videoId || appliedVideoId === videoId) return;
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
			const preferred = preferredTrack(tracks, languages);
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
	// Let the existing subtitle on/off memory finish before selecting a track.
	retryTimer = window.setTimeout(apply, 450);
}

export function rememberSubtitleLanguage(translation?: string) {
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
					toggleSubtitlePanel();
				},
				{ capture: true, signal },
			);
			// YouTube does not consistently emit an event for setOption("captions", "track").
			const timer = window.setInterval(() => {
				if (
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
			if (oldConfig["player.settings.subtitleLanguages"] !== newConfig["player.settings.subtitleLanguages"])
				selectPreferredSubtitle(true);
			return false;
		},
	},
} satisfies Record<string, Plugin>;
