import assert from "node:assert/strict";
import { test } from "node:test";
import {
	alignSecondaryCues,
	bilingualEvents,
	flattenCaptionStyles,
	preferredTrack,
	removeEmbeddedLines,
	captionSide,
	captionCode,
	promoteCaption,
	captionName,
	styledTrack,
	translateStyledTrack,
} from "../src/util/subtitleTracks";
import { parseSettings } from "../src/util/settings";
import { subtitleChoices } from "../src/entrypoints/popup/util/subtitleLanguages";

test("secondary selection skips the primary language across native, ASR, translated and regional variants", () => {
	const tracks = [{ languageCode: "ja" }, { languageCode: "ja", kind: "asr" }, { languageCode: "en-US" }];
	assert.equal(preferredTrack(tracks, ["ja:asr", "ja:translate"], tracks[0]), undefined);
	assert.equal(preferredTrack(tracks, ["ja", "ja:asr", "en"], tracks[1]), tracks[2]);
	assert.equal(preferredTrack(tracks, ["ja:asr", "en:translate"], "ja-JP"), "en");
	assert.equal(preferredTrack(tracks, ["en", "ja"], "en-GB"), tracks[0]);
	assert.equal(preferredTrack(tracks, ["zh-TW:translate", "ja"], "zh-CN"), tracks[0]);
	assert.equal(preferredTrack(tracks, ["iw:translate", "ja"], "he"), tracks[0]);
});

test("repeated lyrics preserve layered overlaps, exact half matches and later gaps", () => {
	const authored = Array.from({ length: 10000 }, (_, i) => ({ start: i * 1000, end: i * 1000 + 500, text: "♪" }));
	const gap = { start: 500, end: 1000, text: "♪" };
	const short = { start: 1001, end: 2000, text: "♪" };
	assert.deepEqual(removeEmbeddedLines(authored, authored), []);
	assert.deepEqual(removeEmbeddedLines(authored, [{ start: 0, end: 1000, text: "♪" }, gap, short]), [gap, short]);
	assert.deepEqual(removeEmbeddedLines([{ ...gap, start: 0, end: 2000 }, ...authored], [gap, short]), []);
});

test("embedded lyrics suppress only overlapping companion lines, preserving other lyrics and later repeats", () => {
	const authored = [
		{ start: 149056, end: 155361, text: "\u200bＡ B\n中文" },
		{ start: 149056, end: 155361, text: "\u200bＡ B\n中文" },
	];
	const duplicate = { start: 149123, end: 155495, text: "AB" };
	const later = { start: 160000, end: 165000, text: "AB" };
	const partial = { ...duplicate, text: "AB\nABC" };
	assert.deepEqual(removeEmbeddedLines(authored, [duplicate, partial, later]), [{ ...partial, text: "ABC" }, later]);
	assert.equal(authored.length, 2);
	assert.equal(partial.text, "AB\nABC");
});

test("rolling Japanese ASR windows do not make ordinary captions styled", () => {
	assert.equal(
		styledTrack({
			events: [
				{ id: 1, wpWinPosId: 1, wsWinStyleId: 1, tStartMs: 0, dDurationMs: 160409 },
				{ wWinId: 1, tStartMs: 680, dDurationMs: 8640, segs: [{ utf8: "今日は" }] },
			],
		}),
		false,
	);
});

test("bottom caption layout metadata alone does not turn plain subtitles into effects", () => {
	// Sweet Dreams uses centered and side-anchored bottom windows in the same track.
	const data = {
		pens: [{}],
		wsWinStyles: [{}, { juJustifCode: 2 }],
		wpWinPositions: [
			{},
			{ apPoint: 7, ahHorPos: 50, avVerPos: 100, rcRows: 1, ccCols: 24 },
			{ apPoint: 6, ahHorPos: 3, avVerPos: 100, rcRows: 1, ccCols: 37 },
		],
		events: [
			{ tStartMs: 14000, dDurationMs: 1900, wpWinPosId: 1, wsWinStyleId: 1, segs: [{ utf8: "A" }] },
			{ tStartMs: 36500, dDurationMs: 2100, wpWinPosId: 2, wsWinStyleId: 1, segs: [{ utf8: "B" }] },
		],
	};
	assert.equal(styledTrack(data), false);
	assert.equal(styledTrack({ ...data, wpWinPositions: [{}, { apPoint: 4, ahHorPos: 50, avVerPos: 70 }] }), true);
	assert.equal(styledTrack({ ...data, wsWinStyles: [{}, { juJustifCode: 2, wfoWinFillAlpha: 120 }] }), true);
	assert.equal(styledTrack({ ...data, events: [{ ...data.events[0], pPenId: 1 }] }), true);
	assert.equal(styledTrack({ ...data, events: [{ ...data.events[0], segs: [{ utf8: "A", tOffsetMs: 300 }] }] }), true);
});

// TC80uw4HgCw (uk) uses separate stroke and shadow layers, with invisible padding around the line break.
const outlined = {
	pens: [{}, { foForeAlpha: 0 }, { foForeAlpha: 254, etEdgeType: 4 }, { foForeAlpha: 254, etEdgeType: 3 }, { fcForeColor: 0xff96cc }],
	wpWinPositions: [{}, { apPoint: 7, ahHorPos: 0, avVerPos: 0 }, { apPoint: 7, ahHorPos: 50, avVerPos: 100 }],
	wsWinStyles: [{}, { juJustifCode: 2, pdPrintDir: 0, sdScrollDir: 0, wfoWinFillAlpha: 0 }],
	events: [2, 3].map((pPenId) => ({
		tStartMs: 0,
		dDurationMs: 1000,
		wpWinPosId: 2,
		wsWinStyleId: 1,
		segs: [
			{ utf8: "\u200b", pPenId: 1 },
			{ utf8: "A", pPenId },
			{ utf8: "\u200b\n\u200b", pPenId: 1 },
			{ utf8: "B", pPenId },
		],
	})),
};

