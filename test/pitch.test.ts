import assert from "node:assert/strict";
import { test } from "node:test";

test("automatic pitch keeps independent music and non-music exceptions and leaves normal memory alone", async (t) => {
	const button = { setAttribute() {}, onclick: (_event: Event) => {} };
	Object.assign(globalThis, {
		__IS_DEV__: false,
		location: { hostname: "www.youtube.com" },
		document: { createElement: () => button, querySelectorAll: () => [button] },
	});
	const { default: config } = await import("../src/inject/config");
	const { default: memory } = await import("../src/inject/memory");
	const { createPitchButton, syncPitch } = await import("../src/inject/util/pitch");
	const previous = config.config;
	config.config = {
		...previous,
		"player.ui.enableSpeedButtons": true,
		"music.speed": true,
		"music.showPitchButton": true,
		"music.saveSpeed": true,
		"player.settings.autoPitchForMusic": true,
	};
	t.after(() => {
		syncPitch(null, null);
		config.config = previous;
		for (const key of ["__IS_DEV__", "location", "document"]) Reflect.deleteProperty(globalThis, key);
	});
	const saved = new Map([
		["A:p", "0"],
		[":p", "1"],
	]);
	const reads = t.mock.method(memory, "get", async (id: string, key: string) => saved.get(id + ":" + key) ?? null);
	const writes = t.mock.method(memory, "setMany", async (changes: { channelId: string; key: string; value?: string }[]) => {
		for (const { channelId, key, value } of changes) {
			const id = channelId + ":" + key;
			if (value === undefined) saved.delete(id);
			else saved.set(id, value);
		}
		return true;
	});
	const video = { preservesPitch: true, playbackRate: 1.25 } as HTMLVideoElement;
	const videoDetails = { videoId: "", channelId: "A" };
	const playerMicroformatRenderer = { category: "" };
	const player = {
		getVideoData: () => ({ video_id: videoDetails.videoId }),
		getPlayerResponse: () => ({ videoDetails, microformat: { playerMicroformatRenderer } }),
	} as unknown as Parameters<typeof syncPitch>[0];
	createPitchButton();
	async function play(videoId: string, category: string) {
		videoDetails.videoId = videoId;
		playerMicroformatRenderer.category = category;
		syncPitch(player, video);
		await new Promise<void>((resolve) => setImmediate(resolve));
		return !video.preservesPitch;
	}
	assert.equal(await play("one", ""), false);
	assert.equal(reads.mock.callCount(), 0);
	assert.equal(await play("one", "音乐"), true);
	button.onclick(new Event("click"));
	assert.equal(saved.get("A:m"), "0");
	assert.equal(await play("two", "Gaming"), false);
	button.onclick(new Event("click"));
	assert.equal(saved.get("A:n"), "1");
	assert.equal(await play("three", "Music"), false);
	button.onclick(new Event("click"));
	assert.equal(saved.has("A:m"), false);
	assert.equal(await play("four", "Entertainment"), true);
	button.onclick(new Event("click"));
	assert.equal(saved.has("A:n"), false);
	assert.equal(await play("five", "Music"), true);
	assert.equal(writes.mock.callCount(), 4);
	assert.equal(video.playbackRate, 1.25);
	config.config["player.settings.autoPitchForMusic"] = false;
	assert.equal(await play("five", "Music"), false);
	assert.deepEqual(
		[...saved],
		[
			["A:p", "0"],
			[":p", "1"],
		],
	);
	config.config["player.settings.autoPitchForMusic"] = true;
	config.config["player.settings.saveSpeedByChannel"] = false;
	const count = reads.mock.callCount();
	assert.equal(await play("five", "Music"), true);
	button.onclick(new Event("click"));
	assert.equal(reads.mock.callCount(), count);
	assert.equal(writes.mock.callCount(), 4);
	location.hostname = "music.youtube.com";
	assert.equal(await play("six", "Music"), false);
	assert.deepEqual(reads.mock.calls.at(-1)?.arguments, ["music__DEFAULT_", "p"]);
});

