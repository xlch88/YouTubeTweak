export type SubtitleRequest = {
	videoId: string;
	vssId: string;
	languageCode: string;
	kind: string;
	target: string;
	mode: "original" | "translationOnly" | "bilingual";
	format: "srt" | "vtt" | "txt" | "ass" | "json3";
};
type Cue = { start: number; end: number; text: string; background?: string };
type CaptionEvent = {
	tStartMs?: number;
	dDurationMs?: number;
	aAppend?: number;
	id?: number;
	wWinId?: number;
	wsWinStyleId?: number;
	wpWinPosId?: number;
	pPenId?: number;
	segs?: { utf8?: string; tOffsetMs?: number; pPenId?: number }[];
};
export type Json3 = {
	events?: CaptionEvent[];
	wsWinStyles?: {
		juJustifCode?: number;
		pdPrintDir?: number;
		sdScrollDir?: number;
		wfcWinFillColor?: number;
		wfoWinFillAlpha?: number;
	}[];
	pens?: {
		fsFontStyle?: number;
		szPenSize?: number;
		bcBackColor?: number;
		boBackAlpha?: number;
		etEdgeType?: number;
		ecEdgeColor?: number;
		fcForeColor?: number;
		foForeAlpha?: number;
		bAttr?: number;
		iAttr?: number;
		uAttr?: number;
	}[];
	wpWinPositions?: { apPoint?: number; ahHorPos?: number; avVerPos?: number; rcRows?: number }[];
};

export function parseCues(data: Json3, automatic: boolean, assWidth?: number) {
	const cues: Cue[] = [];
	const windows = new Map<number, CaptionEvent>();
	if (!Array.isArray(data?.events)) return cues;
	for (const event of data.events) {
		if (!event) continue;
		if (assWidth && event.id != null) windows.set(event.id, event);
		const { tStartMs: start, dDurationMs: duration, segs } = event;
		if (typeof start !== "number" || !Number.isSafeInteger(start) || start < 0 || !Array.isArray(segs)) continue;
		const text = segs
			.map((s) => (typeof s?.utf8 === "string" ? s.utf8 : ""))
			.join("")
			.replace(/\u200b/g, "")
			.replace(/[\r\n]+/g, "\n")
			.trim();
		if (!text) continue;
		const end = start + (duration && Number.isSafeInteger(duration) && duration > 0 ? duration : 0);
		const previous = cues.at(-1);
		if (!assWidth && previous?.start === start && previous.end === end && previous.text === text) continue;
		cues.push({ start, end, ...(assWidth ? assLine(data, event, windows.get(event.wWinId ?? 0), assWidth, automatic) : { text }) });
	}
	cues.sort((a, b) => a.start - b.start);
	for (let i = 0; i < cues.length; i++) {
		const cue = cues[i],
			next = cues[i + 1];
		// ASR events include the time a previous line remains visible in the rolling window.
		if (next && next.start > cue.start && (cue.end === cue.start || (automatic && next.start < cue.end))) cue.end = next.start;
		if (cue.end === cue.start) cue.end += 2000;
	}
	return cues;
}

// ASS uses line height. Metrics for a 32px browser font at 720p, from YTSubConverter's FontSizeMapper.
const assFonts = [
	["Roboto", 38],
	["Courier New", 36],
	["Times New Roman", 35],
	["Lucida Console", 32],
	["Roboto", 38],
	["Comic Sans MS", 45],
	["Monotype Corsiva", 35],
	["Carrois Gothic SC", 38],
] as const;

function assColor(channel: number, rgb: number, alpha: number) {
	// ASS stores BGR and transparency, JSON3 stores RGB and opacity.
	const bgr = ((rgb & 255) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 255);
	const transparency = (255 - (alpha & 255)).toString(16).padStart(2, "0");
	return `\\${channel}c&H${bgr.toString(16).padStart(6, "0")}&\\${channel}a&H${transparency}&`;
}