test("static text decoration becomes one plain cue per interval without modifying the authored track", () => {
	const source = structuredClone(outlined);
	source.events.push({ ...source.events[0], tStartMs: 1000, segs: [{ utf8: "Pink", pPenId: 4 }] });
	const original = structuredClone(source);
	assert.deepEqual(flattenCaptionStyles(source), {
		events: [
			{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "A\nB" }] },
			{ tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: "Pink" }] },
		],
	});
	assert.deepEqual(source, original);
});

test("one positioned, animated, overlapping or hidden cue protects the whole authored track", () => {
	const cue = { ...outlined.events[0], tStartMs: 1000, segs: [{ utf8: "C", pPenId: 2 }] };
	for (const last of [
		{ ...cue, wpWinPosId: 1 },
		{ ...cue, wWinId: 1 },
		{ ...cue, aAppend: 1 },
		{ ...cue, tStartMs: 500 },
		{ ...cue, tStartMs: 0 },
		{ ...cue, segs: [{ utf8: "C", pPenId: 1 }] },
		{ ...cue, segs: [{ utf8: "C", pPenId: 2, tOffsetMs: 50 }] },
		{ ...cue, segs: [...cue.segs, { utf8: "D", pPenId: 4 }] },
		{ ...cue, segs: [{ utf8: "A\nB", pPenId: 4 }] },
	]) {
		const track = { ...outlined, events: [...outlined.events, last] };
		assert.equal(flattenCaptionStyles(track), track);
	}
});

test("styled translations retain the original layers, pens, timing and window positions", async () => {
	const cue = {
		tStartMs: 100,
		dDurationMs: 800,
		wsWinStyleId: 2,
		wpWinPosId: 1,
		segs: [
			{ utf8: "\u200b", pPenId: 0 },
			{ utf8: "歌", pPenId: 1 },
		],
	};
	const source = {
		pens: [{ foForeAlpha: 0 }, { foForeAlpha: 255 }],
		wpWinPositions: [
			{ ahHorPos: 90, avVerPos: 50 },
			{ ahHorPos: 50, avVerPos: 80, rcRows: 2 },
		],
		events: [cue, { ...cue, tStartMs: 900 }, { ...cue, wpWinPosId: 0 }, { ...cue, segs: [{ utf8: "hidden", pPenId: 0 }] }],
	};
	const original = structuredClone(source);
	assert.ok(styledTrack(source));
	const dual = await translateStyledTrack(
		source,
		async (texts) => {
			assert.deepEqual(texts, ["歌"]);
			return ["song"];
		},
		"before",
		true,
	);
	assert.deepEqual(source, original);
	assert.deepEqual(dual.events?.slice(0, 4), source.events);
	assert.equal(dual.events?.length, 7);
	assert.deepEqual(dual.events?.[4], { ...cue, wpWinPosId: 2, segs: [{ utf8: "song", pPenId: 1 }] });
	assert.equal(dual.events?.[5].wpWinPosId, 2);
	assert.equal(dual.wpWinPositions?.[1].rcRows, 3);
	assert.equal(dual.wpWinPositions?.[2].avVerPos, 70);
	assert.equal(dual.wpWinPositions?.[3].ahHorPos, 70);
	const single = await translateStyledTrack(source, async () => ["song"], "replace", false);
	assert.equal(single.events?.length, 4);
	assert.deepEqual(single.events?.[0], { ...cue, segs: [{ utf8: "song", pPenId: 1 }] });
	assert.deepEqual(single.events?.[3], source.events[3]);
	const both = await translateStyledTrack(
		source,
		async () => ["song"],
		"after",
		false,
		async () => ["歌曲"],
	);
	assert.equal(both.events?.[0].segs?.[0].utf8, "歌曲");
	assert.equal(both.events?.[4].segs?.[0].utf8, "song");
});

test("manual captions follow primary timing within 1500 ms, keeping text and source timestamps intact", () => {
	const primary = [
		{ start: 2000, end: 4500, text: "A" },
		{ start: 5000, end: 7500, text: "B" },
	];
	const secondary = [
		{ start: 1500, end: 3900, text: "a" },
		{ start: 6500, end: 9000, text: "b" },
	];
	const events = bilingualEvents(primary, alignSecondaryCues(primary, secondary));
	assert.deepEqual(
		events.map((e) => [e.tStartMs, e.dDurationMs, e.segs[0].utf8]),
		[
			[2000, 2500, "A\na"],
			[5000, 2500, "B\nb"],
		],
	);
	assert.equal(secondary[0].start, 1500);
	for (const cue of [
		{ start: 3501, end: 6000, text: "a" },
		{ start: 2000, end: 6001, text: "b" },
	])
		assert.deepEqual(alignSecondaryCues(primary.slice(0, 1), [cue]), [cue]);
});

test("one long sentence follows multiple shorter lines in either direction without losing internal changes", () => {
	const long = [{ start: 114440, end: 118060, text: "中文" }];
	const short = [
		{ start: 114900, end: 115900, text: "one" },
		{ start: 115900, end: 116940, text: "two" },
		{ start: 116940, end: 118500, text: "three" },
	];
	const aligned = alignSecondaryCues(long, short);
	assert.deepEqual(
		aligned.map((cue) => [cue.start, cue.end]),
		[
			[114440, 115900],
			[115900, 116940],
			[116940, 118060],
		],
	);
	assert.deepEqual(
		bilingualEvents(long, aligned).map((event) => event.segs[0].utf8),
		["中文\none", "中文\ntwo", "中文\nthree"],
	);
	assert.deepEqual(alignSecondaryCues(short, long), [{ start: 114900, end: 118500, text: "中文" }]);
});

