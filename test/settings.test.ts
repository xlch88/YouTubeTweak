import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { createPinia } from "pinia";
import defaults, { type Config } from "../src/defaultConfig";
import useConfigStore, { initConfig, saveSettings } from "../src/entrypoints/popup/util/config";
import { createMemoryService, type MemoryRequest } from "../src/memory";
import { parseSettings } from "../src/util/settings";
import wirelessRedstone from "../src/inject/wirelessRedstone";

test("the player sends field patches and accepts sync updates during local edits", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	const { default: player } = await import("../src/inject/config");
	t.after(() => {
		delete wirelessRedstone.handlers.configUpdate;
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
		player.onUpdate = null;
	});
	const writes: { settings: Partial<Config>; reply: (ok: boolean) => void }[] = [];
	let stored: Partial<Config> | undefined;
	t.mock.method(wirelessRedstone, "send", (type: string, data: { settings: Partial<Config> }, reply: (result: unknown) => void) => {
		if (type === "getConfig") reply({ settings: stored });
		else if (type === "setConfig") writes.push({ settings: data.settings, reply });
	});
	await player.init();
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

test("popup windows merge concurrent changes, tolerate late notifications and recover from failed saves", async (t) => {
	let saved: Config = structuredClone({ ...defaults, futureSetting: 27 });
	const listeners: ((changes: { settings: { newValue: Config } }, area: string) => void)[] = [];
	const requests: MemoryRequest[] = [];
	const errors: unknown[] = [];
	let notify = true;
	function broadcast() {
		for (const listener of listeners) listener({ settings: { newValue: structuredClone(saved) } }, "sync");
	}
	const sync = {
		get: async () => ({ settings: structuredClone(saved) }),
		set: async (items: Record<string, unknown>) => {
			saved = structuredClone(items.settings as Config);
			if (notify) broadcast();
		},
		remove: async () => {},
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
	assert.equal(saved["comment.nickname"], false);
	assert.equal(saved["index.videoPerRow.count"], 6);
	assert.equal(b["comment.nickname"], false);
	assert.equal(a["index.videoPerRow.count"], 6);
	assert.equal(Reflect.get(saved, "futureSetting"), 27);
	await assert.rejects(saveSettings({ "comment.nickname": true }, { localMemoryChunk: { invalid: true } }), /Invalid memory/);
	assert.equal(saved["comment.nickname"], false);

	notify = false;
	b["player.ui.speedButtons"].push(3);
	await setImmediate();
	assert.deepEqual(b["player.ui.speedButtons"], saved["player.ui.speedButtons"]);
	broadcast();
	assert.ok(a["player.ui.speedButtons"].includes(3));
	assert.equal(requests.length, 4);

	notify = true;
	await assert.rejects(saveSettings({ "other.customCss.value": "a".repeat(8192) }), /quota/i);
	assert.equal(saved["other.customCss.value"], "");
	a["comment.blockedUsers"] = "x".repeat(8192);
	await setImmediate();
	assert.equal(errors.length, 1);
	assert.equal(a["comment.blockedUsers"], "");
	await saveSettings({ "other.customCss.value": "body {}" });
	assert.equal(b["other.customCss.value"], "body {}");
	assert.equal(saved["comment.nickname"], false);
});
