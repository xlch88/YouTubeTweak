import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { getEventListeners } from "node:events";

class Control extends EventTarget {
	title = "";
	children: Control[] = [];
	parentElement?: Control;
	className = "";
	dataset: Record<string, string> = {};
	style = { setProperty() {}, getPropertyValue: () => "", removeProperty() {} };
	classList = { toggle() {}, contains: () => false, add() {}, remove() {} };
	get firstChild() {
		return this.children[0];
	}
	append(...nodes: Control[]) {
		for (const node of nodes) this.insertBefore(node);
	}
	appendChild(node: Control) {
		this.append(node);
		return node;
	}
	insertBefore(node: Control) {
		node.remove();
		this.children.push(node);
		node.parentElement = this;
	}
	remove() {
		if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
		this.parentElement = undefined;
	}
	replaceChildren(...nodes: Control[]) {
		this.children = [];
		this.append(...nodes);
	}
	getAttribute() {
		return null;
	}
	setAttribute() {}
	hasAttribute() {
		return false;
	}
	removeAttribute() {}
	querySelector(selector: string): Control | undefined {
		for (const child of this.children) {
			if (selector === "." + child.className) return child;
			const nested = child.querySelector(selector);
			if (nested) return nested;
		}
	}
	matches(selector: string) {
		return selector.split(", ").includes("." + this.className);
	}
	querySelectorAll(selector: string) {
		return this.children.filter((child) => child.matches(selector));
	}
	closest() {
		return null;
	}
	contains(node: Control): boolean {
		return this === node || this.children.some((child) => child.contains(node));
	}
	getBoundingClientRect() {
		return { width: 500, height: 740, left: 200, bottom: 740 };
	}
}