test("rapid cues, gaps, unequal sentence splits and overlapping speakers stay ordered", () => {
	const main = [0, 1000, 2000, 3000].map((start) => ({ start, end: start + 1000, text: "main" }));
	const delayed = main.map(({ start, end }) => ({ start: start + 600, end: end + 600, text: "sub" }));
	assert.deepEqual(
		alignSecondaryCues(main, delayed).map((c) => c.start),
		[0, 1000, 2000, 3000],
	);
	assert.deepEqual(alignSecondaryCues(main, [main[0], main[2], main[3]]), [main[0], main[2], main[3]]);
	const split = [
		{ start: 0, end: 500, text: "first" },
		{ start: 500, end: 1000, text: "next" },
	];
	assert.deepEqual(alignSecondaryCues(main.slice(0, 1), split), split);
	const afterSplit = alignSecondaryCues(main, [...split, ...delayed.slice(1)]);
	assert.deepEqual(
		afterSplit.map((cue) => cue.start),
		[0, 500, 1000, 2000, 3000],
	);
	const overlap = [
		{ start: 50, end: 1200, text: "first" },
		{ start: 850, end: 1800, text: "next" },
	];
	assert.deepEqual(alignSecondaryCues(main, overlap), overlap);
});

test("subtitle choices include Singapore and preserve new tracks with their actual sources", () => {
	const choices = subtitleChoices({
		captionTracks: [{ languageCode: "en-NZ" }, { languageCode: "fr-CH", kind: "asr" }],
		translationLanguages: [{ languageCode: "fr-BE" }],
	});
	for (const code of ["zh-SG", "zh-Hans:translate", "en:asr", "en-NZ", "fr-CH:asr", "fr-BE:translate"])
		assert.ok(choices.has(code), code);
	assert.ok(!choices.has("zh-SG:translate"));
	assert.ok(!choices.has("en-NZ:asr"));
	const names = new Intl.DisplayNames("zh-CN", { type: "language" });
	assert.match(captionName(names, "zh-sg"), /新加坡/);
	assert.match(captionName(names, "en-NZ"), /新西兰/);
	assert.equal(captionName(names, "invalid_code"), "invalid_code");
});

test("exact Chinese regions beat same-script fallbacks without crossing scripts or sources", () => {
	const tracks = ["zh-TW", "zh-CN", "zh-SG"].map((languageCode) => ({ languageCode }));
	assert.equal(preferredTrack(tracks, ["zh-sg"]), tracks[2]);
	assert.equal(preferredTrack(tracks.slice(0, 2), ["zh-SG"]), tracks[1]);
	assert.equal(preferredTrack(tracks.slice(2), ["zh-Hans"]), tracks[2]);
	assert.equal(preferredTrack(tracks.slice(2), ["zh-CN"]), tracks[2]);
	assert.equal(preferredTrack(tracks.slice(2), ["zh-Hant"]), undefined);
	assert.equal(preferredTrack(tracks, ["zh-SG:asr"]), undefined);
	assert.equal(captionSide("zh-SG", ["zh-TW"], ["zh-CN"]), "secondary");
	assert.equal(captionSide("zh-SG", ["zh-SG"], ["zh-CN"]), "primary");
});

test("external caption choices rank by locale, source and priority, with primary winning ties", () => {
	assert.equal(captionSide("zh-TW", ["zh"], ["en", "zh-Hant"]), "secondary");
	assert.equal(captionSide("ja:asr", ["ja"], ["en", "ja:asr"]), "secondary");
	assert.equal(captionSide("en:translate", ["en:translate"], ["en"]), "primary");
	assert.equal(captionSide("en", ["zh", "en"], ["en"]), "secondary");
	assert.equal(captionSide("ja", ["ja"], ["ja"]), "primary");
	assert.equal(captionSide("de", ["ja"], ["en"]), "primary");
	const code = captionCode({ languageCode: "ja", kind: "asr", translationLanguage: { languageCode: "en" } });
	assert.equal(code, "en:translate");
	assert.deepEqual(promoteCaption(["ja", "en", "en:translate", "en:asr"], code), ["en:translate", "ja", "en", "en:asr"]);
});

test("subtitle priorities preserve order, variants and explicit speech recognition", () => {
	const tracks = [{ languageCode: "en", kind: "asr" }, { languageCode: "zh-TW" }, { languageCode: "en" }];
	assert.equal(preferredTrack(tracks, ["ja", "zh", "en"]), tracks[1]);
	assert.equal(preferredTrack(tracks, ["zh-Hant"]), tracks[1]);
	assert.equal(preferredTrack(tracks, ["en"]), tracks[2]);
	assert.equal(preferredTrack(tracks, ["en:asr"]), tracks[0]);
	assert.equal(preferredTrack(tracks, ["zh:asr"]), undefined);
	assert.equal(preferredTrack(tracks, ["zh", "zh:translate"]), tracks[1]);
	assert.equal(preferredTrack(tracks, ["ja", "zh:translate", "en"]), "zh");
	assert.equal(preferredTrack(tracks, ["zh:translate", "zh"]), "zh");
	for (const key of [
		"player.settings.subtitleSourceLanguages",
		"player.settings.subtitleLanguages",
		"player.settings.secondaryLanguages",
	]) {
		assert.deepEqual(parseSettings({ [key]: ["zh", "en", "zh"] }, true), { [key]: ["zh", "en"] });
		assert.throws(() => parseSettings({ [key]: ["en:invalid"] }, true));
	}
});

