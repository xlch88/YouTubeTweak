import { i18n } from "../src/inject/i18n";
import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { createPinia } from "pinia";
import defaults, { type Config } from "../src/defaultConfig";
import useConfigStore, { initConfig, saveSettings } from "../src/entrypoints/popup/util/config";
import { createMemoryService, type MemoryRequest } from "../src/memory";
import { mergeSettings, parseSettings } from "../src/util/settings";
import { readSettings, separateSettings, watchSettings } from "../src/util/settingsStorage";
import wirelessRedstone from "../src/inject/wirelessRedstone";
import { subtitleStyle } from "../src/util/subtitleStyle";

test("subtitle styles are opt-in and invalid CSS or out-of-range imports fall back safely", () => {
	const key = "player.settings.subtitleAppearance";
	const base = defaults[key];
	const translation = "player.settings.secondaryAppearance";
	assert.equal(mergeSettings({})[translation], "inherit");
	const blueOutline = { ...base, background: "#00336c", bold: true, scale: 67 };
	assert.deepEqual(parseSettings({ [translation]: blueOutline }, true)[translation], blueOutline);
	const large = { ...base, scale: 200, outline: 40, shadowOpacity: 50, shadowX: -50, shadowY: 50, shadowBlur: 50 };
	assert.deepEqual(parseSettings({ [key]: large }, true)[key], large);
	assert.equal(subtitleStyle(large)["--yttweak-caption-shadow"], "-0.5em 0.5em 0.5em #00000080");
	for (const patch of [
		{ scale: 59 },
		{ scale: 201 },
		{ outline: 41 },
		{ shadowX: -51 },
		{ shadowOpacity: 101 },
		{ shadowColor: "url(x)" },
		{ bold: "false" },
	]) {
		assert.throws(() => parseSettings({ [translation]: { ...blueOutline, ...patch } }, true), /Invalid setting/);
	}
	assert.equal(mergeSettings({})["player.settings.subtitleStyle"], false);
	for (const patch of [{ color: "inherit" }, { background: "url(x)" }, { opacity: 101 }, { outline: -1 }, { outline: 2.5 }]) {
		const settings = { [key]: { ...base, ...patch } };
		assert.throws(() => parseSettings(settings, true), /Invalid setting/);
		assert.deepEqual(mergeSettings(settings)[key], base);
	}
	for (const [opacity, hex] of [
		[0, "00"],
		[50, "80"],
		[100, "ff"],
	] as const) {
		assert.equal(subtitleStyle({ ...base, opacity })["--yttweak-caption-bg"], base.background + hex);
	}
});

test("the player sends field patches and accepts sync updates during local edits", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	const { default: player } = await import("../src/inject/config");
	const fallback = { ...i18n };
	t.after(() => {
		delete wirelessRedstone.handlers.configUpdate;
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
		player.onUpdate = null;
		Object.assign(i18n, fallback);
	});
	const writes: { settings: Partial<Config>; reply: (ok: boolean) => void }[] = [];
	let stored: Partial<Config> | undefined;
	t.mock.method(wirelessRedstone, "send", (type: string, data: { settings: Partial<Config> }, reply: (result: unknown) => void) => {
		if (type === "getConfig") {
			if (stored && writes.length) {
				assert.deepEqual(data, ["settings"]);
				return reply({ settings: stored });
			}
			assert.deepEqual(data, ["settings", "memory", "messages"]);
			reply({ settings: stored, messages: { rotate: "旋转视频", mirror: "", screenshot: 42, unknown: "ignore" } });
		} else if (type === "setConfig") writes.push({ settings: data.settings, reply });
	});
	const malformed = {
		"player.ui.speedButtons": {},
		"comment.neverTranslateLanguages": false,
		"rollback.playerUI": true,
		"rollback.bottomGap": 32,
		"player.ui.hideButton.subtitles": true,
	};
	stored = malformed as unknown as Partial<Config>;
	await player.init();
	assert.deepEqual(i18n, { ...fallback, rotate: "旋转视频" });
	assert.deepEqual(player.getAll(), mergeSettings(malformed));
	assert.deepEqual(player.get("player.ui.speedButtons"), defaults["player.ui.speedButtons"]);
	assert.deepEqual(player.get("comment.neverTranslateLanguages"), defaults["comment.neverTranslateLanguages"]);
	assert.equal(player.get("rollback.description"), true);
	assert.equal(player.get("rollback.bottomGap"), 32);
	assert.equal(player.get("player.ui.hideButton.subtitles"), "hide");
	wirelessRedstone.handlers.configUpdate({ settings: { newValue: malformed } }, () => {});
	assert.deepEqual(player.getAll(), mergeSettings(malformed));
	player.onUpdate = ({ settings }) => {
		assert.ok(settings.oldValue);
		assert.ok(settings.newValue);
	};
	wirelessRedstone.handlers.configUpdate({ settings: { newValue: defaults } }, () => {});
	player.set("player.settings.volumeBoosterMultiplier", 3);
	player.set("player.settings.volumeBoosterMultiplier", 4);
	assert.deepEqual(
		writes.map((write) => write.settings),
		[{ "player.settings.volumeBoosterMultiplier": 3 }, { "player.settings.volumeBoosterMultiplier": 4 }],
	);
	stored = { "comment.nickname": false, "player.settings.volumeBoosterMultiplier": 3 };
	writes[0].reply(true);
	wirelessRedstone.handlers.configUpdate({ settings: { newValue: stored } }, () => {});
	assert.equal(player.get("comment.nickname"), false);
	assert.equal(player.get("player.settings.volumeBoosterMultiplier"), 4);
	writes[1].reply(false);
	assert.equal(player.get("player.settings.volumeBoosterMultiplier"), 3);
	wirelessRedstone.handlers.configUpdate({ settings: { oldValue: stored } }, () => {});
	assert.equal(player.get("player.settings.volumeBoosterMultiplier"), defaults["player.settings.volumeBoosterMultiplier"]);
});

