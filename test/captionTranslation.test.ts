import { test } from "node:test";
import assert from "node:assert/strict";
import { clearCaptionTranslations, trackCaptionTranslations, secondaryLineCount } from "../src/inject/util/captionTranslation";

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
