import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { canOpenSettingsWindow, initSettingsWindows } from "../src/util/settingsWindow";
import { MAJOR_UPDATE_VERSIONS, markChangelogVersionRead, syncVersionNoticeBadge } from "../src/util/versionNotice";

test("only explicitly marked unread releases override disabled update notices", async (t) => {
	let version = "99.0.0";
	let disabled = true;
	let badge = "";
	const local = { readChangelogVersion: "98.0.0" };
	Object.assign(globalThis, {
		browser: {
			runtime: { getManifest: () => ({ version }) },
			storage: {
				local: { get: async () => local, set: async (data: object) => Object.assign(local, data) },
				sync: { get: async () => ({ settings: { "yttweak.disableUpdateNotice": disabled } }) },
			},
			action: {
				setBadgeText: async ({ text }: { text: string }) => (badge = text),
				setBadgeBackgroundColor: async () => {},
			},
		},
	});
	t.after(() => {
		MAJOR_UPDATE_VERSIONS.delete("99.0.0");
		Reflect.deleteProperty(globalThis, "browser");
	});
	assert.equal(await syncVersionNoticeBadge(), "popup.html");
	assert.equal(badge, "");
	MAJOR_UPDATE_VERSIONS.add("99.0.0");
	assert.equal(await syncVersionNoticeBadge(), "popup.html?action=popup&tab=general&changelog=1");
	assert.equal(badge, "new");
	await markChangelogVersionRead();
	assert.equal(await syncVersionNoticeBadge(), "popup.html");
	assert.equal(badge, "");
	version = "99.0.0.1";
	assert.equal(await syncVersionNoticeBadge(), "popup.html");
	version = "99.0.1";
	assert.equal(await syncVersionNoticeBadge(), "popup.html");
	assert.equal(badge, "");
	disabled = false;
	assert.match(await syncVersionNoticeBadge(), /changelog=1/);
	assert.equal(badge, "new");
});

test("missing or partial window APIs leave the toolbar popup usable", async (t) => {
	const toolbar: string[] = [];
	const api = {
		runtime: { getURL: () => "moz-extension://test/popup.html", getManifest: () => ({ version: "2.1.0" }) },
		storage: {
			local: { get: async () => ({ readChangelogVersion: "2.1.0" }) },
			sync: { get: async () => ({}) },
			onChanged: { addListener() {} },
		},
		action: {
			setBadgeText: async () => {},
			setPopup: async ({ popup }: { popup: string }) => toolbar.push(popup),
		},
	};
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	for (const windows of [undefined, {}, { get() {}, getAll() {}, create() {}, update() {} }]) {
		Object.assign(globalThis, { browser: { ...api, windows } });
		assert.equal(canOpenSettingsWindow(), false);
		initSettingsWindows(true);
		await setImmediate();
		assert.equal(toolbar.pop(), "popup.html");
	}
});