function installPage(t: import("node:test").TestContext, url: string, querySelector: (selector: string) => unknown) {
	const frames = new Map<number, FrameRequestCallback>();
	let frameId = 0;
	const globals = {
		requestAnimationFrame(callback: FrameRequestCallback) {
			frames.set(++frameId, callback);
			return frameId;
		},
		cancelAnimationFrame(id: number) {
			frames.delete(id);
		},
		__IS_DEV__: false,
		location: new URL(url),
		innerWidth: 1200,
		document: Object.assign(new Control(), {
			querySelector,
			getElementById: () => null,
			body: new Control(),
			head: new Control(),
			createElement: () => new Control(),
		}),
		window: Object.assign(new EventTarget(), { location: new URL(url), clearTimeout, setTimeout: () => 1 }),
		HTMLMediaElement: { HAVE_FUTURE_DATA: 3, HAVE_METADATA: 1 },
		Element: Control,
		getComputedStyle: (el: object) => el,
		localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
		matchMedia: () => ({ matches: true }),
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	return Object.assign(new Control(), { readyState: 4, playbackRate: 1, volume: 0.5, preservesPitch: true, frames });
}

test("touch controls use pointerup with or without a compatibility click and preserve slider and mouse input", async (t) => {
	installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	const { watchPlayerControlTaps } = await import("../src/inject/util/playerControlCollapse");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const player = new Control();
	const previousPlayer = videoPlayer.player;
	videoPlayer.player = player as unknown as typeof videoPlayer.player;
	Object.assign(globalThis, { MouseEvent: Event });
	t.after(() => {
		videoPlayer.player = previousPlayer;
		Reflect.deleteProperty(globalThis, "MouseEvent");
	});
	let moves = 0;
	player.addEventListener("mousemove", () => moves++);
	const timers = new Map<number, () => void>();
	Object.assign(window, {
		setInterval(callback: () => void, delay: number) {
			assert.equal(delay, 600);
			assert.equal(timers.size, 0);
			timers.set(1, callback);
			return 1;
		},
		clearInterval: (id: number) => timers.delete(id),
	});
	const binding = new AbortController();
	const strip = Object.assign(new Control(), { isConnected: true });
	strip.matches = (selector) => selector.includes("body") || selector === "." + strip.className;
	const icon = Object.assign(new Control(), { display: "flex", pointerEvents: "auto" });
	const other = Object.assign(new Control(), { display: "flex", pointerEvents: "none" });
	const classes = new Set<string>();
	Object.assign(strip.classList, {
		add: (name: string) => classes.add(name),
		remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
		toggle: (name: string, value: boolean) => (value ? classes.add(name) : classes.delete(name)),
	});
	strip.querySelectorAll = () => [icon, other];
	strip.append(icon, other);
	let actions = 0;
	Object.assign(icon, {
		closest: (selector: string) => (selector.includes("body") ? strip : selector === "span" ? icon : null),
		onclick: (event: PointerEvent) => {
			assert.equal(event.type, "pointerup");
			actions++;
		},
	});
	watchPlayerControlTaps(binding.signal);
	function dispatch(type: string, target: Control = icon, pointerType = "touch", detail = 1, pointerId = 1) {
		let stopped = false;
		for (const listener of getEventListeners(document, type)) {
			listener({
				type,
				clientX: 152,
				clientY: 570,
				target,
				pointerType,
				pointerId,
				detail,
				timeStamp: performance.now(),
				isPrimary: true,
				isTrusted: !!pointerType,
				preventDefault() {},
				stopPropagation: () => (stopped = true),
			});
		}
		return stopped;
	}
	Object.assign(other, { pointerEvents: "auto", offsetWidth: 0 });
	assert.equal(dispatch("pointerdown"), true);
	other.pointerEvents = "none";
	dispatch("pointerup", icon, "touch", 1, 2);
	assert.equal(classes.size, 0);
	assert.equal(dispatch("pointerup"), true);
	assert(classes.has("yttweak-tap-open"));
	assert.equal(dispatch("click", icon, "mouse"), true);
	assert(classes.has("yttweak-tap-open"));
	assert.equal(moves, 1);
	for (let i = 0; i < 30; i++) timers.get(1)!();
	assert.equal(moves, 31);
	assert.equal(actions, 0);
	assert.equal(dispatch("pointerdown"), false);
	dispatch("pointerup");
	assert.equal(actions, 1);
	assert.equal(timers.size, 0);
	assert.equal(dispatch("click", new Control(), "mouse"), true);
	assert.equal(dispatch("click", icon, "mouse"), true);
	assert.equal(dispatch("click", icon, "mouse", 0), false);
	assert.equal(classes.size, 0);

	// Safari may deliver neither compatibility click.
	dispatch("pointerdown");
	dispatch("pointerup");
	dispatch("pointerdown");
	dispatch("pointerup");
	assert.equal(actions, 2);
	assert.equal(classes.size, 0);
	dispatch("pointerdown");
	dispatch("pointercancel");
	dispatch("pointerup");
	assert.equal(dispatch("click"), false);
	dispatch("pointerdown");
	dispatch("pointerup");
	dispatch("pointerdown", new Control());
	assert.equal(timers.size, 0);
	assert.equal(classes.size, 0);
	dispatch("pointerdown");
	dispatch("pointerup");
	dispatch("pointermove", icon, "mouse");
	assert.equal(timers.size, 0);
	assert.equal(classes.size, 0);
	assert.equal(dispatch("pointerdown", icon, "mouse"), false);
	assert.equal(dispatch("click", icon, "mouse"), false);

	// A narrow native group clips the expanded strip. Widening it must restore the controls immediately.
	const left = Object.assign(new Control(), { className: "ytp-left-controls" });
	left.append(strip);
	let edge = 398;
	left.getBoundingClientRect = () => ({ left: 28, right: edge, width: edge - 28, height: 48, bottom: 600 });
	strip.getBoundingClientRect = () => ({ left: 78, right: 398, width: 320, height: 48, bottom: 600 });
	const observed = new Set<Control>();
	let resize!: () => void;
	Object.assign(globalThis, {
		ResizeObserver: class {
			constructor(callback: () => void) {
				resize = callback;
			}
			observe(element: Control) {
				observed.add(element);
			}
			disconnect() {
				observed.clear();
			}
		},
	});
	t.after(() => {
		Reflect.deleteProperty(globalThis, "ResizeObserver");
	});
	dispatch("pointerdown");
	dispatch("pointerup");
	assert(observed.has(strip) && observed.has(left));
	for (edge of [398, 324, 610, 324]) {
		resize();
		assert.equal(classes.has("yttweak-tap-overflow"), edge < 398);
	}
	dispatch("pointerdown", new Control());
	assert.equal(observed.size, 0);
	assert.equal(classes.size, 0);
	strip.remove();

	strip.className = "yttweak-speed-buttons";
	document.body.hasAttribute = (name) => name === "yttweak-enable-speed-slider";
	dispatch("pointerdown");
	dispatch("pointerup");
	assert.equal(dispatch("pointerdown"), false);
	assert.equal(dispatch("pointerup"), false);
	assert.equal(dispatch("click"), true);
	assert.equal(actions, 2);
	assert.equal(classes.size, 0);
	dispatch("pointerdown");
	dispatch("pointerup");
	strip.isConnected = false;
	timers.get(1)!();
	assert.equal(timers.size, 0);
	assert.equal(classes.size, 0);
	strip.isConnected = true;
	dispatch("pointerdown");
	dispatch("pointerup");
	assert.equal(timers.size, 1);
	binding.abort();
	assert.equal(timers.size, 0);
	assert.equal(getEventListeners(document, "pointerdown").length, 0);
	assert.equal(getEventListeners(document, "pointerup").length, 0);
});

test("collapse follows late native controls at a fixed player width and stops on detach", async (t) => {
	const video = installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { watchPlayerControlLayout, shouldCollapsePlayerControls } = await import("../src/inject/util/playerControlCollapse");
	const controls = new Control();
	const left = new Control();
	left.className = "ytp-left-controls";
	const right = new Control();
	right.className = "ytp-right-controls";
	let width = 0;
	right.getBoundingClientRect = () => ({ ...controls.getBoundingClientRect(), width });
	controls.append(left);
	const observed = new Set<Control>();
	let resize!: () => void, change!: () => void;
	Object.assign(globalThis, {
		MutationObserver: class {
			constructor(callback: () => void) {
				change = callback;
			}
			observe() {}
			disconnect() {}
		},
		ResizeObserver: class {
			constructor(callback: () => void) {
				resize = callback;
			}
			observe(element: Control) {
				observed.add(element);
			}
			disconnect() {
				observed.clear();
			}
		},
	});
	Object.assign(videoPlayer, { controls, videoStream: video });
	t.after(() => {
		videoPlayer.controls = videoPlayer.videoStream = null;
		Reflect.deleteProperty(globalThis, "MutationObserver");
		Reflect.deleteProperty(globalThis, "ResizeObserver");
	});
	const binding = new AbortController();
	const states: boolean[] = [];
	watchPlayerControlLayout(binding.signal, () => states.push(shouldCollapsePlayerControls("auto")));
	controls.append(right);
	change();
	assert.ok(observed.has(right));
	for (width of [0, 510, 100]) {
		resize();
		video.dispatchEvent(new Event("canplay"));
		assert.equal(video.frames.size, 1);
		for (const callback of video.frames.values()) callback(0);
		video.frames.clear();
	}
	assert.deepEqual(states, [false, true, false]);
	resize();
	binding.abort();
	assert.equal(observed.size, 0);
	assert.equal(video.frames.size, 0);
});

test("resizing adjacent controls measures both strips without expanding them or restarting transitions", async (t) => {
	installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: config } = await import("../src/inject/config");
	const { shouldCollapsePlayerControls } = await import("../src/inject/util/playerControlCollapse");
	const previous = config.config;
	config.config = { ...previous, "player.ui.collapseSpeedButtons": "auto", "player.ui.functionButtons.collapseButtons": "auto" };
	t.after(() => {
		config.config = previous;
		videoPlayer.controls = null;
	});
	const controls = new Control();
	const left = Object.assign(new Control(), { className: "ytp-left-controls" });
	const right = Object.assign(new Control(), { className: "ytp-right-controls" });
	const speed = Object.assign(new Control(), { className: "yttweak-speed-buttons" });
	const track = Object.assign(new Control(), { className: "yttweak-speed-button-track" });
	const functions = Object.assign(new Control(), { className: "yttweak-player-function-buttons" });
	const pitch = Object.assign(new Control(), { className: "yttweak-pitch-toggle" });
	pitch.getBoundingClientRect = () => ({ ...controls.getBoundingClientRect(), width: 40 });
	for (const strip of [speed, functions]) {
		Object.assign(strip, {
			marginLeft: "10px",
			marginRight: "0px",
			paddingLeft: "4px",
			paddingRight: "4px",
			getPropertyValue: (key: string) =>
				key === "--yttweak-button-width" ? (strip === speed ? "48px" : "42px") : strip === speed ? "4px" : "3px",
			classList: {
				add: () => assert.fail("live strip changed during measurement"),
				remove: () => assert.fail("live strip changed during measurement"),
			},
		});
	}
	track.append(new Control(), new Control(), Object.assign(new Control(), { display: "none" }));
	functions.append(new Control(), new Control());
	speed.append(track, pitch);
	left.append(functions);
	controls.append(left, speed, right);
	Object.assign(videoPlayer, { controls });
	// 500px bar minus 158px for speeds and pitch, and 105px for function buttons.
	for (const width of [200, 236, 237, 248, 236]) {
		right.getBoundingClientRect = () => ({ ...controls.getBoundingClientRect(), width });
		assert.equal(shouldCollapsePlayerControls("auto"), width >= 237);
	}
	config.config["player.ui.collapseSpeedButtons"] = "always";
	right.getBoundingClientRect = () => ({ ...controls.getBoundingClientRect(), width: 248 });
	assert.equal(shouldCollapsePlayerControls("auto"), false);
});

