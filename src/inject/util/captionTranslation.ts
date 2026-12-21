import { watchVideoId } from "../../util/watchVideoId";
import { captionLanguage, captionSide, preferredTrack, styledTrack, type CaptionChoice } from "../../util/subtitleTracks";
import type { Json3 } from "../../util/subtitleExport";
import type { Config } from "../../defaultConfig";

// Only the source moves up the saved list. A matching native primary stays available on other videos.
let nativeSource: { id: string; code: string; target: string } | undefined;

function nativeTranslationTarget(id: string, settings: Config) {
	if (
		nativeSource?.id === id &&
		settings["player.settings.secondaryEnabled"] &&
		settings["player.settings.secondaryLanguages"][0] === nativeSource.code
	)
		return nativeSource.target;
}

export function routeNativeCaption(
	id: string,
	code: string,
	primary: CaptionChoice | string | undefined,
	target: string,
	settings: Config,
) {
	const top = nativeTranslationTarget(id, settings) ?? primary;
	nativeSource = undefined;
	if (!settings["player.settings.secondaryEnabled"]) return "primary";
	if (top) {
		const language = captionLanguage(top);
		if (captionLanguage(code) === language) return "primary";
		if (typeof top === "string" || language === captionLanguage(target)) {
			nativeSource = { id, code, target: typeof top === "string" ? top : target };
			return "source";
		}
	}
	return captionSide(code, settings["player.settings.subtitleLanguages"], settings["player.settings.secondaryLanguages"]);
}

export function rankedCaptions<T extends CaptionChoice>(tracks: T[], current: T, settings: Config) {
	const primary =
		nativeTranslationTarget(watchVideoId(location.href), settings) ??
		preferredTrack(tracks, settings["player.settings.subtitleLanguages"]) ??
		current;
	const secondary = settings["player.settings.secondaryEnabled"]
		? preferredTrack(tracks, settings["player.settings.secondaryLanguages"], primary)
		: undefined;
	return { primary, secondary };
}

// Index only composed cues. A newline alone can also be a wrapped original.
let videoId = "";
let boundaries = new Map<string, number>();
let authoredVideo = "";

// Use the final cue data to distinguish authored effects from the viewer's own styling.
export function rememberCaptionLayout(url: URL, data: Json3) {
	const id = url.searchParams.get("v");
	if (id && id === watchVideoId(location.href)) authoredVideo = styledTrack(data) ? id : "";
}

export function hasAuthoredLayout() {
	return !!authoredVideo && authoredVideo === watchVideoId(location.href);
}

export function clearCaptionTranslations() {
	nativeSource = undefined;
	videoId = "";
	authoredVideo = "";
	boundaries.clear();
}

export function trackCaptionTranslations(url: URL) {
	const id = url.searchParams.get("v");
	if (!id || id !== watchVideoId(location.href)) return;
	if (id !== videoId || (!url.searchParams.has("sq") && !url.searchParams.has("seq"))) boundaries = new Map();
	videoId = id;
	const track = boundaries;
	return (cue: string, secondary: string) => {
		if (track !== boundaries || videoId !== id) return;
		const key = cue.replace(/\s/g, "");
		if (!key) return;
		boundaries.set(key, secondary.replace(/\s/g, "").length);
		if (boundaries.size > 20000) boundaries.delete(boundaries.keys().next().value!);
	};
}

export function secondaryLineCount(lines: string[]) {
	if (!boundaries.size || videoId !== watchVideoId(location.href)) return 0;
	const text = lines.map((line) => line.replace(/\s/g, ""));
	const end = boundaries.get(text.join(""));
	if (!end) return 0;
	let length = 0;
	for (const [index, line] of text.reverse().entries()) {
		length += line.length;
		if (length === end) return index + 1;
	}
	return 0;
}
