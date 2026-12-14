import assert from "node:assert/strict";
import { test } from "node:test";

test("legacy video ad settings are cleared without changing player data or disabling metadata capture", async (t) => {
	const storage = new Map([
		["YTTweak-plugin-AntiVideoAD", "1"],
		["YTTweak-plugin-PremiumLogo", "1"],
	]);
	const page = {} as { ytplayer: { config?: unknown; bootstrapPlayerResponse?: unknown } };
	Object.assign(globalThis, {
		__IS_DEV__: false,
		window: page,
		localStorage: { getItem: (key: string) => storage.get(key), removeItem: (key: string) => storage.delete(key) },
	});
	t.after(() => {
		for (const key of ["__IS_DEV__", "window", "localStorage"]) Reflect.deleteProperty(globalThis, key);
	});
	const { default: bootstrap } = await import("../src/inject/plugins_before/anti-ad");
	const { metadata } = await import("../src/inject/shared/player");
	bootstrap();
	assert.deepEqual([...storage], [["YTTweak-plugin-PremiumLogo", "1"]]);
	page.ytplayer = {};
	page.ytplayer.config = { args: { raw_player_response: { playerAds: [1] } } };
	assert.deepEqual(page.ytplayer.config, { args: { raw_player_response: { playerAds: [1] } } });
	const response = { videoDetails: { videoId: "AAAAAAAAAAA" }, playerAds: [1], adSlots: [2], adPlacements: [3] };
	const original = structuredClone(response);
	page.ytplayer.bootstrapPlayerResponse = response;
	assert.deepEqual(page.ytplayer.bootstrapPlayerResponse, original);
	assert.equal(metadata.video, response);
});

test("display ads toggle through the body class without timers or inline DOM changes", async (t) => {
	const classes = new Set(["existing"]);
	Object.assign(globalThis, {
		__IS_DEV__: false,
		document: { body: { classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) } } },
	});
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
		Reflect.deleteProperty(globalThis, "document");
	});
	const { default: plugins } = await import("../src/inject/plugins/anti-ad");
	const plugin = plugins["other.antiAD.enable"];
	for (let i = 0; i < 2; i++) {
		plugin.enable!();
		assert.ok(classes.has("yttweak-anti-ad"));
		plugin.disable!();
		assert.deepEqual([...classes], ["existing"]);
	}
});

test("logo hooks preserve original responses when there is nothing to change", async (t) => {
	const storage = new Map([["YTTweak-plugin-PremiumLogo", "1"]]);
	let original: Response;
	let data: unknown = { contents: [] };
	const page = {
		async fetch(_url: string) {
			return (original = Response.json(data));
		},
	};
	Object.assign(globalThis, {
		__IS_DEV__: false,
		window: page,
		localStorage: { getItem: (k: string) => storage.get(k), setItem: (k: string, v: string) => storage.set(k, v) },
	});
	const { default: config } = await import("../src/inject/config");
	const { default: hooker } = await import("../src/inject/fetchHooker");
	const { default: plugins } = await import("../src/inject/plugins/anti-ad");
	const previous = config.config["other.premiumLogo.enable"];
	t.after(() => {
		config.config["other.premiumLogo.enable"] = previous;
		hooker.hooks = {};
		for (const k of ["window", "localStorage", "__IS_DEV__"]) Reflect.deleteProperty(globalThis, k);
	});
	config.config["other.premiumLogo.enable"] = true;
	hooker.init();
	plugins["other.premiumLogo.enable"].setup!();
	for (const path of ["browse", "next", "get_watch"]) {
		const url = "/youtubei/v1/" + path;
		data = { contents: [] };
		assert.equal(await page.fetch(url), original!);
		const icon = { iconType: "YOUTUBE_PREMIUM_LOGO" };
		const payload = { topbar: { desktopTopbarRenderer: { logo: { topbarLogoRenderer: { iconImage: icon } } } } };
		data = path === "get_watch" ? [null, { watchNextResponse: payload }] : payload;
		assert.equal(await page.fetch(url), original!);
		icon.iconType = "YOUTUBE_LOGO";
		const response = await page.fetch(url);
		assert.notEqual(response, original!);
		assert.match(await response.text(), /YOUTUBE_PREMIUM_LOGO/);
	}
});