test("watch startup restores before buffering, survives a player move and never overwrites a manual choice", async (t) => {
	const id = "AAAAAAAAAAA";
	let embedded = false;
	let ad = false;
	const seekClasses = new Set<string>();
	let owner = id;
	const controls = new Control();
	const left = Object.assign(new Control(), { parentElement: controls });
	const video = Object.assign(
		installPage(t, "https://www.youtube.com/watch?v=" + id, (s) =>
			s === (embedded ? "ytd-player #movie_player" : "#player-api #movie_player") ? player : null,
		),
		{ readyState: 0, src: "blob:first", isConnected: true },
	);
	const player = Object.assign(new Control(), {
		classList: { contains: (name: string) => (ad && name === "ad-showing") || seekClasses.has(name) },
		querySelector: (s: string) => (s === ".video-stream" ? video : left),
		getVideoData: () => ({ video_id: id }),
		getPlaybackRate: () => video.playbackRate,
		getPlayerResponse: () => ({
			videoDetails: { videoId: owner },
			microformat: { playerMicroformatRenderer: { ownerProfileUrl: "http://www.youtube.com/@artist", category: "Games" } },
		}),
		setPlaybackRate(rate: number) {
			video.playbackRate = rate;
			player.dispatchEvent(new Event("onPlaybackRateChange"));
		},
	});
	class Observer {
		observe() {}
		disconnect() {}
	}
	Object.assign(globalThis, { MutationObserver: Observer, ResizeObserver: Observer });
	const { trackWatchPlayer } = await import("../src/inject/shared/watchPlayer");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: speed, applyPlaybackSpeed } = await import("../src/inject/plugins/player-speedButton");
	const { default: config } = await import("../src/inject/config");
	const { default: memory } = await import("../src/inject/memory");
	const previous = config.config;
	config.config = {
		...previous,
		"player.ui.enableSpeedButtons": true,
		"player.ui.showPitchButton": false,
		"player.ui.collapseSpeedButtons": "always",
	};
	t.after(() => {
		config.config = previous;
		videoPlayer.player = videoPlayer.controls = videoPlayer.videoStream = null;
		Reflect.deleteProperty(globalThis, "MutationObserver");
		Reflect.deleteProperty(globalThis, "ResizeObserver");
	});
	const reads = t.mock.method(memory, "get", async (channel: string): Promise<number | null> => (channel ? null : 1.5));
	const writes = t.mock.method(memory, "setMany", async () => true);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const ready = t.mock.fn();
	const sync = trackWatchPlayer({ ...speed, probe: { videoSrcChange: ready } });
	await setImmediate();
	assert.equal(video.playbackRate, 1.5);
	assert.equal(controls.children.length, 1);
	embedded = true;
	for (let i = 0; i < 100; i++) {
		video.dispatchEvent(new Event("loadedmetadata"));
		sync();
	}
	assert.equal(ready.mock.callCount(), 0);
	assert.equal(reads.mock.callCount(), 2);
	video.playbackRate = 1;
	video.readyState = 3;
	video.dispatchEvent(new Event("canplay"));
	assert.equal(video.playbackRate, 1.5);
	assert.equal(ready.mock.callCount(), 1);
	assert.equal(controls.children.length, 1);
	assert.equal(reads.mock.callCount(), 2);

	video.readyState = 0;
	video.src = "blob:second";
	owner = "BBBBBBBBBBB";
	video.dispatchEvent(new Event("loadedmetadata"));
	owner = id;
	ad = true;
	video.dispatchEvent(new Event("loadedmetadata"));
	assert.equal(reads.mock.callCount(), 2);
	ad = false;
	video.dispatchEvent(new Event("loadedmetadata"));
	await applyPlaybackSpeed(2);
	await setImmediate();
	video.readyState = 3;
	sync();
	await setImmediate();
	assert.equal(video.playbackRate, 2);
	assert.equal(reads.mock.callCount(), 3);
	t.mock.timers.tick(250);
	assert.equal(writes.mock.callCount(), 0);
	assert.equal(getEventListeners(player, "onPlaybackRateChange").length, 1);

	config.config["player.ui.enableSpeedButtons"] = false;
	ad = true;
	player.setPlaybackRate(1);
	ad = false;
	t.mock.timers.tick(250);
	assert.equal(writes.mock.callCount(), 0);
	player.setPlaybackRate(1.05);
	player.setPlaybackRate(1.1);
	await Promise.resolve();
	t.mock.timers.tick(250);
	assert.equal(writes.mock.callCount(), 1);
	assert.deepEqual(writes.mock.calls[0].arguments[0], [
		{ channelId: "", key: "s", value: 1.1 },
		{ channelId: "@artist", key: "s", value: 1.1 },
	]);

	// Native mouse/Space holds emit both rate changes before updating the seek classes.
	player.setPlaybackRate(2);
	seekClasses.add("ytp-unified-seek-active");
	await Promise.resolve();
	t.mock.timers.tick(1000);
	assert.equal(writes.mock.callCount(), 1);
	player.setPlaybackRate(1.1);
	seekClasses.add("ytp-unified-seek-shrinking");
	await Promise.resolve();
	t.mock.timers.tick(250);
	assert.equal(writes.mock.callCount(), 1);
	player.setPlaybackRate(2);
	await Promise.resolve();
	t.mock.timers.tick(250);
	assert.deepEqual(writes.mock.calls[1].arguments[0], [
		{ channelId: "", key: "s", value: 2 },
		{ channelId: "@artist", key: "s", value: 2 },
	]);
	seekClasses.clear();

	// A late channel read must not change the next video, even when YouTube reuses the element.
	video.readyState = 1;
	const delayed = Promise.withResolvers<number>();
	reads.mock.mockImplementationOnce(() => delayed.promise);
	video.dispatchEvent(new Event("loadedmetadata"));
	location.search = "?v=CCCCCCCCCCC";
	delayed.resolve(1.75);
	await setImmediate();
	assert.equal(reads.mock.callCount(), 4);
	assert.equal(video.playbackRate, 2);

	// A reused player may reset to normal without emitting a rate event.
	location.search = "?v=" + id;
	video.src = "blob:third";
	video.readyState = 4;
	video.playbackRate = 1;
	config.config["player.settings.saveSpeed"] = false;
	sync();
	player.setPlaybackRate(2);
	await setImmediate();
	t.mock.timers.tick(250);
	assert.deepEqual(writes.mock.calls[2].arguments[0], [{ channelId: "@artist", key: "s", value: 2 }]);
});