function assLine(data: Json3, event: CaptionEvent, window: CaptionEvent | undefined, width: number, automatic: boolean) {
	const position = data.wpWinPositions?.[event.wpWinPosId ?? window?.wpWinPosId ?? 0];
	const style = data.wsWinStyles?.[event.wsWinStyleId ?? window?.wsWinStyleId ?? 0];
	const { apPoint = 7, ahHorPos = 50, avVerPos = 97 } = position || {};
	const anchor = [7, 8, 9, 4, 5, 6, 1, 2, 3][apPoint] || 2;
	// YouTube positions are relative to the inner 96% of the video.
	const x = Math.round((0.02 + 0.0096 * ahHorPos) * width);
	const y = Math.round((0.02 + 0.0096 * avVerPos) * 1080);
	let text = "",
		background = "";
	const segments = event.segs || [];
	// Use a single fallback metric across a CJK line, including its punctuation and transparent fragments.
	const cjk = segments.some((seg) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(seg?.utf8 ?? ""));
	const hasBox = segments.some((seg) => (data.pens?.[seg?.pPenId ?? event.pPenId ?? 0]?.boBackAlpha ?? style?.wfoWinFillAlpha ?? 0) > 0);
	// Work backwards so untimed fragments within a syllable share one tag.
	// libass displays zero-duration syllables immediately.
	const timing = new Map<number, string>();
	if (!automatic && segments.some((seg) => (seg?.tOffsetMs ?? 0) >= 10)) {
		let end = Math.round((event.dDurationMs ?? 0) / 10);
		for (let i = segments.length - 1; i >= 0; i--) {
			const start = Math.round((segments[i]?.tOffsetMs ?? 0) / 10);
			if (i && start <= 0) continue;
			timing.set(i, (i === 0 && start > 0 ? "\\ko" + start : "") + "\\ko" + Math.max(1, end - start));
			end = start;
		}
	}
	for (const [i, segment] of segments.entries()) {
		if (typeof segment?.utf8 !== "string") continue;
		const pen = data.pens?.[segment.pPenId ?? event.pPenId ?? 0];
		const body = segment.utf8
			.replaceAll("\u200b", "")
			.replaceAll("\\", "\\\u200b")
			.replace(/[{}]/g, "\\$&")
			.replace(/\r\n?|\n/g, "\\N");
		let common = timing.get(i) ?? "";
		if (!body && !common) continue;
		const [font, height] = assFonts[pen?.fsFontStyle ?? 0] ?? assFonts[0];
		if (font !== "Roboto") common += "\\fn" + font;
		const size = Math.max(1, Math.round((cjk ? 41 : height) * 1.5 * (0.75 + (pen?.szPenSize ?? 100) / 400)));
		if (size !== 57) common += "\\fs" + size;
		if (pen?.bAttr) common += "\\b1";
		if (pen?.iAttr) common += "\\i1";
		if (pen?.uAttr) common += "\\u1";

		let ink = "";
		if (pen?.fcForeColor != null || pen?.foForeAlpha != null) ink = assColor(1, pen.fcForeColor ?? 0xffffff, pen.foForeAlpha ?? 255);
		const edge = pen?.etEdgeType;
		if (edge && edge >= 1 && edge <= 4) {
			const glow = edge === 3;
			ink += assColor(glow ? 3 : 4, pen?.ecEdgeColor ?? 0x222222, pen?.ecEdgeColor == null ? (pen?.foForeAlpha ?? 255) : 255);
			ink += ["", "\\bord0\\shad3", "\\bord0\\xshad-2\\yshad-2", "\\bord3\\blur2", "\\bord0\\shad3\\blur3"][edge];
		} else if (pen?.boBackAlpha != null || edge === 0) ink += "\\bord0";
		// BorderStyle 3 uses the outline channel for the box. Keep a separate layer for glyph edges.
		if (hasBox) {
			const box = assColor(
				3,
				pen?.bcBackColor ?? style?.wfcWinFillColor ?? 0x080808,
				pen?.boBackAlpha ?? style?.wfoWinFillAlpha ?? 0,
			);
			background += "{" + common + box + "}" + body + "{\\r}";
		}
		text += common || ink ? "{" + ink + common + "}" + body + "{\\r}" : body;
	}
	const placement =
		position?.ahHorPos != null || position?.avVerPos != null || position?.apPoint != null || hasBox
			? "{\\an" + anchor + "\\pos(" + x + "," + y + ")}"
			: "";
	return { text: placement + text, background: hasBox ? placement + background : undefined };
}

