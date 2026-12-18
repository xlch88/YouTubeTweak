import type { parseCues, Json3 } from "./subtitleExport";
import type { Config } from "../defaultConfig";

export function needsCaptionHook(settings: Config) {
	if (!settings["player.settings.subtitleCustom"]) return settings["player.settings.subtitleTranslation"];
	return (
		settings["player.settings.secondaryEnabled"] ||
		settings["player.settings.subtitleLanguages"].some((code) => code.endsWith(":translate"))
	);
}

export function bilingualCaptions(settings: Config) {
	return settings["player.settings.subtitleCustom"]
		? settings["player.settings.secondaryEnabled"]
		: settings["player.settings.subtitleTranslation"] && settings["player.settings.subtitleBilingual"];
}

function normalizeLanguage(language: string) {
	return language
		.toLowerCase()
		.replaceAll("_", "-")
		.replace(/^iw(?=-|$)/, "he");
}

export function captionScript(language: string) {
	return normalizeLanguage(language)
		.replace(/^zh-(cn|sg|hans)(-|$)/, "zh-hans$2")
		.replace(/^zh-(tw|hk|mo|hant)(-|$)/, "zh-hant$2");
}

export function captionName(names: Intl.DisplayNames, code: string, fallback = code) {
	try {
		return names.of(code) || fallback;
	} catch {
		return fallback;
	}
}

export type CaptionChoice = { languageCode: string; kind?: string; translationLanguage?: { languageCode?: string } };

export function captionCode(track: CaptionChoice | string) {
	if (typeof track === "string") return track + ":translate";
	if (track.translationLanguage?.languageCode) return track.translationLanguage.languageCode + ":translate";
	return track.languageCode + (track.kind === "asr" ? ":asr" : "");
}

export function promoteCaption(order: string[], code: string) {
	return [code, ...order.filter((item) => item !== code)];
}

export function captionSide(code: string, primary: string[], secondary: string[]) {
	const [language, source] = code.split(":");
	const target = normalizeLanguage(language);
	const rank = (order: string[]) => {
		let best = Infinity;
		for (const [index, item] of order.entries()) {
			const [lang, kind] = item.split(":");
			const candidate = normalizeLanguage(lang);
			if (target.split("-")[0] !== candidate.split("-")[0]) continue;
			const score = (candidate === target ? 0 : captionScript(candidate) === captionScript(target) ? 2 : 4) + Number(source !== kind);
			best = Math.min(best, score * (primary.length + secondary.length + 1) + index);
		}
		return best;
	};
	return rank(secondary) < rank(primary) ? "secondary" : "primary";
}

export function captionLanguage(choice: CaptionChoice | string) {
	return normalizeLanguage(
		typeof choice === "string" ? choice.split(":")[0] : (choice.translationLanguage?.languageCode ?? choice.languageCode),
	).split("-")[0];
}

export function preferredTrack<T extends CaptionChoice>(
	tracks: T[],
	languages: string[],
	primary?: CaptionChoice | string,
): T | string | undefined {
	const excluded = primary && captionLanguage(primary);
	for (const preference of languages) {
		if (excluded && captionLanguage(preference) === excluded) continue;
		const [language, kind] = preference.split(":");
		if (kind === "translate") return language;
		const code = normalizeLanguage(language);
		const available = tracks.filter((track) => !track.translationLanguage && (track.kind === "asr") === (kind === "asr"));
		const match =
			available.find((track) => normalizeLanguage(track.languageCode) === code) ??
			available.find((track) => normalizeLanguage(track.languageCode).startsWith(code + "-")) ??
			(code.startsWith("zh-") ? available.find((track) => captionScript(track.languageCode) === captionScript(code)) : undefined);
		if (match) return match;
	}
}

type Cues = ReturnType<typeof parseCues>;