test("Shorts waits for matching channel, category and quality, and respects manual speed", async (t) => {
	let id = "BBBBBBBBBBB";
	let owner = "A";
	let category = "Games";
	let levels: string[] = [];
	const qualities: string[] = [];
	const video = installPage(t, "https://www.youtube.com/shorts/" + id, (s) => (s === "ytd-shorts #shorts-player" ? player : null));
	const player = Object.assign(new Control(), {
		id: "shorts-player",
		getPlaybackRate: () => video.playbackRate,
		querySelector: () => video,
		getVideoData: () => ({ video_id: id }),
		getPlayerResponse: () => ({
			videoDetails: { videoId: owner.repeat(11) },
			microformat: { playerMicroformatRenderer: { ownerProfileUrl: "http://www.youtube.com/@" + owner, category } },
		}),
		getVolume: () => 50,
		setPlaybackRate(rate: number) {
			video.playbackRate = rate;
		},
		getAvailableQualityLevels: () => levels,
		setPlaybackQuality: (quality: string) => qualities.push(quality),
		setPlaybackQualityRange() {},
	});
	const { syncShorts } = await import("../src/inject/util/shorts");
	const { applyPlaybackSpeed } = await import("../src/inject/plugins/player-speedButton");
	const { default: config } = await import("../src/inject/config");
	const { default: memory } = await import("../src/inject/memory");
	const reads = t.mock.method(memory, "get", async () => 2);
	const writes = t.mock.method(memory, "setMany", async () => true);
	const previousConfig = config.config;
	config.config = {
		...previousConfig,
		"player.ui.enableSpeedButtons": true,
		"player.settings.keepMusicVideosAtNormalSpeed": true,
		"player.settings.lockQuality": true,
		"player.settings.saveSpeed": true,
		"player.settings.saveSpeedByChannel": true,
	};
	t.after(() => {
		config.config = previousConfig;
	});
	syncShorts(true);
	await setImmediate();
	assert.equal(reads.mock.callCount(), 0);
	await applyPlaybackSpeed(1.5, { persist: true });
	assert.deepEqual(writes.mock.calls[0].arguments[0], [{ channelId: "", key: "s", value: 1.5 }]);
	owner = "B";
	syncShorts(true);
	levels = ["hd1080"];
	syncShorts(true);
	await setImmediate();
	assert.equal(video.playbackRate, 1.5);
	assert.deepEqual(qualities, ["hd1080"]);
	id = "CCCCCCCCCCC";
	location.pathname = "/shorts/" + id;
	syncShorts(true);
	owner = "C";
	category = "";
	syncShorts(true);
	category = "Music";
	syncShorts(true);
	await setImmediate();
	assert.equal(video.playbackRate, 1);
	assert.equal(reads.mock.callCount(), 0);
	id = "DDDDDDDDDDD";
	location.pathname = "/shorts/" + id;
	owner = "D";
	category = "Games";
	syncShorts(true);
	await setImmediate();
	assert.equal(video.playbackRate, 2);
	assert.deepEqual(reads.mock.calls[0].arguments, ["@D", "s"]);

	// The next two Shorts reuse the same video element. E's slow read cannot override F.
	let resolveSpeed!: (value: number) => void;
	const delayed = new Promise<number>((resolve) => (resolveSpeed = resolve));
	reads.mock.mockImplementationOnce(() => delayed);
	id = "EEEEEEEEEEE";
	location.pathname = "/shorts/" + id;
	owner = "E";
	syncShorts(true);
	assert.deepEqual(reads.mock.calls[1].arguments, ["@E", "s"]);
	id = "FFFFFFFFFFF";
	location.pathname = "/shorts/" + id;
	owner = "F";
	category = "Music";
	syncShorts(true);
	resolveSpeed(3);
	await setImmediate();
	assert.equal(video.playbackRate, 1);
	const { getWheelSpeed } = await import("../src/inject/shared/speed");
	const previous = config.config["player.ui.speedButtons"];
	const pitch = config.config["player.ui.showPitchButton"];
	config.config["player.ui.showPitchButton"] = false;
	config.config["player.ui.speedButtons"] = [0.5, 2];
	syncShorts(true);
	const rates = document.body.querySelector(".rates")!;
	assert.deepEqual(
		Array.from(rates.children, (button) => (button as HTMLButtonElement).value),
		["0.5", "2"],
	);
	assert.equal(getWheelSpeed(0.5, -1), 2);
	assert.equal(getWheelSpeed(2, 1), 0.5);
	config.config["player.ui.speedButtons"] = [];
	syncShorts(true);
	assert.equal(rates.children.length, 0);
	config.config["player.ui.speedButtons"] = previous;
	config.config["player.ui.showPitchButton"] = pitch;
	syncShorts(false);
	assert.equal(getEventListeners(player, "onPlaybackRateChange").length, 0);
});