test("settings imports only touch supplied fields, including legacy selections", () => {
	assert.deepEqual(parseSettings(defaults, true), defaults);
	assert.deepEqual(parseSettings({ "comment.nickname": false, memoryChunk: {}, unknown: 1 }, true), { "comment.nickname": false });
	assert.deepEqual(
		parseSettings(
			{
				"rollback.playerUI": "2026-06-12",
				"rollback.description": false,
				"other.playerNetworkSpeed.enable": false,
				"player.ui.hideButton.pip": true,
				"player.settings.subtitleLanguages": ["ja", "ja:asr", "ja"],
			},
			true,
		),
		{
			"rollback.description": false,
			"rollback.compactList": true,
			"other.playerNetworkSpeed.mode": "off",
			"player.ui.hideButton.pip": "hide",
			"player.settings.subtitleLanguages": ["ja", "ja:asr"],
		},
	);
});

test("malformed fields block the entire import but do not break loading other saved settings", () => {
	for (const bad of [
		{ "player.ui.speedButtons": "1,2" },
		{ "player.ui.speedButtons": [1, "2"] },
		{ "player.ui.progress.tagPosition": "center" },
		{ "player.miniPlayer.size": {} },
		{ "player.miniPlayer.offset": { x: 1, y: null } },
		{ "player.settings.lockQuality.value": "constructor" },
		{ "player.settings.subtitleLanguages": [null] },
		{ "player.settings.subtitleSourceLanguages": ["en:translate"] },
		{ "player.settings.subtitleTarget": "en:translate" },
		{ "player.settings.subtitleCustom": 1 },
		{ "index.videoPerRow.count": 16 },
		{ "comment.neverTranslateLanguages": [false] },
		{ "other.customCss.value": 123 },
		{ "other.shortcuts.items": [{}] },
		{ "other.premiumLogo.enable": "false" },
		{ "rollback.playerUI": {} },
		{ "other.playerNetworkSpeed.enable": 0 },
	]) {
		const data = { ...bad, "comment.nickname": false };
		assert.throws(() => parseSettings(data, true), /Invalid setting/);
		assert.equal(parseSettings(data)["comment.nickname"], false);
	}
});

