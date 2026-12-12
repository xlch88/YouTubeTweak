import assert from "node:assert/strict";
import { test } from "node:test";
import defaults from "../src/defaultConfig";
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