test("Music keeps a single wheel handler across narrow and wide layouts and replaces it with the bar", async (t) => {
	const right = Object.assign(new Control(), { display: "flex" });
	const middle = new Control();
	const expanded = new Control();
	let bar = Object.assign(new Control(), {
		visibility: "visible",
		querySelector: (selector: string) => (selector === ".right-controls" ? right : middle),
	});
	const video = installPage(t, "https://music.youtube.com/watch?v=AAAAAAAAAAA", (s) =>
		s === "#movie_player" ? player : s.includes("ytmusic-player-controls") ? expanded : bar,
	);
	const player = Object.assign(new Control(), { querySelector: () => video, getVolume: () => 50 });
	const { default: config } = await import("../src/inject/config");
	const previous = config.config;
	config.config = { ...previous, "music.speed": true, "music.wheel": true };
	t.after(() => {
		config.config = previous;
	});
	const { syncMusicPlayer } = await import("../src/inject/util/musicPlayer");
	syncMusicPlayer();
	const controls = right.firstChild;
	right.display = "none";
	syncMusicPlayer();
	assert.equal(controls, middle.firstChild);
	assert.equal(getEventListeners(bar, "wheel").length, 1);
	assert.equal(getEventListeners(right, "wheel").length, 0);
	const target = Object.assign(new Control(), { closest: (selector: string) => (selector.includes(".speed") ? controls : null) });
	const wheel = getEventListeners(controls, "wheel")[0];
	wheel({ target, deltaY: -1, preventDefault() {}, stopImmediatePropagation() {} });
	assert.equal(video.playbackRate, 1.5);
	bar.visibility = "hidden";
	syncMusicPlayer();
	assert.equal(controls, expanded.firstChild);
	assert.equal(getEventListeners(controls, "wheel").length, 1);
	assert.equal(video.playbackRate, 1.5);
	bar.visibility = "visible";
	syncMusicPlayer();
	assert.equal(controls, middle.firstChild);
	right.display = "flex";
	syncMusicPlayer();
	assert.equal(controls, right.firstChild);
	wheel({ target, deltaY: 1, preventDefault() {}, stopImmediatePropagation() {} });
	assert.equal(video.playbackRate, 1);
	const old = bar;
	bar = Object.assign(new Control(), { querySelector: old.querySelector, visibility: "visible" });
	syncMusicPlayer();
	assert.equal(getEventListeners(old, "wheel").length, 0);
	assert.equal(getEventListeners(controls, "wheel").length, 0);
	assert.equal(getEventListeners(bar, "wheel").length, 1);
});