test("pitch follows the current channel only while the control is enabled", async (t) => {
	const button = { setAttribute() {}, onclick: (_event: Event) => {} };
	Object.assign(globalThis, {
		__IS_DEV__: false,
		location: { hostname: "www.youtube.com" },
		document: { createElement: () => button, querySelectorAll: () => [button] },
	});
	t.after(() => {
		for (const key of ["__IS_DEV__", "location", "document"]) Reflect.deleteProperty(globalThis, key);
	});
	const { default: config } = await import("../src/inject/config");
	const previous = config.config;
	config.config = {
		...previous,
		"player.ui.enableSpeedButtons": true,
		"music.speed": true,
		"music.showPitchButton": true,
		"music.saveSpeed": true,
	};
	t.after(() => {
		config.config = previous;
	});
	const { default: memory } = await import("../src/inject/memory");
	const { createPitchButton, syncPitch } = await import("../src/inject/util/pitch");
	const saved = new Map([
		["A", "1"],
		["", "1"],
	]);
	const reads = t.mock.method(memory, "get", async (id: string) => saved.get(id) ?? null);
	const writes = t.mock.method(memory, "setMany", async (changes: { channelId: string; value: string }[]) => {
		for (const change of changes) saved.set(change.channelId, change.value);
		return true;
	});
	let videoId = "one";
	let channelId = "A";
	const player = {
		getVideoData: () => ({ video_id: videoId }),
		getPlayerResponse: () => ({ videoDetails: { videoId, channelId } }),
	} as unknown as Parameters<typeof syncPitch>[0];
	const video = { preservesPitch: true } as HTMLVideoElement;
	createPitchButton();
	config.config["player.ui.showPitchButton"] = false;
	syncPitch(player, video);
	button.onclick(new Event("click"));
	assert.equal(reads.mock.callCount(), 0);
	assert.equal(writes.mock.callCount(), 0);
	config.config["player.ui.showPitchButton"] = true;
	syncPitch(player, video);
	await Promise.resolve();
	assert.equal(video.preservesPitch, false);
	syncPitch(player, video);
	assert.equal(reads.mock.callCount(), 1);

	videoId = "two";
	channelId = "B";
	syncPitch(player, video);
	await new Promise<void>((resolve) => setImmediate(resolve));
	assert.equal(video.preservesPitch, false, "an unknown channel falls back to the global choice");
	assert.deepEqual(reads.mock.calls.at(-1)?.arguments, ["", "p"]);
	button.onclick(new Event("click"));
	assert.deepEqual(writes.mock.calls[0].arguments[0], [
		{ channelId: "B", key: "p", value: "0" },
		{ channelId: "", key: "p", value: "0" },
	]);

	saved.set("", "1");
	videoId = "three";
	syncPitch(player, video);
	await Promise.resolve();
	assert.equal(video.preservesPitch, true, "explicit off overrides global on");
	config.config["player.settings.saveSpeed"] = false;
	channelId = "C";
	videoId = "four";
	syncPitch(player, video);
	await Promise.resolve();
	assert.equal(video.preservesPitch, true, "disabled global memory cannot turn on a new channel");
	button.onclick(new Event("click"));
	assert.deepEqual(writes.mock.calls[1].arguments[0], [{ channelId: "C", key: "p", value: "1" }]);
	assert.equal(video.preservesPitch, false);
	config.config["player.settings.saveSpeedByChannel"] = false;
	config.config["player.settings.saveSpeed"] = true;
	channelId = "B";
	videoId = "five";
	syncPitch(player, video);
	await Promise.resolve();
	assert.equal(video.preservesPitch, false, "global-only mode ignores channel overrides");
	assert.deepEqual(reads.mock.calls.at(-1)?.arguments, ["", "p"]);
	config.config["player.ui.enableSpeedButtons"] = false;
	syncPitch(player, video);
	assert.equal(video.preservesPitch, true);

	location.hostname = "music.youtube.com";
	saved.set("music__DEFAULT_", "1");
	syncPitch(player, video);
	assert.deepEqual(reads.mock.calls.at(-1)?.arguments, ["music_B", "p"]);
	await new Promise<void>((resolve) => setImmediate(resolve));
	assert.deepEqual(reads.mock.calls.at(-1)?.arguments, ["music__DEFAULT_", "p"]);
	assert.equal(video.preservesPitch, false);
	config.config["music.saveSpeed"] = false;
	videoId = "six";
	syncPitch(player, video);
	await Promise.resolve();
	assert.equal(video.preservesPitch, true);
	videoId = "seven";
	saved.set("music_B", "1");
	syncPitch(player, video);
	config.config["music.showPitchButton"] = false;
	syncPitch(player, video);
	await Promise.resolve();
	button.onclick(new Event("click"));
	assert.equal(video.preservesPitch, true);
	assert.equal(writes.mock.callCount(), 2);
});
