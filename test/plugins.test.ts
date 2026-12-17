import assert from "node:assert/strict";
import { test } from "node:test";
import defaults from "../src/defaultConfig";

test("loadstart captures the temporary watch player once and ignores previews and Shorts", async (t) => {
	const globals = {
		document: Object.assign(new EventTarget(), {
			querySelector: (selector: string) => (selector === "#player-api #movie_player" && available ? player : null),
		}),
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		HTMLVideoElement: EventTarget,
		HTMLMediaElement: { HAVE_FUTURE_DATA: 3 },
		MutationObserver: class {
			observe() {}
			disconnect() {}
		},
		__IS_DEV__: false,
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	let available = false;
	let preview = true;
	const left = { parentElement: {} };
	const video = Object.assign(new EventTarget(), { readyState: 0, closest: () => player });
	const load = Object.defineProperty(new Event("loadstart"), "target", { value: video });
	const loaded = Object.defineProperty(new Event("loadedmetadata"), "target", { value: video });
	const player = {
		closest: () => (preview ? {} : null),
		querySelector: (s: string) => (s === ".video-stream" ? video : left),
	};
	const { trackWatchPlayer } = await import("../src/inject/shared/watchPlayer");
	const initPlayer = t.mock.fn();
	const sync = trackWatchPlayer({ probe: { initPlayer } });
	available = true;
	document.dispatchEvent(load);
	preview = false;
	location.pathname = "/shorts/AAAAAAAAAAA";
	document.dispatchEvent(load);
	assert.equal(initPlayer.mock.callCount(), 0);
	location.pathname = "/watch";
	for (let i = 0; i < 100; i++) {
		document.dispatchEvent(load);
		document.dispatchEvent(loaded);
	}
	assert.equal(initPlayer.mock.callCount(), 1);
	available = false;
	sync();
	assert.equal(initPlayer.mock.calls[0].arguments[0].aborted, true);
});

test("related changes never re-enable a disabled plugin or dispatch a toggle twice", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
	});
	const { updatePlugins } = await import("../src/inject/shared/plugins");
	const events: string[] = [];
	const plugins = {
		"index.videoPerRow.enable": {
			enable: () => events.push("enable"),
			disable: () => events.push("disable"),
			configUpdate: () => true,
		},
	};
	const changed: typeof defaults = { ...defaults, "index.videoPerRow.count": 7 };
	const enabled = { ...changed, "index.videoPerRow.enable": true };
	updatePlugins(plugins, defaults, changed);
	assert.deepEqual(events, []);
	updatePlugins(plugins, changed, enabled);
	updatePlugins(plugins, enabled, { ...enabled, "index.videoPerRow.count": 5 });
	updatePlugins(plugins, enabled, defaults);
	assert.deepEqual(events, ["enable", "enable", "disable"]);
});

test("watch player follows replaced streams, controls and cached roots without duplicate callbacks", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	const { trackWatchPlayer } = await import("../src/inject/shared/watchPlayer");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const stream = (src: string) => Object.assign(new EventTarget(), { src, readyState: 4 });
	const a = stream("A");
	let current = a;
	let left = { parentElement: {} };
	let id = "AAAAAAAAAAA";
	const first = {
		querySelector: (selector: string) => (selector === ".video-stream" ? current : left),
		getVideoData: () => ({ video_id: id }),
	};
	let root: typeof first | null = first;
	const page = Object.assign(new EventTarget(), { querySelector: () => root });
	const globals = {
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		document: page,
		MutationObserver: class {
			observe() {}
			disconnect() {}
		},
		HTMLMediaElement: { HAVE_FUTURE_DATA: 3 },
		__IS_DEV__: false,
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const changes: (string | null)[] = [];
	let pauses = 0;
	const sync = trackWatchPlayer({
		checker: {
			initPlayer(signal) {
				videoPlayer.videoStream?.addEventListener("pause", () => pauses++, { signal });
			},
			videoSrcChange(_, next) {
				changes.push(next);
			},
		},
	});
	a.src = "A2";
	a.src = "A3";
	a.dispatchEvent(new Event("canplay"));
	a.dispatchEvent(new Event("canplay"));
	left = { parentElement: {} };
	sync();
	a.dispatchEvent(new Event("pause"));
	assert.equal(pauses, 1);
	current = stream("B");
	sync();
	a.dispatchEvent(new Event("pause"));
	assert.equal(pauses, 1);
	assert.equal(videoPlayer.videoStream, current);
	root = { ...first };
	sync();
	root = first;
	sync();
	assert.equal(videoPlayer.player, first);
	assert.deepEqual(changes, ["A", "A3", "B", "B", "B"]);
	// MSE can keep the same URL while the player advances to the next watch page.
	location.search = "?v=CCCCCCCCCCC";
	page.dispatchEvent(new Event("yt-navigate-finish"));
	assert.equal(changes.length, 5);
	id = "CCCCCCCCCCC";
	sync();
	current.dispatchEvent(new Event("canplay"));
	assert.equal(changes.length, 6);

	current = stream("loading");
	current.readyState = 0;
	sync();
	assert.equal(changes.length, 6);
	current.readyState = 3;
	current.dispatchEvent(new Event("canplay"));
	sync();
	assert.deepEqual(changes.slice(5), ["B", "loading"]);
	root = null;
	sync();
	current.dispatchEvent(new Event("pause"));
	assert.equal(pauses, 1);
	assert.equal(videoPlayer.videoStream, null);
});

test("comment and metadata observers disconnect when a cached ancestor disappears", async (t) => {
	let live = 0;
	const node = {};
	let current = [node];
	const globals = {
		__IS_DEV__: false,
		document: { querySelectorAll: () => current },
		MutationObserver: class {
			observe(_target: unknown, options: MutationObserverInit) {
				assert.deepEqual(options.attributeFilter, expectedFilter);
				live++;
			}
			disconnect() {
				live--;
			}
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { trackPluginElements } = await import("../src/inject/shared/plugins");
	let expectedFilter: string[] | undefined;
	for (const hook of ["initComments", "initWatchMetadata"] as const) {
		expectedFilter = hook === "initComments" ? ["href"] : undefined;
		current = [node];
		let mounts = 0;
		const sync = trackPluginElements({ one: { [hook]: () => mounts++ } }, "element", hook);
		sync();
		sync();
		assert.equal(live, 1);
		current = [];
		sync();
		assert.equal(live, 0);
		current = [node];
		sync();
		assert.equal(mounts, 2);
		current = [];
		sync();
	}
});

test("a broken comment listener does not drop the following listener's batch", async (t) => {
	let notify!: MutationCallback;
	const host = { isConnected: true };
	Object.assign(globalThis, {
		__IS_DEV__: false,
		document: { querySelectorAll: () => [host] },
		MutationObserver: class {
			constructor(fn: MutationCallback) {
				notify = fn;
			}
			observe() {}
		},
	});
	t.after(() => {
		for (const k of ["__IS_DEV__", "document", "MutationObserver"]) Reflect.deleteProperty(globalThis, k);
	});
	const { trackPluginElements } = await import("../src/inject/shared/plugins");
	const next = t.mock.fn();
	t.mock.method(console, "error", () => {});
	trackPluginElements(
		{
			a: {
				initComments(_, add) {
					add(() => {
						throw Error("bad");
					});
				},
			},
			b: {
				initComments(_, add) {
					add(next);
				},
			},
		},
		"ytd-comments",
		"initComments",
	)();
	notify([], {} as MutationObserver);
	assert.equal(next.mock.callCount(), 1);
});