test("Music polling adds late captions once without resending the same player response", async (t) => {
	const id = "AAAAAAAAAAA";
	const video: Record<string, unknown> = { videoDetails: { videoId: id } };
	const player = Object.assign(new Control(), { getVideoData: () => ({ video_id: id }), getPlayerResponse: () => video });
	installPage(t, "https://music.youtube.com/watch?v=" + id, () => player);
	const { default: wire } = await import("../src/inject/wirelessRedstone");
	const { initMusicInsights } = await import("../src/inject/util/musicInsights");
	initMusicInsights();
	const read = (previous: object) => new Promise<Record<string, unknown>>((resolve) => wire.handlers.getInsightsData(previous, resolve));
	assert.equal((await read({})).video, video);
	const captions = { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "en" }] } };
	video.captions = captions;
	const result = await read({ videoId: id, needCaptions: true });
	assert.equal(result.captions, captions);
	assert.equal(result.video, undefined);
	assert.equal((await read({ videoId: id, needCaptions: false })).captions, undefined);
	assert.equal((await read({ videoId: "BBBBBBBBBBB", needCaptions: true })).video, video);
});

test("widgets gate music independently and ignore stale categories on reused players", async (t) => {
	const video = installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	Object.assign(window, { top: window });
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: config } = await import("../src/inject/config");
	const { createWidget, widgetStates } = await import("../src/inject/shared/widget");
	const { updatePlugins } = await import("../src/inject/shared/plugins");
	const { metadata } = await import("../src/inject/shared/player");
	const oldMetadata = metadata.video;
	metadata.video = null;
	const previous = { ...videoPlayer };
	const settings = config.config;
	config.config = { ...settings, "other.widgets.club": true, "other.widgets.club.musicOnly": true };
	let id = "AAAAAAAAAAA";
	let category = "";
	const player = {
		getVideoData: () => ({ video_id: id }),
		getPlayerResponse: () => ({ videoDetails: { videoId: id }, microformat: { playerMicroformatRenderer: { category } } }),
	};
	Object.assign(videoPlayer, { player, videoStream: Object.assign(video, { isConnected: true }) });
	const active = new Set<string>();
	const widgets = (["other.widgets.club", "other.widgets.metronome"] as const).map((key) =>
		createWidget(
			key,
			() => active.add(key),
			() => active.delete(key),
		),
	);
	t.after(() => {
		for (const widget of widgets) widget.disable();
		metadata.video = oldMetadata;
		config.config = settings;
		Object.assign(videoPlayer, previous);
	});
	for (const widget of widgets) widget.enable();
	assert.deepEqual([...active], ["other.widgets.metronome"]);
	category = "音乐";
	video.dispatchEvent(new Event("timeupdate"));
	assert.equal(active.size, 2);
	assert.equal(getEventListeners(video, "timeupdate").length, 0);
	location.href = "https://www.youtube.com/watch?v=BBBBBBBBBBB";
	document.dispatchEvent(new Event("yt-navigate-finish"));
	assert.deepEqual([...active], ["other.widgets.metronome"]);
	id = "BBBBBBBBBBB";
	category = "Gaming";
	document.dispatchEvent(new Event("yt-page-data-updated"));
	assert.equal(getEventListeners(video, "timeupdate").length, 0);
	assert.deepEqual([...active], ["other.widgets.metronome"]);
	const state = widgetStates.get("other.widgets.club")!;
	assert.equal(state.active, false);
	state.override = id;
	state.sync();
	assert.equal(state.active, true);
	assert.equal(active.size, 2);
	id = "CCCCCCCCCCC";
	location.href = "https://www.youtube.com/watch?v=" + id;
	document.dispatchEvent(new Event("yt-navigate-finish"));
	assert.equal(state.active, false);
	assert.equal(state.override, "");
	const before = config.config;
	config.config = { ...before, "other.widgets.club.musicOnly": false };
	updatePlugins({ "other.widgets.club": widgets[0] }, before, config.config);
	assert.equal(active.size, 2);
});

test("metronome loads only on watch pages and cancels late scripts", async (t) => {
	const video = installPage(t, "https://www.youtube.com/", () => null);
	Object.assign(window, { top: window });
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: wire } = await import("../src/inject/wirelessRedstone");
	const { default: plugins } = await import("../src/inject/plugins/other-metronome");
	const widget = plugins["other.widgets.metronome"];
	const previous = { ...videoPlayer };
	Object.assign(videoPlayer, { player: new Control(), videoStream: Object.assign(video, { isConnected: true }) });
	t.after(() => {
		widget.disable();
		Object.assign(videoPlayer, previous);
	});
	const requests: (string | null)[] = [];
	t.mock.method(wire, "send", (action: string, request: string | null) => {
		assert.equal(action, "loadMetronome");
		requests.push(request);
	});
	const player = new AbortController();
	widget.initPlayer(player.signal);
	widget.videoSrcChange();
	widget.enable();
	location.href = "https://www.youtube.com/shorts/AAAAAAAAAAA";
	document.dispatchEvent(new Event("yt-navigate-finish"));
	assert.equal(requests.length, 0);
	location.href = "https://www.youtube.com/watch?v=AAAAAAAAAAA";
	document.dispatchEvent(new Event("yt-navigate-finish"));
	widget.videoSrcChange();
	assert.equal(requests.length, 1);
	const stale = "yttweak-metronome-" + requests[0];
	assert.equal(getEventListeners(document, stale).length, 1);
	widget.disable();
	assert.equal(requests[1], null);
	assert.equal(getEventListeners(document, stale).length, 0);
	assert.equal(getEventListeners(player.signal, "abort").length, 0);
	widget.enable();
	assert.notEqual(requests[2], requests[0]);
	player.abort();
	assert.equal(requests[3], null);
	assert.equal(getEventListeners(document, "yttweak-metronome-" + requests[2]).length, 0);
	widget.disable();
	assert.equal(getEventListeners(document, "yt-navigate-finish").length, 0);
});