test("unequal cue counts, overlaps and real gaps follow both independent timelines", () => {
	const events = bilingualEvents(
		[
			{ start: 6020, end: 8240, text: "A" },
			{ start: 8840, end: 12140, text: "B" },
		],
		[
			{ start: 6040, end: 8020, text: "a" },
			{ start: 8780, end: 9500, text: "b" },
			{ start: 9400, end: 11500, text: "c" },
		],
	);
	assert.deepEqual(
		events.map((e) => [e.tStartMs, e.dDurationMs, e.segs[0].utf8]),
		[
			[6020, 20, "A"],
			[6040, 1980, "A\na"],
			[8020, 220, "A"],
			[8780, 60, "b"],
			[8840, 560, "B\nb"],
			[9400, 100, "B\nb\nc"],
			[9500, 2000, "B\nc"],
			[11500, 640, "B"],
		],
	);
});

test("simple source priorities apply once, respect manual selection, and work with translation off", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const location = new URL("https://www.youtube.com/watch?v=HNIypYrVlkA");
	const globals = { __IS_DEV__: false, location, window: { setTimeout, clearTimeout } };
	Object.assign(globalThis, globals);
	const { default: config } = await import("../src/inject/config");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const {
		default: plugins,
		selectPreferredSubtitle,
		selectSubtitleTrack,
		rememberSubtitleLanguage,
	} = await import("../src/inject/plugins/player-subtitle-language");
	const saved = config.config;
	t.after(() => {
		config.config = saved;
		videoPlayer.player = null;
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	config.config = {
		...saved,
		"player.settings.subtitleTranslation": false,
		"player.settings.subtitleSourceLanguages": ["de", "ja:asr", "en"],
		"player.settings.subtitleLanguages": ["ja"],
		"player.settings.secondaryLanguages": ["zh-TW"],
	};
	const tracks = [{ languageCode: "ja" }, { languageCode: "en-US" }, { languageCode: "ja", kind: "asr" }];
	let current = tracks[0];
	let on = false;
	videoPlayer.player = {
		classList: { contains: () => false },
		isSubtitlesOn: () => on,
		getVideoData: () => ({ video_id: location.searchParams.get("v") }),
		getOption: (_: string, key: string) => (key === "tracklist" ? tracks : current),
		setOption: (_: string, __: string, track: typeof current) => {
			current = track;
		},
	} as unknown as typeof videoPlayer.player;
	selectPreferredSubtitle(true);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[0]);
	on = true;
	selectPreferredSubtitle();
	t.mock.timers.tick(500);
	assert.equal(current, tracks[2]);
	rememberSubtitleLanguage();
	current = tracks[1];
	t.mock.timers.tick(1);
	selectPreferredSubtitle();
	t.mock.timers.tick(500);
	assert.equal(current, tracks[1]);
	location.search = "?v=nXqN519Z4Io";
	selectPreferredSubtitle();
	selectSubtitleTrack(tracks[0]);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[0]);
	assert.deepEqual(config.config["player.settings.subtitleSourceLanguages"], ["de", "ja:asr", "en"]);
	const previous = config.config;
	config.config = { ...previous, "player.settings.subtitleSourceLanguages": ["fr", "en"] };
	const plugin = plugins["player.settings.subtitleLanguages"];
	plugin.configUpdate(previous, config.config);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[1]);
	const simple = config.config;
	config.config = { ...simple, "player.settings.subtitleCustom": true };
	plugin.configUpdate(simple, config.config);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[0]);
	config.config = simple;
	plugin.configUpdate({ ...simple, "player.settings.subtitleCustom": true }, simple);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[1]);
});

