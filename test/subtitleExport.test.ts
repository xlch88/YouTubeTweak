import test from "node:test";
import assert from "node:assert/strict";
import { formatAss, formatSubtitles, parseCues, type SubtitleRequest } from "../src/util/subtitleExport";
import { clearSubtitleCache, exportSubtitles, rememberSubtitles } from "../src/inject/util/insightsSubtitles";

test("ASS preserves simultaneous layers, window anchors and per-segment colors", () => {
	const event = { tStartMs: 1234, dDurationMs: 1000, segs: [{ utf8: "A", pPenId: 1 }, { utf8: "\nB" }] };
	const result = formatAss(
		{
			pens: [{}, { fcForeColor: 0xff8000, foForeAlpha: 128, bAttr: 1 }],
			wpWinPositions: [
				{ apPoint: 8, ahHorPos: 90, avVerPos: 80 },
				{ apPoint: 0, ahHorPos: 25, avVerPos: 10 },
			],
			events: [
				{ id: 5, wpWinPosId: 1 },
				{ ...event, wWinId: 5 },
				{ ...event, wpWinPosId: 0 },
			],
		},
		false,
	);
	assert.equal(result.match(/Dialogue: 1,0:00:01.23,0:00:02.23/g)?.length, 2);
	assert.ok(result.includes("{\\an7\\pos(499,125)}{\\1c&H0080ff&\\1a&H7f&\\b1}A{\\r}\\NB"));
	assert.ok(result.includes("{\\an3\\pos(1697,851)}"));
});

test("ASS uses the video aspect, safe margins and distinct box and glow layers", () => {
	const result = formatAss(
		{
			pens: [{ fsFontStyle: 1, szPenSize: 200, bcBackColor: 0x0000ff, boBackAlpha: 192, etEdgeType: 3, ecEdgeColor: 0xff0000 }],
			wpWinPositions: [{ apPoint: 8, ahHorPos: 100, avVerPos: 100 }],
			events: [{ tStartMs: 0, dDurationMs: 950, segs: [{ utf8: "Box" }] }],
		},
		false,
		4 / 3,
	);
	assert.ok(result.includes("PlayResX: 1440"));
	assert.equal(result.split("\\pos(1411,1058)").length - 1, 2);
	assert.ok(result.includes("\\fnCourier New\\fs68\\3c&Hff0000&\\3a&H3f&"));
	assert.ok(result.includes("\\3c&H0000ff&\\3a&H00&\\bord3\\blur2"));
	assert.equal(result.split("\\fnCourier New\\fs68").length - 1, 2);
});

test("ASS keeps the two shadow passes of a single lyric and hides future syllables only for manual tracks", () => {
	const segs = [{ utf8: "one" }, { utf8: " two", tOffsetMs: 1150 }, { utf8: " three", tOffsetMs: 2310 }];
	const data = {
		pens: [4, 3].map((etEdgeType) => ({ etEdgeType, ecEdgeColor: 0, boBackAlpha: 0, fcForeColor: 48359, foForeAlpha: 254 })),
		events: [0, 1].map((pPenId) => ({ tStartMs: 133, dDurationMs: 3000, pPenId, segs })),
	};
	const result = formatAss(data, false);
	assert.ok(result.includes("\\shad3\\blur3\\ko115"));
	assert.ok(result.includes("\\bord3\\blur2\\ko116"));
	assert.ok(result.includes("\\ko69"));
	assert.ok(!result.includes(",Box,,"));
	assert.ok(!formatAss(data, true).includes("\\ko"));
	assert.ok(formatAss(data, false, 9 / 16).includes("PlayResX: 608"));
});

test("ASS keeps the same CJK metrics across short reveal frames, including transparent punctuation", () => {
	const result = formatAss(
		{
			pens: [254, 1].map((foForeAlpha) => ({ fsFontStyle: 5, szPenSize: 79, foForeAlpha, boBackAlpha: 0 })),
			wpWinPositions: [{ apPoint: 4, ahHorPos: 38, avVerPos: 96 }],
			events: [
				{ tStartMs: 0, dDurationMs: 33, segs: [{ utf8: "星" }, { utf8: "...", pPenId: 1 }] },
				{ tStartMs: 33, dDurationMs: 34, segs: [{ utf8: "星..." }] },
				{ tStartMs: 67, dDurationMs: 500, segs: [{ utf8: "Star" }] },
			],
		},
		false,
	);
	assert.equal(result.split("\\fnComic Sans MS\\fs58").length - 1, 3);
	assert.ok(result.includes("\\fnComic Sans MS\\fs64"));
	assert.ok(result.includes("\\1a&Hfe&"));
	assert.equal(result.split("\\pos(739,1017)").length - 1, 3);
	assert.ok(result.includes("0:00:00.03,0:00:00.07"));
});

test("JSON3 ignores window commands and repeated layers, preserves later repetitions and trims rolling ASR", () => {
	const row = { tStartMs: 120, dDurationMs: 3000, segs: [{ utf8: "\u200b Hi" }, { utf8: " there " }] };
	const data = { events: [{ tStartMs: 0 }, row, row, { tStartMs: 1190, segs: [{ utf8: "\n" }] }, { ...row, tStartMs: 1200 }] };
	assert.deepEqual(parseCues(data, true), [
		{ start: 120, end: 1200, text: "Hi there" },
		{ start: 1200, end: 4200, text: "Hi there" },
	]);
	assert.equal(parseCues(data, false)[0].end, 3120);
	assert.equal(formatSubtitles("vtt", []), "");
});

