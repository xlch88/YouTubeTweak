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
	type Win = { id: number; incognito: boolean; type: string; state?: string; tabs?: { url: string }[] };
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
	const fromPlayer = (request = route) =>
		new Promise<boolean>((resolve) =>
			listeners.some((message) =>
				message(request, { url: "https://www.youtube.com/watch?v=test", frameId: 0, tab: { windowId: 1 } }, resolve),
			),
		);
	let opened = "";
	Object.assign(api.action, {
		openPopup: async () => {
			opened = toolbar.get(1)!;
		},
	});
	assert.equal(await fromPlayer(), true);
	assert.equal(opened, page + "?tab=player&panel=player.subtitles.priority.title");
	popupOpen = true;
	assert.equal(await fromPlayer(widget), true);
	assert.equal(opened, page + "?tab=player&panel=player.subtitles.priority.title");
	popupOpen = false;
	let attempts = 0;
	Object.assign(api.action, {
		openPopup: async () => {
			if (++attempts === 1) throw new Error("Failed to open popup.");
			opened = toolbar.get(1)!;
		},
	});
	assert.equal(await fromPlayer(widget), true);
	assert.equal(attempts, 2);
	assert.equal(opened, page + "?tab=other&panel=other.widgets.title&target=other.widgets.club");
	assert.match(toolbar.get(1)!, /changelog=1/);
	assert.equal(windows.length, 3);
	Reflect.deleteProperty(api.action, "openPopup");
	assert.equal(await fromPlayer(), true);
	assert.ok(windows[3].tabs?.[0].url.includes("sourceWindow=1&tab=player&panel=player.subtitles.priority.title"));
	assert.equal(await fromPlayer(), true);
	assert.deepEqual(activations.pop(), { ...route, type: "settingsSource", id: 4, sourceWindow: 1 });
	assert.equal(await fromPlayer(widget), true);
	assert.deepEqual(activations.pop(), { ...widget, type: "settingsSource", id: 4, sourceWindow: 1 });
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