test("simple mode restores legacy per-video tracks, ignores stale reads and keeps advanced priorities independent", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const id = "HNIypYrVlkA";
	const location = new URL("https://www.youtube.com/watch?v=" + id);
	const globals = { __IS_DEV__: false, location, window: { setTimeout, clearTimeout } };
	Object.assign(globalThis, globals);
	const { default: config } = await import("../src/inject/config");
	const { default: memory } = await import("../src/inject/memory");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { selectPreferredSubtitle, rememberSubtitleLanguage, selectSubtitleTrack } =
		await import("../src/inject/plugins/player-subtitle-language");
	const saved = config.config;
	t.after(() => {
		config.config = saved;
		videoPlayer.player = null;
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	config.config = {
		...saved,
		"player.settings.subtitleCustom": false,
		"player.settings.saveSubtitleLanguageByVideo": true,
		"player.settings.subtitleSourceLanguages": [],
		"player.settings.subtitleLanguages": ["en"],
	};
	const tracks = [
		{ languageCode: "en", vss_id: ".en" },
		{ languageCode: "ja", kind: "asr", vss_id: "a.ja" },
	];
	const translationLanguage = { languageCode: "zh-TW" };
	let current = tracks[0];
	videoPlayer.player = {
		classList: { contains: () => false },
		isSubtitlesOn: () => true,
		getVideoData: () => ({ video_id: location.searchParams.get("v") }),
		getOption: (_: string, key: string) =>
			key === "tracklist" ? tracks : key === "translationLanguages" ? [translationLanguage] : current,
		setOption: (_: string, __: string, track: typeof current) => {
			current = track;
		},
	} as unknown as typeof videoPlayer.player;
	let value = encodeURIComponent(JSON.stringify({ ...tracks[1], translationLanguage: "zh-TW" }));
	const read = t.mock.method(memory, "get", async () => value);
	const write = t.mock.method(memory, "setMany", async () => true);
	selectPreferredSubtitle(true);
	selectPreferredSubtitle();
	assert.equal(read.mock.callCount(), 0);
	t.mock.timers.tick(500);
	await Promise.resolve();
	assert.deepEqual(current, { ...tracks[1], translationLanguage });
	assert.equal(read.mock.callCount(), 1);
	assert.deepEqual(read.mock.calls[0].arguments, ["video_" + id, "l", "local"]);
	assert.equal(write.mock.callCount(), 0);

	rememberSubtitleLanguage();
	current = tracks[0];
	t.mock.timers.tick(1);
	assert.deepEqual(write.mock.calls[0].arguments, [
		[
			{
				channelId: "video_" + id,
				key: "l",
				value: encodeURIComponent(JSON.stringify({ languageCode: "en", kind: "", vss_id: ".en", translationLanguage: "" })),
			},
		],
		"local",
	]);
	selectPreferredSubtitle(true);
	t.mock.timers.tick(500);
	selectSubtitleTrack(tracks[0]);
	await Promise.resolve();
	assert.equal(current, tracks[0]);
	assert.equal(write.mock.callCount(), 2);
	selectPreferredSubtitle(true);
	t.mock.timers.tick(500);
	location.search = "?v=TC80uw4HgCw";
	await Promise.resolve();
	assert.equal(current, tracks[0]);

	value = encodeURIComponent(JSON.stringify({ languageCode: "fr" }));
	config.config["player.settings.subtitleSourceLanguages"] = ["ja:asr"];
	selectPreferredSubtitle(true);
	t.mock.timers.tick(500);
	await Promise.resolve();
	assert.equal(current, tracks[1]);
	const reads = read.mock.callCount();
	config.config["player.settings.subtitleCustom"] = true;
	selectPreferredSubtitle(true);
	t.mock.timers.tick(500);
	assert.equal(current, tracks[0]);
	selectSubtitleTrack(tracks[0]);
	assert.equal(read.mock.callCount(), reads);
	assert.equal(write.mock.callCount(), 2);
});

test("following YouTube keeps the requested source, uses available translations and never promotes a track", async (t) => {
	const location = new URL("https://www.youtube.com/watch");
	const globals = {
		__IS_DEV__: false,
		location,
		window: { XMLHttpRequest: class {}, clearTimeout, ytcfg: { get: (key: string) => (key === "HL" ? "zh_TW" : undefined) } },
		localStorage: { setItem() {}, removeItem() {} },
	};
	Object.assign(globalThis, globals);
	const { default: plugins } = await import("../src/inject/plugins/translate-timedtext");
	const { default: config } = await import("../src/inject/config");
	const { default: hooker } = await import("../src/inject/xmlHttpRequestHooker");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { clearSubtitleCache } = await import("../src/inject/util/insightsSubtitles");
	const { cycleSubtitleTrack, selectPreferredSubtitle } = await import("../src/inject/plugins/player-subtitle-language");
	const plugin = plugins["player.settings.secondaryLanguages"];
	const saved = config.config;
	config.config = {
		...saved,
		"player.settings.subtitleTranslation": true,
		"comment.targetLanguage": "auto",
		"player.settings.subtitleLanguages": ["ru"],
		"player.settings.secondaryLanguages": ["ko"],
		"player.settings.subtitleCustom": false,
	};
	t.after(() => {
		plugin.disable?.();
		clearSubtitleCache();
		config.config = saved;
		videoPlayer.player = null;
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const requests: string[] = [];
	let unavailable = false;
	const line = (utf8: string, start = 0) => ({ tStartMs: start, dDurationMs: 1200, segs: [{ utf8 }] });
	t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
		if (options.body) {
			const [[texts, from, to]] = JSON.parse(String(options.body));
			requests.push(from + ">" + to);
			return Response.json([texts.map((s: string) => "translated " + s), [from]]);
		}
		const source = new URL(url);
		const lang = source.searchParams.get("lang")!;
		requests.push(lang);
		if (unavailable) return new Response("", { status: 404 });
		if (source.searchParams.get("v") === "eB90el6Zb_k")
			return Response.json({
				events: [
					{ ...line("ja", 149056), wpWinPosId: 1 },
					{ ...line("zh-TW", 149056), wpWinPosId: 2 },
				],
			});
		return Response.json({ events: [line(lang)] });
	});
	plugin.enable?.();
	// Minimal JSON3 fixtures from the observed track combinations. Network calls are stubbed.
	async function play(id: string, codes: string[], source: string, start = 0) {
		location.search = "?v=" + id;
		const tracks = codes.map((code) => {
			const [languageCode, kind] = code.split(":");
			return {
				languageCode,
				kind,
				vssId: code,
				baseUrl: location.origin + "/api/timedtext?v=" + id + "&lang=" + languageCode + (kind ? "&kind=" + kind : ""),
			};
		});
		const track = tracks.find((item) => item.vssId === source)!;
		videoPlayer.player = {
			isSubtitlesOn: () => false,
			getPlayerResponse: () => ({
				videoDetails: { videoId: id },
				captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
			}),
		} as unknown as typeof videoPlayer.player;
		const data = { events: [line(track.languageCode, start)] };
		const result = await hooker.hooks.translateTimedtext.handler(data, track.baseUrl, {} as XMLHttpRequest);
		return result.events.map((e: { segs: { utf8: string }[] }) => e.segs[0].utf8).join("\n");
	}
	const languages = ["zh-TW", "ja", "en"];
	assert.equal(await play("HNIypYrVlkA", languages, "en"), "zh-TW\nen");
	assert.equal(await play("HNIypYrVlkA", languages, "ja"), "zh-TW\nja");
	assert.equal(await play("HNIypYrVlkA", languages, "zh-TW"), "zh-TW");
	assert.equal(await play("eB90el6Zb_k", ["ja", "zh-TW"], "ja", 149123), "ja\nzh-TW");
	assert.deepEqual(requests, ["zh-TW", "zh-TW"]);
	config.config["player.settings.subtitleTarget"] = "en";
	assert.equal(await play("m-bvW4pKT68", ["zh", "en"], "zh"), "en\nzh");
	config.config["player.settings.subtitleSwap"] = true;
	assert.equal(await play("dQw4w9WgXcQ", ["en", "ja", "en:asr"], "ja"), "ja\nen");
	config.config["player.settings.subtitleBilingual"] = false;
	assert.equal(await play("OWDcn7hl16A", ["ja", "en"], "ja"), "en");
	config.config["player.settings.subtitleBilingual"] = true;
	config.config["player.settings.subtitleTarget"] = "global";
	config.config["player.settings.subtitleSwap"] = false;
	assert.equal(await play("TC80uw4HgCw", ["ja:asr", "uk", "id"], "ja:asr"), "translated ja\nja");
	assert.equal(requests.at(-1), "ja>zh-TW");
	config.config["player.settings.subtitleTarget"] = "ja";
	assert.equal(await play("nXqN519Z4Io", ["ja", "ja:asr"], "ja"), "ja");
	assert.equal(requests.at(-1), "ja>zh-TW");
	clearSubtitleCache();
	unavailable = true;
	assert.equal(await play("HNIypYrVlkA", languages, "en"), "translated en\nen");
	assert.deepEqual(requests.slice(-2), ["ja", "en>ja"]);
	unavailable = false;
	config.config["player.settings.subtitlePreferNative"] = false;
	config.config["player.settings.subtitleSwap"] = true;
	assert.equal(await play("HNIypYrVlkA", languages, "en"), "en\ntranslated en");
	assert.equal(requests.at(-2), "en>ja");
	location.search = "?v=qeMFqkcPYcg";
	const { secondaryLineCount } = await import("../src/inject/util/captionTranslation");
	const positioned = {
		wsWinStyles: [{}, { juJustifCode: 2 }],
		wpWinPositions: [{}, { apPoint: 6, ahHorPos: 3, avVerPos: 100 }],
		events: [{ ...line("song", 36500), wpWinPosId: 1, wsWinStyleId: 1 }],
	};
	const composed = await hooker.hooks.translateTimedtext.handler(
		positioned,
		"/api/timedtext?v=qeMFqkcPYcg&lang=en",
		{} as XMLHttpRequest,
	);
	assert.deepEqual(composed.events, [line("song\ntranslated song", 36500)]);
	assert.equal(secondaryLineCount(["song", "translated song"]), 1);
	// When Shorts has already requested our target, ask YouTube for the source once.
	location.href = "https://www.youtube.com/shorts/HNIypYrVlkA";
	config.config["player.settings.subtitleSwap"] = false;
	config.config["player.settings.subtitleTarget"] = "zh-CN";
	const shortsHook = hooker.hooks.translateTimedtext;
	const url = "/api/timedtext?v=HNIypYrVlkA&lang=en&tlang=zh-Hans&sig=a%2Fb%20c";
	const original = url.replace("&tlang=zh-Hans", "");
	assert.equal(shortsHook.rewriteUrl?.(url), original);
	assert.equal(shortsHook.rewriteUrl?.(original + "&tlang=zh-CN"), original);
	assert.equal(shortsHook.rewriteUrl?.(url.replace("zh-Hans", "ko")), url.replace("zh-Hans", "ko"));
	assert.equal(shortsHook.rewriteUrl?.(url + "&sq=1"), url + "&sq=1");
	assert.equal(shortsHook.rewriteUrl?.("https://example.org" + url), "https://example.org" + url);
	const bilingual = await shortsHook.handler({ events: [line("short")] }, original, {} as XMLHttpRequest);
	assert.equal(bilingual.events[0].segs[0].utf8, "translated short\nshort");
	config.config["player.settings.subtitleBilingual"] = false;
	assert.equal(shortsHook.rewriteUrl?.(url), url);
	config.config["player.settings.subtitleBilingual"] = true;
	config.config["player.settings.subtitleTranslation"] = false;
	assert.equal(shortsHook.rewriteUrl?.(url), url);
	config.config["player.settings.subtitleTranslation"] = true;
	config.config["comment.neverTranslateLanguages"] = ["en"];
	assert.equal(shortsHook.rewriteUrl?.(url), url);
	location.href = "https://www.youtube.com/watch?v=HNIypYrVlkA";
	assert.equal(shortsHook.rewriteUrl?.(url), url);
	assert.equal(await play("HNIypYrVlkA", languages, "en"), "en");
	const tracks = [{ languageCode: "ja" }, { languageCode: "en" }];
	let active = tracks[0];
	videoPlayer.player = {
		isSubtitlesOn: () => true,
		getOption: (_: string, key: string) => (key === "tracklist" ? tracks : active),
		setOption: (_: string, __: string, track: typeof active) => {
			active = track;
		},
	} as unknown as typeof videoPlayer.player;
	selectPreferredSubtitle(true);
	assert.ok(cycleSubtitleTrack()?.hasTracks);
	assert.equal(active.languageCode, "en");
	assert.deepEqual(config.config["player.settings.subtitleLanguages"], ["ru"]);
	assert.deepEqual(config.config["player.settings.secondaryLanguages"], ["ko"]);
	videoPlayer.player = null;
	config.config["player.settings.subtitleTranslation"] = false;
	plugin.enable?.();
	assert.equal(hooker.hooks.translateTimedtext, undefined);
});

test("native selection keeps the original ranking rules outside the translation target and respects single-track mode", async () => {
	const { routeNativeCaption } = await import("../src/inject/util/captionTranslation");
	const { default: defaults } = await import("../src/defaultConfig");
	const settings = {
		...defaults,
		"player.settings.subtitleCustom": true,
		"player.settings.secondaryEnabled": true,
		"player.settings.subtitleLanguages": ["ja"],
		"player.settings.secondaryLanguages": ["en", "ja:asr"],
	};
	const japanese = { languageCode: "ja" };
	assert.equal(routeNativeCaption("HNIypYrVlkA", "en", japanese, "zh-CN", settings), "secondary");
	assert.equal(routeNativeCaption("HNIypYrVlkA", "de", japanese, "zh-CN", settings), "primary");
	assert.equal(routeNativeCaption("HNIypYrVlkA", "ja:asr", japanese, "zh-CN", settings), "primary");
	settings["player.settings.secondaryEnabled"] = false;
	assert.equal(routeNativeCaption("HNIypYrVlkA", "en", "zh-CN", "zh-CN", settings), "primary");
});

test("native menu changes the translation source, but a matching language replaces only the primary", async (t) => {
	const id = "HNIypYrVlkA";
	const location = new URL("https://www.youtube.com/watch?v=" + id);
	const globals = {
		__IS_DEV__: false,
		location,
		window: { XMLHttpRequest: class {}, setTimeout, clearTimeout },
		localStorage: { setItem() {}, removeItem() {} },
	};
	Object.assign(globalThis, globals);
	const { default: config } = await import("../src/inject/config");
	const { default: plugins } = await import("../src/inject/plugins/translate-timedtext");
	const { default: hooker } = await import("../src/inject/xmlHttpRequestHooker");
	const { default: bridge } = await import("../src/inject/wirelessRedstone");
	const { rememberSubtitleLanguage } = await import("../src/inject/plugins/player-subtitle-language");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { clearSubtitleCache } = await import("../src/inject/util/insightsSubtitles");
	const { rankedCaptions } = await import("../src/inject/util/captionTranslation");
	const saved = config.config;
	const primary = ["zh-CN:translate", "ja", "de"];
	config.config = {
		...saved,
		"player.settings.subtitleCustom": true,
		"player.settings.secondaryEnabled": true,
		"player.settings.subtitleTarget": "zh-CN",
		"player.settings.subtitleLanguages": primary,
		"player.settings.secondaryLanguages": ["en", "zh-TW"],
	};
	const plugin = plugins["player.settings.secondaryLanguages"];
	plugin.enable?.();
	t.after(() => {
		videoPlayer.player = null;
		plugin.disable?.();
		clearSubtitleCache();
		config.config = saved;
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const tracks = ["en", "ja", "zh-TW", "de", "fr"].map((languageCode) => ({
		languageCode,
		vssId: "." + languageCode,
		baseUrl: location.origin + "/api/timedtext?v=" + id + "&lang=" + languageCode,
	}));
	let active = tracks[0];
	const reloads: string[] = [];
	videoPlayer.player = {
		isSubtitlesOn: () => true,
		classList: { contains: () => false },
		getVideoData: () => ({ video_id: id }),
		getOptions: () => ["reload"],
		getOption: (_: string, key: string) => (key === "tracklist" ? tracks : active),
		setOption: (...args: unknown[]) => {
			assert.deepEqual(args, ["captions", "reload", true]);
			reloads.push(active.languageCode);
		},
		getPlayerResponse: () => ({
			videoDetails: { videoId: id },
			captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
		}),
	} as unknown as typeof videoPlayer.player;
	const updates: string[] = [];
	t.mock.method(bridge, "send", (type: string, { settings }: { settings: Record<string, string[]> }) => {
		assert.equal(type, "setConfig");
		updates.push(...Object.keys(settings));
		Object.assign(config.config, settings);
	});
	const translations: string[] = [];
	t.mock.method(globalThis, "fetch", async (_: string, options: RequestInit) => {
		const [[texts, from, to]] = JSON.parse(String(options.body));
		translations.push(from + ">" + to);
		return Response.json([texts.map((text: string) => "translated " + text), [from]]);
	});
	async function choose(track: typeof active, translated?: string) {
		rememberSubtitleLanguage();
		active = translated ? Object.assign({}, track, { translationLanguage: { languageCode: translated } }) : track;
		await new Promise((resolve) => setTimeout(resolve, 0));
		const data = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: translated ?? track.languageCode }] }] };
		const result = await hooker.hooks.translateTimedtext.handler(
			data,
			track.baseUrl + (translated ? "&tlang=" + translated : ""),
			{} as XMLHttpRequest,
		);
		return result.events[0].segs[0].utf8;
	}
	assert.equal(await choose(tracks[1]), "translated ja\nja");
	assert.deepEqual(config.config["player.settings.subtitleLanguages"], primary);
	assert.deepEqual(config.config["player.settings.secondaryLanguages"], ["ja", "en", "zh-TW"]);
	assert.equal(await choose(tracks[2]), "zh-TW\nja");
	assert.equal(config.config["player.settings.secondaryEnabled"], true);
	assert.deepEqual(config.config["player.settings.secondaryLanguages"], ["ja", "en", "zh-TW"]);
	// Both choices already lead their lists, so no storage event will redraw the captions.
	assert.equal(await choose(tracks[1]), "translated ja\nja");
	assert.equal(await choose(tracks[2]), "zh-TW\nja");
	assert.deepEqual(reloads, ["ja", "zh-TW"]);
	assert.equal(await choose(tracks[3]), "translated de\nde");
	assert.equal(config.config["player.settings.subtitleLanguages"][0], "zh-TW");
	assert.equal(await choose(tracks[3], "fr"), "translated fr\nfr");
	assert.deepEqual(translations, ["ja>zh-CN", "ja>zh-CN", "de>zh-CN", "fr>zh-CN"]);
	assert.deepEqual(updates, [
		"player.settings.secondaryLanguages",
		"player.settings.subtitleLanguages",
		"player.settings.secondaryLanguages",
		"player.settings.secondaryLanguages",
	]);
	location.search = "?v=BBBBBBBBBBB";
	assert.equal(rankedCaptions(tracks, active, config.config).primary, tracks[2]);
});

