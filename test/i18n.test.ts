import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { extensionMessages, injectMessages } from "../build/injectMessages";
import en from "../src/assets/i18n/en-US.json";
import { resolveLocale } from "../src/entrypoints/popup/util/i18n";
import { packLocale, popupMessages, unpackLocale } from "../src/util/popupLocale";

test("production popup translations round-trip in every locale without extension-only messages", () => {
	const template = popupMessages(en);
	const directory = new URL("../src/assets/i18n/", import.meta.url);
	for (const file of readdirSync(directory).filter((name) => name.endsWith(".json"))) {
		const locale = JSON.parse(readFileSync(new URL(file, directory), "utf8"));
		const { manifest, inject, reloadNotice, ...expected } = locale;
		const packed = packLocale(template, locale);
		assert.deepEqual(unpackLocale(template, JSON.parse(JSON.stringify(packed))), expected, file);
	}
});

test("popup messages keep their positions across reordered keys, missing translations and arrays", () => {
	const template = { first: "OK", group: { title: "Title" }, tips: ["A", "B", "C"], last: "Last" };
	const packed = packLocale(template, { last: "Fin", tips: ["Un", "__NEED_TRANSLATE__: B", "Trois"], first: "OK" });
	assert.deepEqual(packed, [0, null, "Un", null, "Trois", "Fin"]);
	const messages = unpackLocale(template, packed);
	assert.equal(messages.first, "OK");
	assert.ok(!Object.hasOwn(messages.group, "title"));
	assert.ok(!Object.hasOwn(messages.tips, 1));
	assert.equal(messages.tips[2], "Trois");
	assert.equal(messages.last, "Fin");
	assert.throws(() => unpackLocale(template, packed.slice(1)), /translation count/);
	assert.throws(() => unpackLocale(template, [...packed, 0]), /translation count/);
});

test("injected messages use valid extension keys and complete translations in every locale", () => {
	const keys = Object.keys(injectMessages(en)).sort();
	assert.equal(new Set(keys.map((key) => key.toLowerCase())).size, keys.length);
	assert.ok(!keys.includes("metronome_description"));
	for (const key of keys) assert.match(key, /^[a-z0-9_]+$/);
	const directory = new URL("../src/assets/i18n/", import.meta.url);
	for (const file of readdirSync(directory).filter((name) => name.endsWith(".json"))) {
		const locale = JSON.parse(readFileSync(new URL(file, directory), "utf8"));
		const messages = injectMessages(locale);
		assert.deepEqual(Object.keys(messages).sort(), keys, file);
		assert.match(messages.reload_notice_chrome_api_offline, /\$APP_NAME\$/);
		for (const [key, value] of Object.entries(messages)) {
			assert.ok(typeof value === "string" && value.trim() && !value.startsWith("__NEED_TRANSLATE__"), file + " " + key);
		}
	}
});

test("incomplete locales fall back per message, including missing groups and non-string values", () => {
	const fallback = injectMessages(en);
	const locale = JSON.parse('{"inject":{"top":42,"pip":" ","hold":"__NEED_TRANSLATE__"},"player":{"playbackSpeed":{"title":"倍速"}}}');
	const messages = extensionMessages(locale, fallback);
	assert.equal(messages.music_speed.message, "倍速");
	assert.equal(messages.top.message, fallback.top);
	assert.equal(messages.pip.message, fallback.pip);
	assert.equal(messages.hold.message, fallback.hold);
	assert.equal(messages.metronome_name.message, fallback.metronome_name);
	assert.equal(messages.reload_notice_chrome_api_offline.placeholders?.app_name.content, "$1");
	assert.equal(extensionMessages(JSON.parse("{}"), fallback).volume.message, fallback.volume);
});

test("popup language respects saved choices, script and browser preference order", () => {
	assert.equal(resolveLocale("zh-TW", ["zh-CN"]), "zh-TW");
	assert.equal(resolveLocale(null, ["zh-Hans", "zh"]), "zh-CN");
	for (const tag of ["zh", "zh-SG", "zh-Hans-HK", "zh_CN"]) assert.equal(resolveLocale(null, [tag]), "zh-CN", tag);
	for (const tag of ["zh-HK", "zh-MO", "zh-Hant", "zh-Hant-CN"]) assert.equal(resolveLocale(null, [tag]), "zh-TW", tag);
	assert.equal(resolveLocale(null, ["en-GB", "zh-CN"]), "en-US");
	assert.equal(resolveLocale("unknown", ["invalid!", "nl-NL", "pt-PT"]), "pt-BR");
	assert.equal(resolveLocale(null, []), "en-US");
});
