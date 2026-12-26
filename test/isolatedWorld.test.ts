import { i18n } from "../src/inject/i18n";
import assert from "node:assert/strict";
import { test } from "node:test";
import wirelessRedstone from "../src/inject/wirelessRedstone";

test("the isolated bridge sends complete settings, replies asynchronously and can recover without ytcfg", async (t) => {
	const page = { top: {}, setTimeout, clearTimeout, addEventListener() {} };
	page.top = page;
	const removed: string[] = [];
	const calls: string[][] = [];
	let receive!: (message: object, sender: object, send: (result: unknown) => void) => true | undefined;
	let change!: (changes: object, area: string) => void;
	const css = "other.customCss.value";
	const origin = "https://www.youtube.com";
	const globals = {
		__IS_DEV__: false,
		__APP_BRANDING__: { displayName: "Test" },
		location: new URL(origin),
		window: page,
		localStorage: { removeItem: (key: string) => removed.push(key) },
		browser: {
			runtime: { onMessage: { addListener: (cb: typeof receive) => (receive = cb) } },
			i18n: {
				getMessage: (key: string, ...args: string[]) => {
					calls.push([key, ...args]);
					if (key === "pip") throw new TypeError("translation unavailable");
					if (key === "reload_notice_chrome_api_offline") return args[0] + " 已更新";
					if (key === "rotate") return "旋转视频";
					return "";
				},
			},
			storage: {
				onChanged: { addListener: (cb: typeof change) => (change = cb) },
				sync: {
					get: async () => ({
						settings: { "comment.nickname": true },
						[css]: { id: "x", count: 2 },
						[css + ".0"]: ["x", "body"],
						[css + ".1"]: ["x", "{}"],
						memory_1: "not-page-settings",
					}),
				},
			},
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
		wirelessRedstone.handlers = {};
	});
	t.mock.method(wirelessRedstone, "init", () => {});
	const sent = t.mock.method(wirelessRedstone, "send", (action: string, _data: unknown, reply?: (result: unknown) => void) => {
		if (action === "getExperimentFlags") queueMicrotask(() => reply?.({ flags: {} }));
	});
	const { default: init } = await import("../src/inject/isolatedWorld");
	init();
	assert.deepEqual(
		calls.filter((args) => args.length !== 1),
		[["reload_notice_chrome_api_offline", "Test"]],
	);
	assert.ok(calls.some(([key]) => key === "pip"));
	assert.ok(!calls.some(([key]) => key.startsWith("metronome_")));
	const settings = { "comment.nickname": true, [css]: "body{}" };
	await wirelessRedstone.handlers.getConfig(["settings"], (result) => assert.deepEqual(result, { settings }));
	await wirelessRedstone.handlers.getConfig(["settings", "memory", "messages"], ({ messages }) => {
		assert.deepEqual(messages, { ...i18n, rotate: "旋转视频", reload_notice_chrome_api_offline: "Test 已更新" });
	});
	change({ [css]: { newValue: "p{}" } }, "sync");
	const changed = { settings: { newValue: { ...settings, [css]: "p{}" } } };
	assert.deepEqual(sent.mock.calls[0].arguments, ["configUpdate", changed]);
	await wirelessRedstone.handlers.getConfig(["settings"], (result) => assert.deepEqual(result.settings, changed.settings.newValue));

	let response: unknown;
	const send = (value: unknown) => (response = value);
	assert.equal(receive({ action: "getExperimentFlags" }, {}, send), true);
	assert.equal(response, undefined);
	await Promise.resolve();
	assert.deepEqual(response, { flags: {} });
	receive({ action: "resetExperimentFlags", origin: "https://m.youtube.com" }, {}, send);
	assert.deepEqual(removed, []);
	receive({ action: "resetExperimentFlags", origin }, {}, send);
	assert.deepEqual(removed, ["YTTweak-ExperimentFlags"]);
	assert.equal(response, true);
	assert.equal(sent.mock.callCount(), 2);
});