test("one settings window per browsing mode, with toolbar and changelog restoration", async (t) => {
	const page = "moz-extension://test/popup.html";
	type Win = { id: number; incognito: boolean; type: string; state?: string; tabs?: { id?: number; url: string; status?: string }[] };
	const windows: Win[] = [
		{ id: 1, type: "normal", incognito: false },
		{ id: 2, type: "normal", incognito: true },
		{ id: 3, type: "popup", incognito: false, tabs: [{ url: page + "?action=installed" }] },
	];
	const toolbar = new Map<number | undefined, string>();
	const activations: { type: string; id: number; sourceWindow: number }[] = [];
	let popupOpen = false;
	let clicked!: (tab: { windowId: number }) => void;
	let removed!: (id: number) => void;
	let changed!: (change: object, area: string) => void;
	type Listener = (
		request: object,
		sender: { url: string; frameId?: number; tab?: { windowId: number } },
		respond: (result: boolean) => void,
	) => boolean;
	const listeners: Listener[] = [];
	let read = false;
	const api = {
		runtime: {
			getURL: () => page,
			getManifest: () => ({ version: "2.1.0" }),
			onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
			sendMessage: async (msg: (typeof activations)[number]) => {
				if (msg.type === "navigateSettingsPopup") return popupOpen;
				if (msg.type === "identifySettingsWindow") return msg.id === 4 || msg.id === 5;
				activations.push(msg);
			},
		},
		storage: {
			local: { get: async () => (read ? { readChangelogVersion: "2.1.0" } : {}) },
			sync: { get: async () => ({}) },
			onChanged: { addListener: (listener: typeof changed) => (changed = listener) },
		},
		action: {
			setBadgeText: async () => {},
			setBadgeBackgroundColor: async () => {},
			setPopup: async ({ windowId, popup }: { windowId?: number; popup: string }) => toolbar.set(windowId, popup),
			onClicked: { addListener: (listener: typeof clicked) => (clicked = listener) },
		},
		windows: {
			get: async (id: number) => windows.find((win) => win.id === id),
			getAll: async ({ windowTypes }: { windowTypes: string[] }) => windows.filter((win) => windowTypes.includes(win.type)),
			create: async (options: Win & { url: string }) => {
				const win = { ...options, id: windows.length + 1, tabs: [{ url: options.url }] };
				windows.push(win);
				return win;
			},
			update: async (id: number, patch: object) =>
				Object.assign(
					windows.find((win) => win.id === id)!,
					patch,
				),
			onRemoved: { addListener: (listener: typeof removed) => (removed = listener) },
			onCreated: { addListener() {} },
		},
	};
	Object.assign(globalThis, { browser: api });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
	});
	initSettingsWindows(true);
	const open = (sourceWindow: number) =>
		new Promise<boolean>((resolve) =>
			listeners.some((message) => message({ type: "openSettingsWindow", create: true, sourceWindow }, { url: page }, resolve)),
		);
	const route = { type: "openSettings", tab: "player", panel: "player.subtitles.priority.title" };
	const widget = { type: "openSettings", tab: "other", panel: "other.widgets.title", target: "other.widgets.club" };
	const installed = page + "?action=installed";
	const telemetry = { type: "openSettings", tab: "general", panel: "telemetry" };
	const fromTab = (request = route, url = "https://www.youtube.com/watch?v=test", frameId = 0) =>
		new Promise<boolean>((resolve) => {
			if (!listeners.some((message) => message(request, { url, frameId, tab: { windowId: 1 } }, resolve))) resolve(false);
		});
	let opened = "";
	Object.assign(api.action, {
		openPopup: async () => {
			opened = toolbar.get(1)!;
		},
	});
	assert.equal(await fromTab(), true);
	assert.equal(opened, page + "?tab=player&panel=player.subtitles.priority.title");
	popupOpen = true;
	assert.equal(await fromTab(widget), true);
	assert.equal(opened, page + "?tab=player&panel=player.subtitles.priority.title");
	popupOpen = false;
	assert.equal(await fromTab({ ...route, panel: "player.playbackOptions" }, installed), true);
	assert.equal(opened, page + "?tab=player&panel=player.playbackOptions");
	assert.equal(await fromTab(telemetry, installed), true);
	assert.equal(opened, page + "?tab=general&panel=telemetry");
	assert.equal(await fromTab(telemetry, installed, 1), false);
	assert.equal(await fromTab(telemetry, page + "?action=popup"), false);
	assert.equal(await fromTab(telemetry, "https://example.org/popup.html?action=installed"), false);
	let attempts = 0;
	Object.assign(api.action, {
		openPopup: async () => {
			if (++attempts === 1) throw new Error("Failed to open popup.");
			opened = toolbar.get(1)!;
		},
	});
	assert.equal(await fromTab(widget), true);
	assert.equal(attempts, 2);
	assert.equal(opened, page + "?tab=other&panel=other.widgets.title&target=other.widgets.club");
	assert.match(toolbar.get(1)!, /changelog=1/);
	assert.equal(windows.length, 3);
	Reflect.deleteProperty(api.action, "openPopup");
	assert.equal(await fromTab(), true);
	assert.ok(windows[3].tabs?.[0].url.includes("sourceWindow=1&tab=player&panel=player.subtitles.priority.title"));
	assert.equal(await fromTab(), true);
	assert.deepEqual(activations.pop(), { ...route, type: "settingsSource", id: 4, sourceWindow: 1 });
	assert.equal(await fromTab(widget), true);
	assert.deepEqual(activations.pop(), { ...widget, type: "settingsSource", id: 4, sourceWindow: 1 });
	assert.equal(await fromTab(telemetry, installed), true);
	assert.deepEqual(activations.pop(), { ...telemetry, type: "settingsSource", id: 4, sourceWindow: 1 });
	assert.deepEqual(await Promise.all([open(1), open(1), open(1)]), [true, true, true]);
	assert.equal(windows.length, 4);
	assert.equal(toolbar.get(1), "");
	assert.match(toolbar.get(2)!, /changelog=1/);
	assert.equal(activations.length, 3);
	assert.ok(activations.every((msg) => msg.id === 4));
	await open(2);
	assert.equal(windows.length, 5);
	assert.equal(toolbar.get(2), "");

	// Simulate a background restart while both windows still exist.
	initSettingsWindows(true);
	windows[3].state = "minimized";
	clicked({ windowId: 1 });
	await setImmediate();
	assert.equal(windows[3].state, "normal");
	assert.equal(activations.at(-1)?.id, 4);
	assert.equal(windows.length, 5);

	// Without "tabs", the URL can be hidden even for our own settings page.
	windows[3].tabs = [{ id: 40, url: "" }];
	windows[4].tabs = [{ id: 50, url: "" }];
	windows.push({ id: 6, type: "popup", incognito: false, tabs: [{ id: 60, url: "" }] });
	const contexts = t.mock.fn(async () => [
		{ windowId: 4, tabId: 40, documentUrl: page + "?sourceWindow=1" },
		{ windowId: 5, tabId: 50, documentUrl: page + "?sourceWindow=2" },
		{ windowId: 6, tabId: 61, documentUrl: page + "?sourceWindow=1" },
		{ windowId: 6, tabId: 60, documentUrl: page + "?action=installed" },
	]);
	Object.assign(api.runtime, { getContexts: contexts });
	initSettingsWindows(true);
	clicked({ windowId: 1 });
	clicked({ windowId: 2 });
	await setImmediate();
	assert.deepEqual(contexts.mock.calls[0].arguments, [{ windowIds: [4, 5, 6], frameIds: [0] }]);
	assert.deepEqual(
		activations.slice(-2).map((msg) => msg.id),
		[4, 5],
	);
	assert.equal(windows.length, 6);

	// A repeated click may beat the first document's registration with getContexts.
	windows[3].tabs = [{ id: 40, url: "", status: "loading" }];
	contexts.mock.mockImplementationOnce(async () => []);
	clicked({ windowId: 1 });
	await setImmediate();
	assert.equal(activations.at(-1)?.id, 4);
	assert.equal(windows.length, 6);
	windows[3].tabs = [{ id: 40, url: "", status: "complete" }];

	// A browser without getContexts can ask live settings pages to identify themselves.
	Reflect.deleteProperty(api.runtime, "getContexts");
	initSettingsWindows(true);
	clicked({ windowId: 2 });
	clicked({ windowId: 1 });
	await setImmediate();
	assert.deepEqual(
		activations.slice(-2).map((msg) => msg.id),
		[5, 4],
	);
	assert.equal(windows.length, 6);
	windows.pop();
	removed(windows.pop()!.id);
	await setImmediate();
	assert.match(toolbar.get(2)!, /changelog=1/);
	read = true;
	changed({ readChangelogVersion: {} }, "local");
	await setImmediate();
	assert.equal(toolbar.get(1), "");
	assert.equal(toolbar.get(2), "popup.html");
	removed(windows.pop()!.id);
	await setImmediate();
	assert.equal(toolbar.get(1), "popup.html");
});
