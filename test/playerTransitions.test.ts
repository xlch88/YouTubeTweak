import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { getEventListeners } from "node:events";

class Control extends EventTarget {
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
	removeAttribute() {}
	querySelector(selector: string): Control | undefined {
		for (const child of this.children) {
			if (selector === "." + child.className) return child;
			const nested = child.querySelector(selector);
			if (nested) return nested;
		}
	}
	querySelectorAll() {
		return [];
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
	const globals = {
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
	return Object.assign(new Control(), { readyState: 4, playbackRate: 1, volume: 0.5, preservesPitch: true });
}

test("Shorts waits for matching channel, category and quality, and respects manual speed", async (t) => {
	let id = "BBBBBBBBBBB";
	let owner = "A";
	let category = "Games";
	let levels: string[] = [];
	const qualities: string[] = [];
	const video = installPage(t, "https://www.youtube.com/shorts/" + id, (s) => (s === "ytd-shorts #shorts-player" ? player : null));
	const player = Object.assign(new Control(), {
		id: "shorts-player",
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
	Object.assign(config.config, {
		"player.settings.keepMusicVideosAtNormalSpeed": true,
		"player.settings.lockQuality": true,
		"player.settings.saveSpeed": true,
		"player.settings.saveSpeedByChannel": true,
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
	const { ensureAudioChain, releaseAudioChain } = await import("../src/inject/shared/audio");
	const first = await ensureAudioChain(Object.assign(a, { isConnected: true }) as unknown as HTMLVideoElement);
	assert.ok(first);
	first.gain.gain.value = 3;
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
	assert.ok(button("return"));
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