test("metronome retries once per video, ignores stale responses and cancels backoff on teardown", async (t) => {
	const video = installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	const timers = new Map<number, () => void>();
	Object.assign(window, {
		top: window,
		setTimeout(callback: () => void, delay: number) {
			assert.equal(timers.size, 0);
			timers.set(delay, callback);
			return delay;
		},
		clearTimeout: (id: number) => timers.delete(id),
	});
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: wire } = await import("../src/inject/wirelessRedstone");
	const { default: plugins } = await import("../src/inject/plugins/other-metronome");
	const widget = plugins["other.widgets.metronome"];
	const previous = { ...videoPlayer };
	Object.assign(videoPlayer, { player: new Control(), videoStream: Object.assign(video, { isConnected: true }) });
	t.after(() => {
		widget.disable();
		Object.assign(videoPlayer, previous);
	});
	const requests: string[] = [];
	t.mock.method(wire, "send", (_: string, id: string | null) => {
		if (id) requests.push("yttweak-metronome-" + id);
	});
	const player = new AbortController();
	widget.initPlayer(player.signal);
	widget.enable();
	timers.get(10000)!();
	assert.equal(getEventListeners(document, requests[0]).length, 0);
	widget.videoSrcChange();
	assert.equal(requests.length, 1);
	timers.get(1000)!();
	assert.equal(requests.length, 2);
	document.dispatchEvent(new Event(requests[0]));
	assert.ok(timers.has(10000));
	document.dispatchEvent(new Event(requests[1]));
	widget.videoSrcChange();
	widget.initPlayer(player.signal);
	assert.equal(requests.length, 2);
	assert.equal(timers.size, 0);
	assert.equal(document.body.children.length, 1);
	document.body.children[0].children[1].dispatchEvent(new Event("click"));
	assert.equal(document.body.children.length, 0);
	assert.equal(requests.length, 3);
	document.dispatchEvent(new Event(requests[2]));
	assert.ok(timers.has(1000));
	widget.disable();
	assert.equal(timers.size, 0);
	widget.enable();
	document.dispatchEvent(new Event(requests[3]));
	assert.ok(timers.has(1000));
	location.href = "https://www.youtube.com/";
	document.dispatchEvent(new Event("yt-navigate-finish"));
	assert.equal(timers.size, 0);
	location.href = "https://www.youtube.com/watch?v=BBBBBBBBBBB";
	document.dispatchEvent(new Event("yt-navigate-finish"));
	document.dispatchEvent(new Event(requests[4]));
	assert.ok(timers.has(1000));
	player.abort();
	assert.equal(timers.size, 0);
});

test("audio gain resets when switching elements, cached players reuse their source", async (t) => {
	const a = installPage(t, "https://www.youtube.com/", () => null);
	const b = new Control();
	let created = 0;
	const sources = new WeakSet();
	class Context {
		currentTime = 0;
		async close() {}
		createMediaElementSource(video: object) {
			if (sources.has(video)) throw new Error("source already bound");
			sources.add(video);
			created++;
			return { connect() {}, disconnect() {} };
		}
		createGain() {
			return {
				connect() {},
				disconnect() {},
				gain: {
					value: 1,
					setValueAtTime(value: number) {
						this.value = value;
					},
				},
			};
		}
	}
	Object.assign(window, { AudioContext: Context });
	const { ensureAudioChain, releaseAudioChain, getAudioChain } = await import("../src/inject/shared/audio");
	const first = await ensureAudioChain(Object.assign(a, { isConnected: true }) as unknown as HTMLVideoElement);
	assert.ok(first);
	first.gain.gain.value = 3;
	assert.equal(getAudioChain(first.video), first);
	assert.ok(getAudioChain(b as unknown as HTMLVideoElement));
	assert.equal(first.gain.gain.value, 3);
	await ensureAudioChain(Object.assign(b, { isConnected: true }) as unknown as HTMLVideoElement);
	assert.equal(first.gain.gain.value, 1);
	assert.equal(await ensureAudioChain(first.video), first);
	Object.assign(first.video, { isConnected: false });
	await ensureAudioChain(b as unknown as HTMLVideoElement);
	Object.assign(first.video, { isConnected: true });
	assert.equal(await ensureAudioChain(first.video), first);
	assert.equal(created, 2);
	releaseAudioChain();
});

test("watch Insights ignores stale player and caption data across a route change", async (t) => {
	const id = "AAAAAAAAAAA";
	installPage(t, "https://www.youtube.com/watch?v=" + id, () => null);
	const { initWatchInsights } = await import("../src/inject/util/watchInsights");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: wire } = await import("../src/inject/wirelessRedstone");
	const video = { videoDetails: { videoId: id }, captions: { tracks: [] } };
	videoPlayer.player = Object.assign(new Control(), { getPlayerResponse: () => video }) as unknown as typeof videoPlayer.player;
	initWatchInsights();
	const read = (name: string) => new Promise<any>((resolve) => wire.handlers[name](null, resolve));
	assert.equal((await read("getInsightsData")).video, video);
	assert.equal(await read("getInsightsCaptions"), video.captions);
	location.search = "?v=BBBBBBBBBBB";
	assert.equal((await read("getInsightsData")).video, null);
	assert.equal(await read("getInsightsCaptions"), null);
	videoPlayer.player = null;
});