test("legacy subtitle settings migrate on the first unrelated save without losing separate language lists", async () => {
	const legacy = {
		"translate.enable.timedtext": true,
		"translate.timedtext.mode": "bilingual",
		"translate.timedtext.primary": ["zh"],
		"translate.timedtext.secondary": [],
		"player.settings.saveSubtitleLanguageByVideo": true,
		"comment.targetLanguage": "zh-CN",
	};
	const items: Record<string, unknown> = { settings: legacy, "player.settings.subtitleLanguages": ["en", "en:asr"] };
	const sync = {
		get: async () => structuredClone(items),
		set: async (changes: Record<string, unknown>) => {
			Object.assign(items, changes);
		},
		remove: async (keys: string[]) => {
			for (const key of keys) delete items[key];
		},
	};
	const expected = mergeSettings(readSettings(items));
	assert.equal(mergeSettings({})["player.settings.subtitlePreferNative"], true);
	assert.equal(mergeSettings({})["player.settings.saveSubtitleLanguageByVideo"], false);
	assert.equal(expected["player.settings.subtitlePreferNative"], false);
	assert.equal(expected["player.settings.saveSubtitleLanguageByVideo"], true);
	assert.equal(
		parseSettings({ ...legacy, "player.settings.subtitlePreferNative": true }, true)["player.settings.subtitlePreferNative"],
		true,
	);
	assert.equal(expected["player.settings.subtitleTranslation"], true);
	assert.equal(expected["player.settings.subtitleBilingual"], true);
	assert.equal(expected["player.settings.subtitleCustom"], false);
	assert.equal(expected["player.settings.subtitleTarget"], "global");
	assert.deepEqual(expected["player.settings.subtitleSourceLanguages"], ["en", "en:asr"]);
	assert.deepEqual(expected["player.settings.subtitleLanguages"], ["zh", "zh:translate"]);
	assert.deepEqual(expected["player.settings.secondaryLanguages"], ["en", "en:asr"]);
	assert.equal(expected["player.settings.secondaryEnabled"], true);
	await createMemoryService({ sync, local: sync }).handle({ action: "patchSettings", settings: { "comment.nickname": false } });
	assert.deepEqual(mergeSettings(readSettings(items)), { ...expected, "comment.nickname": false });
	assert.equal(
		Object.keys(items.settings as object).some((key) => key.includes("timedtext")),
		false,
	);
	const single = parseSettings({ ...legacy, "translate.timedtext.mode": "translationOnly" }, true);
	assert.equal(single["player.settings.subtitleTranslation"], true);
	assert.equal(single["player.settings.subtitleBilingual"], false);
	assert.equal(single["player.settings.secondaryEnabled"], false);
	assert.ok(single["player.settings.subtitleLanguages"]?.includes("zh-CN:translate"));
	const disabled = parseSettings({ ...legacy, "translate.enable.timedtext": false, "player.settings.subtitleLanguages": ["ja"] }, true);
	assert.deepEqual(disabled["player.settings.subtitleSourceLanguages"], ["ja"]);
	assert.deepEqual(disabled["player.settings.subtitleLanguages"], ["ja"]);
	assert.equal(disabled["player.settings.secondaryEnabled"], false);
	assert.equal(disabled["player.settings.subtitleTranslation"], false);
	assert.equal(
		parseSettings({ ...legacy, "translate.enable.timedtext": false, "translate.timedtext.mode": "translationOnly" }, true)[
			"player.settings.subtitleBilingual"
		],
		false,
	);
});

test("ranked caption upgrades preserve both lists, translation targets and opt-outs on an unrelated save", async () => {
	const items: Record<string, unknown> = {
		settings: { "player.settings.secondaryEnabled": true },
		"player.settings.subtitleLanguages": ["zh-TW", "zh-TW:translate"],
		"player.settings.secondaryLanguages": ["en", "ja:asr"],
	};
	const expected = mergeSettings(readSettings(items));
	assert.equal(expected["player.settings.subtitleCustom"], false);
	assert.equal(expected["player.settings.subtitleTarget"], "zh-TW");
	assert.deepEqual(expected["player.settings.subtitleSourceLanguages"], ["en", "ja:asr"]);
	assert.equal(expected["player.settings.subtitleBilingual"], true);
	const sync = {
		get: async () => structuredClone(items),
		set: async (changes: Record<string, unknown>) => {
			Object.assign(items, changes);
		},
		remove: async (keys: string[]) => {
			for (const key of keys) delete items[key];
		},
	};
	const memory = createMemoryService({ sync, local: sync });
	await memory.handle({ action: "patchSettings", settings: { "comment.nickname": false } });
	assert.deepEqual(mergeSettings(readSettings(items)), { ...expected, "comment.nickname": false });
	await memory.handle({ action: "patchSettings", settings: { "player.settings.subtitleSourceLanguages": [] } });
	await memory.handle({ action: "patchSettings", settings: { "player.settings.subtitleCustom": true } });
	assert.deepEqual(mergeSettings(readSettings(items)), {
		...expected,
		"comment.nickname": false,
		"player.settings.subtitleSourceLanguages": [],
		"player.settings.subtitleCustom": true,
	});
	assert.equal(mergeSettings({ "player.settings.secondaryEnabled": false })["player.settings.subtitleTranslation"], false);
	assert.deepEqual(parseSettings({ "player.settings.secondaryEnabled": true }, true), { "player.settings.secondaryEnabled": true });
	assert.equal(
		mergeSettings({ "player.settings.secondaryEnabled": false, "player.settings.subtitleLanguages": ["ja"] })[
			"player.settings.subtitleTranslation"
		],
		false,
	);
	assert.equal(
		mergeSettings({ "player.settings.secondaryEnabled": false, "player.settings.subtitleLanguages": ["fr:translate"] })[
			"player.settings.subtitleBilingual"
		],
		false,
	);
});