function assTime(ms: number) {
	const cs = Math.round(ms / 10);
	return timestamp(cs * 10, true)
		.replace(/^0(?=\d:)/, "")
		.slice(0, -1);
}

export function formatAss(data: Json3, automatic: boolean, aspectRatio = 16 / 9) {
	const width = Math.round(1080 * aspectRatio);
	const cues = parseCues(data, automatic, width);
	if (!cues.length) return "";
	return [
		"[Script Info]",
		"ScriptType: v4.00+",
		"ScaledBorderAndShadow: yes",
		"PlayResX: " + width,
		"PlayResY: 1080",
		"",
		"[V4+ Styles]",
		"Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
		"Style: Default,Roboto,57,&H00FFFFFF,&HFFFFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,0,2,30,30,54,1",
		"Style: Box,Roboto,57,&HFFFFFFFF,&HFFFFFFFF,&HFF000000,&HFF000000,0,0,0,0,100,100,0,0,3,2,0,2,30,30,54,1",
		"",
		"[Events]",
		"Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
		...cues.flatMap(({ start, end, text, background }) => {
			const times = assTime(start) + "," + assTime(Math.max(start + 10, end));
			const line = "Dialogue: 1," + times + ",Default,,0,0,0,," + text;
			return background ? ["Dialogue: 0," + times + ",Box,,0,0,0,," + background, line] : [line];
		}),
		"",
	].join("\n");
}

function timestamp(ms: number, vtt: boolean) {
	const seconds = Math.floor(ms / 1000);
	return (
		[Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, "0")).join(":") +
		(vtt ? "." : ",") +
		String(ms % 1000).padStart(3, "0")
	);
}

function bilingualCues(source: Cue[], translated: Cue[]) {
	// Compare ordered tracks independently. A missing translation must not shift all subsequent pairs.
	const ordered: Cue[] = [];
	let i = 0,
		j = 0;
	while (i < source.length || j < translated.length) {
		const a = source[i],
			b = translated[j];
		let cue: Cue;
		if (a && b) {
			const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
			const shorter = Math.min(a.end - a.start, b.end - b.start);
			const aligned = Math.abs(a.start - b.start) <= 250 && overlap * 2 >= shorter;
			if (a.start === b.start || aligned) {
				cue = {
					start: Math.min(a.start, b.start),
					end: Math.max(a.end, b.end),
					text: a.text === b.text ? a.text : a.text + "\n" + b.text,
				};
				i++;
				j++;
			} else cue = a.start < b.start ? source[i++] : translated[j++];
		} else cue = a ? source[i++] : translated[j++];
		const last = ordered.at(-1);
		if (last?.start === cue.start) {
			if (last.text !== cue.text) last.text += "\n" + cue.text;
			last.end = Math.max(last.end, cue.end);
		} else ordered.push({ ...cue });
	}
	for (let i = 1; i < ordered.length; i++) {
		ordered[i - 1].end = Math.min(ordered[i - 1].end, ordered[i].start);
	}
	return ordered;
}

export function formatSubtitles(format: "srt" | "vtt" | "txt", source: Cue[], translated: Cue[] = []) {
	const ordered = !translated.length ? source : !source.length ? translated : bilingualCues(source, translated);
	if (!ordered.length) return "";
	if (format === "txt") return ordered.map((cue) => cue.text).join("\n") + "\n";
	const vtt = format === "vtt";
	return (
		(vtt ? "WEBVTT\n\n" : "") +
		ordered
			.map(({ start, end, text }, i) => {
				const timing = timestamp(start, vtt) + " --> " + timestamp(end, vtt);
				const body = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
				return (vtt ? "" : i + 1 + "\n") + timing + "\n" + body;
			})
			.join("\n\n") +
		"\n"
	);
}