test("metronome immediately reports invalidated extension contexts and DOM injection failures", async (t) => {
	const page = { top: {}, addEventListener() {} };
	page.top = page;
	const remove = t.mock.fn();
	const doc = Object.assign(new EventTarget(), {
		createElement: () => ({ dataset: {}, remove }),
		head: {
			append() {
				throw new Error("Injection blocked");
			},
		},
	});
	const globals = {
		__IS_DEV__: false,
		__APP_BRANDING__: { displayName: "Test", isSafari: true },
		__PRELOAD_METRONOME__: false,
		__METRONOME_KEYS__: [],
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		window: page,
		document: doc,
		browser: {
			runtime: { onMessage: { addListener() {} }, getURL: () => "/metronome.js" },
			i18n: { getMessage: () => "" },
			storage: {
				onChanged: { addListener() {} },
				sync: { get: async () => ({ settings: { "other.widgets.metronome": true } }) },
			},
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
		wirelessRedstone.handlers = {};
	});
	t.mock.method(wirelessRedstone, "init", () => {});
	const { default: init } = await import("../src/inject/isolatedWorld");
	init();
	const failed = t.mock.fn();
	doc.addEventListener("yttweak-metronome-first", failed);
	doc.addEventListener("yttweak-metronome-second", failed);
	t.mock.method(
		globals.browser.runtime,
		"getURL",
		() => {
			throw new Error("Extension context invalidated");
		},
		{ times: 1 },
	);
	await wirelessRedstone.handlers.loadMetronome("first", () => {});
	assert.equal(failed.mock.callCount(), 1);
	await wirelessRedstone.handlers.loadMetronome("second", () => {});
	assert.equal(failed.mock.callCount(), 2);
	assert.equal(remove.mock.callCount(), 2);

	// Safari must notify the preloaded main-world listener without appending a script.
	Object.assign(globalThis, { __PRELOAD_METRONOME__: true });
	const ready = t.mock.fn();
	doc.addEventListener("yttweak-load-metronome", ready);
	await wirelessRedstone.handlers.loadMetronome("safari", () => {});
	assert.equal(ready.mock.callCount(), 1);
	assert.deepEqual(JSON.parse(ready.mock.calls[0].arguments[0].detail), { request: "safari", labels: {} });
	assert.equal(failed.mock.callCount(), 2);
});

test("Safari updates the isolated snapshot after player saves and popup notifications without storage events", async (t) => {
	const page = Object.assign(new EventTarget(), { top: {} as object, clearTimeout });
	page.top = page;
	const key = "other.widgets.metronome";
	let enabled = false;
	let notify!: () => Promise<void>;
	const disconnect = t.mock.fn();
	const globals = {
		__IS_DEV__: false,
		__APP_BRANDING__: { displayName: "Test", isSafari: true },
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		window: page,
		browser: {
			runtime: {
				onMessage: { addListener() {} },
				connect: () => ({
					onMessage: { addListener: (listener: typeof notify) => (notify = listener) },
					onDisconnect: { addListener() {} },
					disconnect,
				}),
				sendMessage: async (message: { request: { settings: Record<string, boolean> } }) => {
					enabled = message.request.settings[key];
					return { ok: true, value: true };
				},
			},
			i18n: { getMessage: () => "" },
			storage: {
				onChanged: { addListener() {} },
				sync: { get: async () => ({ settings: { [key]: enabled } }) },
			},
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
		wirelessRedstone.handlers = {};
	});
	t.mock.method(wirelessRedstone, "init", () => {});
	const sent = t.mock.method(wirelessRedstone, "send", () => {});
	const { default: init } = await import("../src/inject/isolatedWorld");
	init();
	await notify();
	await wirelessRedstone.handlers.setConfig({ settings: { [key]: true } }, (ok) => assert.equal(ok, true));
	await notify();
	await wirelessRedstone.handlers.getConfig(["settings"], (result) => assert.equal(result.settings[key], true));
	enabled = false;
	await notify();
	await wirelessRedstone.handlers.getConfig(["settings"], (result) => assert.equal(result.settings[key], false));
	assert.deepEqual(
		sent.mock.calls.map((call) => call.arguments),
		[true, false].map((value) => ["configUpdate", { settings: { newValue: { [key]: value } } }]),
	);
	page.dispatchEvent(new Event("pagehide"));
	assert.equal(disconnect.mock.callCount(), 1);
});