test("popup windows merge concurrent changes, tolerate late notifications and recover from failed saves", async (t) => {
	const items: Record<string, unknown> = { settings: structuredClone({ ...defaults, futureSetting: 27 }) };
	const listeners: ((changes: Record<string, { newValue?: unknown }>, area: string) => void)[] = [];
	const requests: MemoryRequest[] = [];
	const errors: unknown[] = [];
	let notify = true;
	function broadcast(changes = items) {
		const event = Object.fromEntries(Object.entries(changes).map(([key, newValue]) => [key, { newValue }]));
		for (const listener of listeners) listener(structuredClone(event), "sync");
	}
	const sync = {
		get: async () => structuredClone(items),
		set: async (changes: Record<string, unknown>) => {
			Object.assign(items, structuredClone(changes));
			if (notify) broadcast(changes);
		},
		remove: async (keys: string[]) => {
			for (const key of keys) delete items[key];
			if (notify) broadcast(Object.fromEntries(keys.map((key) => [key, undefined])));
		},
	};
	const service = createMemoryService({ sync, local: sync });
	Object.defineProperty(globalThis, "browser", {
		configurable: true,
		value: {
			storage: { sync, onChanged: { addListener: (listener: (typeof listeners)[number]) => listeners.push(listener) } },
			runtime: {
				async sendMessage({ request }: { request: MemoryRequest }) {
					requests.push(request);
					try {
						return { ok: true, value: await service.handle(request) };
					} catch (error) {
						return { ok: false, error: String(error) };
					}
				},
			},
		},
	});
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	const a = useConfigStore(createPinia());
	const b = useConfigStore(createPinia());
	await Promise.all([a, b].map((store) => initConfig(store, (error) => errors.push(error))));
	assert.equal(requests.length, 0);

	a["comment.nickname"] = false;
	b.$patch({ "index.videoPerRow.count": 6, "index.videoPerRow.enable": true });
	await setImmediate();
	assert.equal(requests.length, 2);
	assert.equal(readSettings(items)["comment.nickname"], false);
	assert.equal(readSettings(items)["index.videoPerRow.count"], 6);
	assert.equal(b["comment.nickname"], false);
	assert.equal(a["index.videoPerRow.count"], 6);
	assert.equal(Reflect.get(items.settings as object, "futureSetting"), 27);
	for (const key of separateSettings) {
		assert.ok(!Object.hasOwn(items.settings as object, key));
		assert.deepEqual(items[key], defaults[key]);
	}
	await assert.rejects(saveSettings({ "comment.nickname": true }, { localMemoryChunk: { invalid: true } }), /Invalid memory/);
	assert.equal(readSettings(items)["comment.nickname"], false);

	notify = false;
	b["player.ui.speedButtons"].push(3);
	await setImmediate();
	assert.deepEqual(b["player.ui.speedButtons"], readSettings(items)["player.ui.speedButtons"]);
	broadcast();
	assert.ok(a["player.ui.speedButtons"].includes(3));
	assert.equal(requests.length, 4);

	notify = true;
	const css = '/* 🎨 字幕 */\nbody::before { content: "test\\n"; }\n'.repeat(500);
	await saveSettings({ "other.customCss.value": css });
	assert.equal(a["other.customCss.value"], css);
	assert.equal(b["other.customCss.value"], css);
	const users = "@中文用户名\n".repeat(500);
	a["comment.blockedUsers"] = users;
	await setImmediate();
	assert.equal(b["comment.blockedUsers"], users);
	assert.equal(readSettings(items)["other.customCss.value"], css);
	for (const [key, value] of Object.entries(items)) {
		assert.ok(Buffer.byteLength(key) + Buffer.byteLength(JSON.stringify(value)) <= 8192);
	}
	const rules = Array.from({ length: 260 }, (_, i) => ({ type: "comment" as const, value: "广告🎨" + i, enabled: true }));
	await saveSettings({ "other.filters.items": rules, "comment.blockedUsers": "" });
	assert.ok(items["other.filters.items.0"]);
	assert.deepEqual(b["other.filters.items"], rules);
	assert.equal(readSettings(items)["comment.blockedUsers"], "");
	await saveSettings({ "other.filters.items": [], "comment.blockedUsers": users });
	assert.ok(!Object.hasOwn(items, "other.filters.items.0"));
	const before = structuredClone(items);
	await assert.rejects(saveSettings({ "other.customCss.value": "a".repeat(96000), "comment.nickname": true }), /quota/i);
	assert.deepEqual(items, before);
	a["comment.blockedUsers"] = "x".repeat(103000);
	await setImmediate();
	assert.equal(errors.length, 1);
	assert.equal(a["comment.blockedUsers"], users);
	await saveSettings({ "other.customCss.value": "body {}" });
	assert.equal(b["other.customCss.value"], "body {}");
	assert.equal(readSettings(items)["comment.nickname"], false);
	assert.ok(!Object.keys(items).some((key) => key.startsWith("other.customCss.value.")));
	await saveSettings(defaults);
	assert.deepEqual(readSettings(items), { ...defaults, futureSetting: 27 });
	assert.ok(!Object.keys(items).some((key) => key.startsWith("comment.blockedUsers.")));
});

