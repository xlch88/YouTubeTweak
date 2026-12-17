import { watchVideoId } from "../../util/watchVideoId";

// Index only composed cues. A newline alone can also be a wrapped original.
let videoId = "";
let boundaries = new Map<string, number>();

export function clearCaptionTranslations() {
	videoId = "";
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