test("bilingual output aligns by time across missing translations and formats hours, entities and plain text", () => {
	const original = [
		{ start: 0, end: 1300, text: "A < B" },
		{ start: 3600123, end: 3601456, text: "two" },
	];
	const translation = [{ start: 3600123, end: 3601456, text: "二" }];
	assert.equal(
		formatSubtitles("srt", original, translation),
		"1\n00:00:00,000 --> 00:00:01,300\nA &lt; B\n\n2\n01:00:00,123 --> 01:00:01,456\ntwo\n二\n",
	);
	assert.equal(formatSubtitles("vtt", [], translation), "WEBVTT\n\n01:00:00.123 --> 01:00:01.456\n二\n");
	assert.equal(formatSubtitles("txt", original, translation), "A < B\ntwo\n二\n");
});

test("export uses only current tracks, reuses original cues, retries empty responses once and stops on rate limits", async (t) => {
	const videoId = "abv1sWhdeZs";
	const url = "https://www.youtube.com/api/timedtext?v=" + videoId + "&lang=en&kind=asr";
	const options: SubtitleRequest = {
		videoId,
		vssId: "a.en",
		languageCode: "en",
		kind: "asr",
		format: "txt",
		mode: "original",
		target: "zh-Hans",
	};
	const player = {
		getPlayerResponse: () => ({
			videoDetails: { videoId },
			captions: {
				playerCaptionsTracklistRenderer: {
					captionTracks: [{ ...options, isTranslatable: true }],
					translationLanguages: [{ languageCode: "zh-Hans" }],
				},
			},
		}),
		getAudioTrack: () => ({ captionTracks: [{ ...options, url }] }),
	} as unknown as NonNullable<Parameters<typeof exportSubtitles>[0]>;
	Object.assign(globalThis, {
		window: { ytcfg: { get: (key: string) => (key === "INNERTUBE_CLIENT_NAME" ? "WEB" : "test") } },
		location: new URL("https://www.youtube.com/watch?v=" + videoId),
	});
	t.after(() => {
		clearSubtitleCache();
		Reflect.deleteProperty(globalThis, "window");
		Reflect.deleteProperty(globalThis, "location");
	});
	const data = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "Hello" }] }] };
	rememberSubtitles(new URL(url), data);
	data.events[0].segs[0].utf8 = "你好";
	const calls: URL[] = [];
	const responses = [new Response(""), Response.json(data), new Response("", { status: 429 }), new Response(""), new Response("")];
	t.mock.method(globalThis, "fetch", async (input: string) => {
		calls.push(new URL(input));
		return responses.shift();
	});
	assert.deepEqual(await exportSubtitles(player, options), { text: "Hello\n" });
	assert.deepEqual(JSON.parse((await exportSubtitles(player, { ...options, format: "json3" })).text!), {
		events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "Hello" }] }],
	});
	assert.match((await exportSubtitles(player, { ...options, format: "ass" })).text!, /Dialogue: .*Hello/);
	assert.equal(calls.length, 0);
	assert.deepEqual(await exportSubtitles(player, { ...options, mode: "bilingual" }), { text: "Hello\n你好\n" });
	assert.equal(calls.length, 2);
	assert.equal(calls[0].searchParams.get("tlang"), "zh-Hans");
	assert.equal(calls[0].searchParams.get("cver"), "test");
	clearSubtitleCache();
	assert.deepEqual(await exportSubtitles(player, options), { error: "limited" });
	assert.equal(calls.length, 3);
	assert.deepEqual(await exportSubtitles(player, options), { error: "failed" });
	assert.deepEqual(await exportSubtitles(player, { ...options, videoId: "0e3GPea1Tyg" }), { error: "changed" });
	assert.deepEqual(await exportSubtitles(player, { ...options, mode: "translationOnly", target: "invalid" }), { error: "failed" });
	assert.equal(calls.length, 5);

	// Music keeps playing while the active page is a search or playlist.
	Object.assign(globalThis, { location: new URL("https://music.youtube.com/search?q=music") });
	Object.assign(player, { getVideoData: () => ({ video_id: videoId }) });
	responses.push(Response.json(data));
	assert.deepEqual(await exportSubtitles(player, options), { text: "你好\n" });
	assert.equal(calls[5].origin, "https://www.youtube.com");
	assert.equal(calls[5].pathname, "/api/timedtext");
	assert.equal(calls[5].searchParams.has("c"), false);
	Object.assign(player, { getVideoData: () => ({ video_id: "0e3GPea1Tyg" }) });
	assert.deepEqual(await exportSubtitles(player, options), { error: "changed" });
	assert.equal(calls.length, 6);
});

test("bilingual timestamps tolerate small offsets without consuming neighboring or missing cues", () => {
	const source = [
		{ start: 0, end: 2000, text: "A" },
		{ start: 2000, end: 2130, text: "B" },
		{ start: 2130, end: 4000, text: "C" },
	];
	const translated = [
		{ start: 1, end: 2001, text: "one" },
		{ start: 2129, end: 3999, text: "three" },
		{ start: 4100, end: 5000, text: "extra" },
	];
	assert.equal(
		formatSubtitles("srt", source, translated),
		"1\n00:00:00,000 --> 00:00:02,000\nA\none\n\n2\n00:00:02,000 --> 00:00:02,129\nB\n\n3\n00:00:02,129 --> 00:00:04,000\nC\nthree\n\n4\n00:00:04,100 --> 00:00:05,000\nextra\n",
	);
	assert.equal(source[0].end, 2000);
	assert.equal(formatSubtitles("txt", translated, source), "one\nA\nB\nthree\nC\nextra\n");
});
