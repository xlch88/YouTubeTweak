import assert from "node:assert/strict";
import { test } from "node:test";
import {
	alignSecondaryCues,
	bilingualEvents,
	preferredTrack,
	captionSide,
	captionCode,
	promoteCaption,
	captionName,
} from "../src/util/subtitleTracks";
import { parseSettings } from "../src/util/settings";
import { subtitleChoices } from "../src/entrypoints/popup/util/subtitleLanguages";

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
	for (const key of ["player.settings.subtitleLanguages", "player.settings.secondaryLanguages"]) {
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
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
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
	config.config["player.settings.secondaryEnabled"] = false;
	plugin.enable?.();
	assert.equal(hooker.hooks.translateTimedtext, undefined);
	assert.equal(requests.length, 2);
});
