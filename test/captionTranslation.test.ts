import { test } from "node:test";
import assert from "node:assert/strict";
import {
	clearCaptionTranslations,
	hasAuthoredLayout,
	rememberCaptionLayout,
	trackCaptionTranslations,
	secondaryLineCount,
} from "../src/inject/util/captionTranslation";

test("authored caption layout follows the active video and the final track after composition", (t) => {
	const location = new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA");
	Object.assign(globalThis, { location });
	t.after(() => {
		clearCaptionTranslations();
		Reflect.deleteProperty(globalThis, "location");
	});
	const url = new URL("/api/timedtext?v=AAAAAAAAAAA&lang=zh", location);
	const styled = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "A", pPenId: 1 }] }] };
	rememberCaptionLayout(url, styled);
	assert.equal(hasAuthoredLayout(), true);
	rememberCaptionLayout(url, { events: [{ tStartMs: 505933, dDurationMs: 867, segs: [{ utf8: "所以\nSo," }] }] });
	assert.equal(hasAuthoredLayout(), false);
	rememberCaptionLayout(url, styled);
	location.search = "?v=BBBBBBBBBBB";
	assert.equal(hasAuthoredLayout(), false);
	clearCaptionTranslations();
	location.search = "?v=AAAAAAAAAAA";
	assert.equal(hasAuthoredLayout(), false);
});

test("secondary styles cover wrapped and secondary-only cues without styling the primary", (t) => {
	const location = new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA");
	Object.assign(globalThis, { location });
	t.after(() => {
		clearCaptionTranslations();
		Reflect.deleteProperty(globalThis, "location");
	});
	const record = trackCaptionTranslations(new URL("/api/timedtext?v=AAAAAAAAAAA&lang=en", location))!;
	record("星光\n闪烁\nStars shine\nabove us", "Stars shine\nabove us");
	assert.equal(secondaryLineCount(["星光", "闪烁", "Stars", "shine above us"]), 2);
	assert.equal(secondaryLineCount(["星光闪烁", "Stars shine above us"]), 1);
	assert.equal(secondaryLineCount(["Stars shine", "above us"]), 0);
	assert.equal(secondaryLineCount(["星光闪烁 Stars shine above us"]), 0);
	const next = trackCaptionTranslations(new URL("/api/timedtext?v=AAAAAAAAAAA&lang=ja", location))!;
	record("旧字幕", "旧字幕");
	assert.equal(secondaryLineCount(["旧字幕"]), 0);
	next("星光闪烁", "星光闪烁");
	assert.equal(secondaryLineCount(["星光", "闪烁"]), 2);
	location.search = "?v=BBBBBBBBBBB";
	assert.equal(secondaryLineCount(["星光", "闪烁"]), 0);
});