test("settings events during initial load and out-of-order chunks never expose a partial stylesheet", async (t) => {
	const key = "other.customCss.value";
	let change!: (changes: Record<string, { newValue: unknown }>, area: string) => void;
	const cloud = {
		sync: { get: async () => ({ settings: { [key]: "legacy" } }) },
		onChanged: { addListener: (fn: typeof change) => (change = fn) },
	};
	Object.assign(globalThis, { browser: { storage: cloud } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	const seen: unknown[] = [];
	const initial = watchSettings((settings) => seen.push(settings[key]));
	change({ [key]: { newValue: "current" } }, "sync");
	assert.equal((await initial).settings[key], "current");
	change({ [key]: { newValue: { count: 2, id: "a" } }, [key + ".1"]: { newValue: ["b", "old"] } }, "sync");
	change({ [key + ".0"]: { newValue: ["a", "hello"] } }, "sync");
	change({ [key + ".1"]: { newValue: ["a", " world"] } }, "sync");
	change({ memory_1: { newValue: "" } }, "sync");
	assert.deepEqual(seen, ["current", "current", "hello world"]);
});

test("an unavailable sync store pauses translation and recovers from a full read with intervening edits", async (t) => {
	let change!: (changes: object, area: string) => void;
	let attempts = 0;
	const storage = {
		onChanged: { addListener: (listener: typeof change) => (change = listener) },
		sync: {
			async get() {
				if (++attempts === 1) throw new Error("offline");
				return { settings: { "comment.autoTranslate": true }, "other.customCss.value": "body{}", memory: { count: 1 } };
			},
		},
	};
	Object.assign(globalThis, { browser: { storage } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	const seen: Partial<Config>[] = [];
	const snapshot = await watchSettings((settings) => seen.push(settings));
	assert.equal(snapshot.missing, false);
	for (const [key, value] of Object.entries(mergeSettings(snapshot.settings))) {
		if (key === "comment.autoTranslate" || key.startsWith("translate.enable.")) assert.equal(value, false, key);
	}
	change({ settings: { newValue: { "comment.autoTranslate": false } } }, "sync");
	await setImmediate();
	assert.equal(attempts, 2);
	assert.deepEqual(seen, [{ "comment.autoTranslate": false, "other.customCss.value": "body{}" }]);
	assert.deepEqual(snapshot.settings, seen[0]);
	change({ settings: { newValue: { "comment.autoTranslate": true } } }, "sync");
	assert.equal(seen[1]["comment.autoTranslate"], true);
});

test("storage retries recover without a settings event and stop after success", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	let attempts = 0;
	const storage = {
		onChanged: { addListener() {} },
		sync: {
			async get() {
				if (++attempts < 3) throw new Error("offline");
				return { settings: { "translate.enable.videoTitle": true } };
			},
		},
	};
	Object.assign(globalThis, { browser: { storage } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	const seen: Partial<Config>[] = [];
	const snapshot = await watchSettings((settings) => seen.push(settings));
	assert.equal(snapshot.settings["translate.enable.videoTitle"], false);
	t.mock.timers.tick(1000);
	await setImmediate();
	assert.equal(attempts, 2);
	assert.deepEqual(seen, []);
	t.mock.timers.tick(2000);
	await setImmediate();
	assert.deepEqual(seen, [{ "translate.enable.videoTitle": true }]);
	assert.equal(snapshot.settings["translate.enable.videoTitle"], true);
	t.mock.timers.tick(60000);
	assert.equal(attempts, 3);
});

test("missing configuration replies time out and release every pending callback", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	const { default: config } = await import("../src/inject/config");
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
		delete wirelessRedstone.handlers.configUpdate;
	});
	t.mock.timers.enable({ apis: ["setTimeout"] });
	let sends = 0;
	t.mock.method(wirelessRedstone, "send", (_type: string, _data: unknown, cb: () => void) => {
		const id = String(++sends);
		wirelessRedstone.callbackStack[id] = cb;
		return id;
	});
	const result = assert.rejects(config.init(), /timed out/);
	for (let i = 0; i < 3; i++) t.mock.timers.tick(3000);
	await result;
	assert.equal(sends, 3);
	assert.deepEqual(Object.keys(wirelessRedstone.callbackStack), []);
});

test("visualizer accepts single and paired edges and an integer height between 5 and 100 percent", () => {
	for (const height of [5, 40, 100])
		assert.equal(parseSettings({ "other.widgets.club.height": height }, true)["other.widgets.club.height"], height);
	for (const height of [0, 4, 5.5, 101]) assert.throws(() => parseSettings({ "other.widgets.club.height": height }, true));
	for (const direction of ["top", "bottom", "top-bottom", "left", "right", "left-right"])
		assert.equal(parseSettings({ "other.widgets.club.direction": direction }, true)["other.widgets.club.direction"], direction);
	for (const direction of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
		const input = { "other.widgets.club.direction": direction, "player.miniPlayer.position": direction };
		assert.equal(mergeSettings(input)["other.widgets.club.direction"], "bottom");
		assert.equal(parseSettings(input, true)["other.widgets.club.direction"], "bottom");
		assert.equal(parseSettings(input, true)["player.miniPlayer.position"], direction);
	}
	assert.throws(() => parseSettings({ "other.widgets.club.direction": "center" }, true));
});

test("refresh recovers missed widget events, updates the shared snapshot and ignores late reads", async (t) => {
	const key = "other.widgets.metronome";
	let change!: (changes: object, area: string) => void;
	const storage = {
		onChanged: { addListener: (listener: typeof change) => (change = listener) },
		sync: { get: async () => ({ settings: { [key]: false } }) },
	};
	Object.assign(globalThis, { browser: { storage } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	const seen: unknown[] = [];
	const snapshot = await watchSettings((next) => seen.push(next[key]));
	let resolve!: (value: { settings: { [key]: boolean } }) => void;
	storage.sync.get = () =>
		new Promise((done) => {
			resolve = done;
		});
	const stale = snapshot.refresh();
	storage.sync.get = async () => ({ settings: { [key]: true } });
	await snapshot.refresh();
	resolve({ settings: { [key]: false } });
	await stale;
	await snapshot.refresh();
	assert.equal(snapshot.settings[key], true);
	assert.deepEqual(seen, [true]);
	const pending = snapshot.refresh();
	change({ settings: { newValue: { [key]: false } } }, "sync");
	await pending;
	assert.equal(snapshot.settings[key], false);
	assert.deepEqual(seen, [true, false]);
});
