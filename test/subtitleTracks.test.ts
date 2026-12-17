import assert from "node:assert/strict";
import { test } from "node:test";
import {
	alignSecondaryCues,
	bilingualEvents,
} from "../src/util/subtitleTracks";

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