test("mini-player applies the return button setting live and floats again after returning", async (t) => {
	const video = installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", () => null);
	const player = Object.assign(new Control(), {
		toggleAttribute() {},
		focus() {},
		getBoundingClientRect: () => ({ width: 800, bottom: 500 - window.scrollY }),
	});
	Object.assign(player.style, { getPropertyPriority: () => "" });
	Object.assign(document, {
		documentElement: { clientWidth: 1200, clientHeight: 800 },
		createElementNS: () => new Control(),
		elementFromPoint: () => null,
	});
	Object.assign(globalThis, {
		HTMLElement: Control,
		MutationObserver: class {
			disconnect() {}
		},
	});
	const frames: FrameRequestCallback[] = [];
	Object.assign(window, {
		scrollY: 1000,
		scrollX: 0,
		requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
		scrollTo: (options: ScrollToOptions | number, y: number) =>
			Object.assign(window, { scrollY: typeof options === "number" ? y : options.top }),
	});
	document.body.appendChild(player as unknown as HTMLElement);
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: config } = await import("../src/inject/config");
	const { default: plugins } = await import("../src/inject/plugins/player-miniPlayer");
	const { i18n, applyMessages } = await import("../src/inject/i18n");
	const { close_floating_player, mini_player_return } = i18n;
	t.after(() => applyMessages({ close_floating_player, mini_player_return }));
	applyMessages({ close_floating_player: "Fermer", mini_player_return: "Retour" });
	const plugin = plugins["player.miniPlayer.enable"];
	const original = config.config;
	t.after(() => {
		Reflect.deleteProperty(globalThis, "HTMLElement");
		Reflect.deleteProperty(globalThis, "MutationObserver");
		config.config = original;
		videoPlayer.player = videoPlayer.videoStream = null;
	});
	Object.assign(videoPlayer, { player, videoStream: video });
	config.config = { ...original, "player.miniPlayer.enable": true };
	const flush = () => {
		while (frames.length) frames.shift()!(0);
	};
	const toggle = (show: boolean) => {
		const previous = config.config;
		config.config = { ...previous, "player.miniPlayer.showReturnButton": show };
		plugin.configUpdate!(previous, config.config);
	};
	const button = (action: string) =>
		player.children.find((child) => child.className.split(" ").includes("yttweak-mini-player-" + action));
	plugin.initPlayer!(new AbortController().signal);
	flush();
	assert.equal(button("close")?.title, "Fermer");
	assert.equal(button("return")?.title, "Retour");
	toggle(false);
	assert.ok(button("close"));
	assert.equal(button("return"), undefined);
	toggle(true);
	const click = new Event("click", { cancelable: true });
	button("return")!.dispatchEvent(click);
	flush();
	assert.equal(click.defaultPrevented, true);
	assert.equal(window.scrollY, 0);
	Object.assign(window, { scrollY: 1000 });
	window.dispatchEvent(new Event("scroll"));
	flush();
	button("return")!.dispatchEvent(new Event("click"));
	assert.equal(window.scrollY, 0);
});

test("the below-player bar reuses buttons and restores the native toolbar in fullscreen and on disable", async (t) => {
	const primary = new Control();
	const below = { before: (bar: Control) => primary.append(bar) };
	installPage(t, "https://www.youtube.com/watch?v=AAAAAAAAAAA", (selector) => (selector.endsWith("#below") ? below : null));
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: config } = await import("../src/inject/config");
	const { default: plugins } = await import("../src/inject/plugins/player-buttonBar");
	const { shouldCollapsePlayerControls } = await import("../src/inject/util/playerControlCollapse");
	const plugin = plugins["player.ui.buttonsBelowPlayer"];
	const previous = config.config;
	const left = Object.assign(new Control(), { className: "ytp-left-controls" });
	const controls = new Control();
	controls.append(left);
	Object.assign(videoPlayer, { controls, player: controls });
	const binding = new AbortController();
	t.after(() => {
		binding.abort();
		config.config = previous;
		videoPlayer.player = videoPlayer.controls = null;
		Reflect.deleteProperty(globalThis, "MutationObserver");
	});
	Object.assign(globalThis, {
		MutationObserver: class {
			observe() {}
			disconnect() {}
		},
	});
	config.config = { ...previous, "player.ui.buttonsBelowPlayer": true };
	plugin.initPlayer(binding.signal);
	const buttons = primary.firstChild.querySelector(".yttweak-player-function-buttons");
	assert.ok(buttons);
	assert.equal(shouldCollapsePlayerControls("always"), false);
	Object.assign(document, { fullscreenElement: controls });
	document.dispatchEvent(new Event("fullscreenchange"));
	assert.equal(primary.children.length, 0);
	assert.equal(left.firstChild, buttons);
	assert.equal(shouldCollapsePlayerControls("always"), true);
	Object.assign(document, { fullscreenElement: null });
	document.dispatchEvent(new Event("fullscreenchange"));
	assert.equal(primary.firstChild.firstChild, buttons);
	config.config["player.ui.buttonsBelowPlayer"] = false;
	plugin.disable();
	assert.equal(left.firstChild, buttons);
	assert.equal(primary.children.length, 0);
});
