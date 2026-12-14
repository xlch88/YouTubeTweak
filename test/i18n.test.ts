import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveLocale } from "../src/entrypoints/popup/util/i18n";

test("popup language respects saved choices, script and browser preference order", () => {
	assert.equal(resolveLocale("zh-TW", ["zh-CN"]), "zh-TW");
	assert.equal(resolveLocale(null, ["zh-Hans", "zh"]), "zh-CN");
	for (const tag of ["zh", "zh-SG", "zh-Hans-HK", "zh_CN"]) assert.equal(resolveLocale(null, [tag]), "zh-CN", tag);
	for (const tag of ["zh-HK", "zh-MO", "zh-Hant", "zh-Hant-CN"]) assert.equal(resolveLocale(null, [tag]), "zh-TW", tag);
	assert.equal(resolveLocale(null, ["en-GB", "zh-CN"]), "en-US");
	assert.equal(resolveLocale("unknown", ["invalid!", "nl-NL", "pt-PT"]), "pt-BR");
	assert.equal(resolveLocale(null, []), "en-US");
});