test("native bilingual playback uses only native tracks and leaves the export cache intact", async (t) => {
	const videoId = "AAAAAAAAAAA";
	const location = new URL("https://www.youtube.com/watch?v=" + videoId);
	const globals = { __IS_DEV__: false, location, window: { XMLHttpRequest: class {} }, localStorage: { setItem() {}, removeItem() {} } };
	Object.assign(globalThis, globals);
	const { default: plugins } = await import("../src/inject/plugins/translate-timedtext");
	const { default: config } = await import("../src/inject/config");
	const { default: hooker } = await import("../src/inject/xmlHttpRequestHooker");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { clearSubtitleCache, exportSubtitles } = await import("../src/inject/util/insightsSubtitles");
	const plugin = plugins["player.settings.secondaryLanguages"];
	const saved = config.config;
	const tracks = ["en", "zh-TW", "ja"].map((languageCode) => ({
		languageCode,
		vssId: "." + languageCode,
		baseUrl: location.origin + "/api/timedtext?v=" + videoId + "&lang=" + languageCode,
	}));
	videoPlayer.player = {
		isSubtitlesOn: () => false,
		getPlayerResponse: () => ({ videoDetails: { videoId }, captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } } }),
	} as unknown as typeof videoPlayer.player;
	t.after(() => {
		plugin.disable?.();
		clearSubtitleCache();
		videoPlayer.player = null;
		config.config = saved;
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	config.config = { ...saved, "player.settings.subtitleCustom": true };
	config.config["player.settings.subtitleLanguages"] = ["zh"];
	config.config["player.settings.secondaryLanguages"] = ["en"];
	config.config["player.settings.secondaryEnabled"] = true;
	const requests: string[] = [];
	t.mock.method(globalThis, "fetch", async (url: string) => {
		requests.push(url);
		const language = new URL(url).searchParams.get("lang");
		return Response.json({ events: [{ tStartMs: language === "en" ? 500 : 0, dDurationMs: 1000, segs: [{ utf8: language }] }] });
	});
	plugin.enable?.();
	const data = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "ja" }] }] };
	const result = await hooker.hooks.translateTimedtext.handler(data, tracks[2].baseUrl, {} as XMLHttpRequest);
	assert.equal(result.events[0].segs[0].utf8, "zh-TW\nen");
	assert.equal(result.events.length, 1);
	assert.equal(result.events[0].dDurationMs, 1000);
	assert.equal(requests.length, 2);
	assert.ok(requests.every((url) => new URL(url).pathname === "/api/timedtext" && !new URL(url).searchParams.has("tlang")));
	assert.deepEqual(
		await exportSubtitles(videoPlayer.player, {
			videoId,
			languageCode: "ja",
			vssId: ".ja",
			kind: "",
			target: "",
			format: "txt",
			mode: "original",
		}),
		{ text: "ja\n" },
	);
	assert.equal(requests.length, 2);
	config.config["player.settings.secondaryLanguages"] = ["zh", "ko"];
	const single = await hooker.hooks.translateTimedtext.handler(data, tracks[2].baseUrl, {} as XMLHttpRequest);
	assert.equal(single.events[0].segs[0].utf8, "zh-TW");
	config.config["player.settings.subtitleLanguages"] = [];
	config.config["player.settings.secondaryLanguages"] = ["en"];
	const current = await hooker.hooks.translateTimedtext.handler(data, tracks[2].baseUrl, {} as XMLHttpRequest);
	assert.equal(current.events[0].segs[0].utf8, "ja\nen");
	config.config["player.settings.secondaryLanguages"] = ["fr:translate"];
	const translated = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "fr" }] }] };
	const dual = await hooker.hooks.translateTimedtext.handler(translated, tracks[2].baseUrl + "&tlang=fr", {} as XMLHttpRequest);
	assert.equal(dual.events[0].segs[0].utf8, "ja\nfr");
	config.config["player.settings.secondaryLanguages"] = ["en"];
	const styled = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "歌", pPenId: 1 }] }] };
	const native = await hooker.hooks.translateTimedtext.handler(styled, tracks[2].baseUrl, {} as XMLHttpRequest);
	assert.deepEqual(native.events[0], styled.events[0]);
	assert.equal(native.events[1].segs[0].utf8, "en");
	config.config["player.settings.secondaryEnabled"] = false;
	plugin.enable?.();
	assert.equal(Object.hasOwn(hooker.hooks, "translateTimedtext"), false);

	const noStyle = config.config;
	config.config = { ...noStyle, "player.settings.subtitleStyle": true };
	assert.equal(plugin.configUpdate?.(noStyle, config.config), true);
	plugin.enable?.();
	const hook = hooker.hooks.translateTimedtext;
	const plain = await hook.handler(outlined, tracks[2].baseUrl, {} as XMLHttpRequest);
	assert.deepEqual(plain.events, [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "A\nB" }] }]);
	assert.deepEqual(
		await exportSubtitles(videoPlayer.player, {
			videoId,
			languageCode: "ja",
			vssId: ".ja",
			kind: "",
			target: "",
			format: "json3",
			mode: "original",
		}),
		{ text: JSON.stringify(outlined) },
	);
	config.config["player.settings.subtitleCustom"] = false;
	config.config["player.settings.subtitleTranslation"] = false;
	assert.deepEqual(await hook.handler(outlined, tracks[2].baseUrl, {} as XMLHttpRequest), plain);
	config.config["player.settings.subtitleCustom"] = true;
	config.config["player.settings.secondaryEnabled"] = true;
	config.config["player.settings.secondaryLanguages"] = ["ja"];
	const english = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "en" }] }] };
	const paired = await hook.handler(english, tracks[0].baseUrl, {} as XMLHttpRequest);
	assert.equal(paired.events[0].segs[0].utf8, "en\nA\nB");
	assert.equal(requests.length, 2);
});