// Score ordered matches only within the timing window. A long cue on either track
// can cover several shorter ones; only their outer boundaries should move.
export function alignSecondaryCues(primary: Cues, secondary: Cues) {
	const tolerance = 1500;
	const stacked = (track: Cues, i: number) => track[i - 1]?.end > track[i].start || track[i + 1]?.start < track[i].end;
	type Match = { main: number; mainEnd: number; sub: number; subEnd: number; score: number; previous?: Match };
	let bestMatch: Match | undefined;
	let best: Match | undefined;
	let first = 0;
	const candidates = new Map<number, Match>();
	const pending = new Map<number, Match[]>();
	for (const [sub, cue] of secondary.entries()) {
		// A match is eligible as a predecessor once all its secondary lines have passed.
		for (const match of pending.get(sub) ?? []) {
			if (match.mainEnd < first) {
				if (!best || match.score > best.score) best = match;
				continue;
			}
			if (match.score > (candidates.get(match.mainEnd)?.score ?? 0)) candidates.set(match.mainEnd, match);
		}
		pending.delete(sub);
		while (first < primary.length && primary[first].start < cue.start - tolerance) {
			const expired = candidates.get(first);
			if (expired && expired.score > (best?.score ?? 0)) best = expired;
			candidates.delete(first);
			first++;
		}
		if (stacked(secondary, sub)) continue;
		let previous = best;
		for (let main = first; main < primary.length && primary[main].start <= cue.start + tolerance; main++) {
			const startDelta = primary[main].start - cue.start;
			let mainEnd = main,
				subEnd = sub;
			while (!stacked(primary, mainEnd) && !stacked(secondary, subEnd)) {
				const endDelta = primary[mainEnd].end - secondary[subEnd].end;
				if (
					Math.abs(endDelta) <= tolerance &&
					(subEnd === sub || (primary[main].start < cue.end && primary[mainEnd].end > secondary[subEnd].start))
				) {
					// Prefer a consistent offset over stretching a nearby short line.
					const score =
						(previous?.score ?? 0) +
						4 * tolerance -
						Math.abs(startDelta) -
						Math.abs(endDelta) -
						Math.abs(startDelta - endDelta);
					const match = { main, mainEnd, sub, subEnd, score, previous };
					const ready = subEnd + 1;
					if (!pending.has(ready)) pending.set(ready, []);
					pending.get(ready)!.push(match);
					if (!bestMatch || score > bestMatch.score) bestMatch = match;
				}
				if (
					endDelta > 0 &&
					mainEnd === main &&
					secondary[subEnd + 1]?.start < primary[main].end &&
					secondary[subEnd + 1].start - secondary[subEnd].end <= tolerance
				)
					subEnd++;
				else if (
					endDelta < 0 &&
					subEnd === sub &&
					primary[mainEnd + 1]?.start < cue.end &&
					primary[mainEnd + 1].start - primary[mainEnd].end <= tolerance
				)
					mainEnd++;
				else break;
			}
			const current = candidates.get(main);
			if (current && current.score > (previous?.score ?? 0)) previous = current;
		}
	}
	const aligned = secondary.map((cue) => ({ ...cue }));
	for (let match = bestMatch; match; match = match.previous) {
		aligned[match.sub].start = primary[match.main].start;
		aligned[match.subEnd].end = primary[match.mainEnd].end;
	}
	// At a split sentence, constrain only the edge touching the unmatched line.
	for (let i = 1; i < aligned.length; i++) {
		const cue = aligned[i];
		if (cue.start >= secondary[i].start || cue.start >= aligned[i - 1].end) continue;
		if (aligned[i - 1].end >= cue.end) aligned[i] = secondary[i];
		else cue.start = aligned[i - 1].end;
	}
	for (let i = aligned.length - 2; i >= 0; i--) {
		const cue = aligned[i];
		if (cue.end <= secondary[i].end || cue.end <= aligned[i + 1].start) continue;
		if (aligned[i + 1].start <= cue.start) aligned[i] = secondary[i];
		else cue.end = aligned[i + 1].start;
	}
	return aligned;
}

// Authored karaoke tracks may already include the other language in a separate window.
// Compare whole lines with overlapping timings, never remove the original drawing layers.
export function removeEmbeddedLines(authored: Cues, companion: Cues) {
	const lineKey = (line: string) => line.normalize("NFKC").replace(/[\s\u200B\uFEFF]/g, "");
	const lines = new Map<string, Cues>();
	for (const cue of authored) {
		for (const line of cue.text.split("\n")) {
			const key = lineKey(line);
			if (!key) continue;
			if (!lines.has(key)) lines.set(key, []);
			lines.get(key)!.push(cue);
		}
	}
	return companion.flatMap((cue) => {
		const text = cue.text
			.split("\n")
			.filter((line) => {
				return !lines.get(lineKey(line))?.some((source) => {
					const overlap = Math.min(source.end, cue.end) - Math.max(source.start, cue.start);
					return overlap >= (cue.end - cue.start) / 2;
				});
			})
			.join("\n");
		return text === cue.text ? [cue] : text ? [{ ...cue, text }] : [];
	});
}

// Split at either track's boundaries. A gap on one side must not extend the previous line.
export function bilingualEvents(primary: Cues, secondary: Cues, record?: (cue: string, secondary: string) => void) {
	const tracks = [primary, secondary];
	const times = [...new Set(tracks.flatMap((cues) => cues.flatMap((cue) => [cue.start, cue.end])))].sort((a, b) => a - b);
	const active = tracks.map(() => new Set<(typeof primary)[number]>());
	const next = [0, 0];
	const events = [];
	for (let i = 0; i < times.length - 1; i++) {
		const start = times[i];
		const [top, bottom] = tracks.map((cues, side) => {
			const visible = active[side];
			for (const cue of visible) if (cue.end <= start) visible.delete(cue);
			while (cues[next[side]]?.start === start) visible.add(cues[next[side]++]);
			return Array.from(visible, (cue) => cue.text).join("\n");
		});
		const utf8 = [top, bottom].filter(Boolean).join("\n");
		if (!utf8) continue;
		if (bottom) record?.(utf8, bottom);
		events.push({ tStartMs: start, dDurationMs: times[i + 1] - start, segs: [{ utf8 }] });
	}
	return events;
}

export function styledTrack(data: Json3) {
	return (
		Array.isArray(data.events) &&
		data.events.some(
			(event) =>
				event?.pPenId != null ||
				event?.wpWinPosId != null ||
				event?.wsWinStyleId != null ||
				(Array.isArray(event?.segs) && event.segs.some((seg) => seg?.pPenId != null)),
		)
	);
}
