import assert from "node:assert/strict";
import { test } from "node:test";
import { anonymousFlags, experimentFlags, readOverrides } from "../src/inject/experimentFlags";
import { sidebarStorageKey } from "../src/inject/util/classicGuide";
import initExperiments from "../src/inject/plugins_before/experiments";
import wirelessRedstone from "../src/inject/wirelessRedstone";

test("anonymous comparison requires a signed-out bootstrap and reads both player sources", () => {
	const config = {
		LOGGED_IN: false,
		EXPERIMENT_FLAGS: { a: true, b: false, limit: 5 },
		WEB_PLAYER_CONTEXT_CONFIGS: { watch: { serializedExperimentFlags: "b=true", serializedClientExperimentFlags: "123=false" } },
	};
	const html = `ytcfg.set({"other":true});ytcfg.set(${JSON.stringify(config)});`;
	assert.deepEqual(anonymousFlags(html), { "web:a": true, "web:b": false, "player:b": true, "client:123": false });
	assert.throws(() => anonymousFlags(html.replace('"LOGGED_IN":false', '"LOGGED_IN":true')));
	assert.throws(() => anonymousFlags("ytcfg.set({});"));
	assert.throws(() => anonymousFlags("<html>Consent required</html>"));
});

test("discovers boolean flags across contexts without rewriting other parameters", () => {
	const raw = "same=false&limit=0&text=a%20b%26c&other=true&";
	const data = {
		EXPERIMENT_FLAGS: { same: true, zero: 0, text: "false", group: { nested: true } },
		WEB_PLAYER_CONTEXT_CONFIGS: {
			watch: { serializedExperimentFlags: raw, serializedClientExperimentFlags: "123=true&456=1.0" },
			inline: { serializedExperimentFlags: raw },
			shorts: { serializedExperimentFlags: "extra=true&same=50" },
		},
	};
	const original = structuredClone(data);
	assert.deepEqual(experimentFlags(data), {
		"web:same": true,
		"player:same": false,
		"player:other": true,
		"player:extra": true,
		"client:123": true,
	});
	assert.deepEqual(data, original);
	experimentFlags(data, {
		"web:same": false,
		"web:zero": true,
		"web:removed": true,
		"player:same": true,
		"client:123": false,
		"client:456": false,
	});
	assert.deepEqual(data.EXPERIMENT_FLAGS, { ...original.EXPERIMENT_FLAGS, same: false });
	const contexts = data.WEB_PLAYER_CONTEXT_CONFIGS;
	assert.equal(contexts.watch.serializedExperimentFlags, raw.replace("same=false", "same=true"));
	assert.equal(contexts.inline.serializedExperimentFlags, contexts.watch.serializedExperimentFlags);
	assert.equal(contexts.watch.serializedClientExperimentFlags, "123=false&456=1.0");
	assert.deepEqual(contexts.shorts, original.WEB_PLAYER_CONTEXT_CONFIGS.shorts);
});

test("invalid storage and unavailable configuration are harmless", () => {
	assert.deepEqual(readOverrides(null), {});
	assert.deepEqual(readOverrides({ "web:a": false, "web:b": "true", "client:c&d": true, x: true }), { "web:a": false });
	assert.deepEqual(experimentFlags({ WEB_PLAYER_CONTEXT_CONFIGS: { empty: null }, EXPERIMENT_FLAGS: null }, { "web:a": true }), {});
});

test("bootstrap handles both ytcfg.set signatures, retired flags and reset", (t) => {
	const page: any = {};
	page.top = page;
	let stored = JSON.stringify({ "web:a": false, "web:b": true, "web:gone": true });
	Object.assign(globalThis, {
		window: page,
		location: { href: "https://www.youtube.com/" },
		localStorage: {
			getItem: () => stored,
			setItem: (_key: string, value: string) => (stored = value),
			removeItem: () => (stored = ""),
		},
	});
	t.after(() => {
		Reflect.deleteProperty(globalThis, "window");
		Reflect.deleteProperty(globalThis, "location");
		Reflect.deleteProperty(globalThis, "localStorage");
		delete wirelessRedstone.handlers.getExperimentFlags;
		delete wirelessRedstone.handlers.saveExperimentFlags;
	});
	initExperiments();
	const data: Record<string, any> = {};
	page.ytcfg = {
		get: (key: string) => data[key],
		set(key: string | object, value: unknown) {
			assert.equal(this, page.ytcfg);
			if (typeof key === "string") data[key] = value;
			else Object.assign(data, key);
			return 42;
		},
	};
	assert.equal(page.ytcfg.set({ EXPERIMENT_FLAGS: { a: true, b: 0 } }), 42);
	assert.deepEqual(data.EXPERIMENT_FLAGS, { a: false, b: 0 });
	page.ytcfg.set("EXPERIMENT_FLAGS", { b: false, c: true });
	assert.deepEqual(data.EXPERIMENT_FLAGS, { b: true, c: true });
	wirelessRedstone.handlers.getExperimentFlags(null, (result) => assert.deepEqual(result.flags, { "web:b": false, "web:c": true }));
	wirelessRedstone.handlers.saveExperimentFlags({ "web:b": true, "web:gone": true }, (ok) => assert.equal(ok, true));
	assert.deepEqual(JSON.parse(stored), { "web:b": true });
	let pageId = "";
	wirelessRedstone.handlers.getExperimentFlags(null, (result) => (pageId = result.pageId));
	assert.ok(pageId);
	const patch = { pageId, url: location.href, changes: { "web:c": false, "web:gone": true } };
	wirelessRedstone.handlers.saveExperimentFlags(patch, (ok) => assert.equal(ok, true));
	assert.deepEqual(JSON.parse(stored), { "web:b": true, "web:c": false });
	wirelessRedstone.handlers.saveExperimentFlags({ ...patch, changes: { "web:b": null } }, (ok) => assert.equal(ok, true));
	for (const changed of [{ pageId: "stale" }, { url: "https://m.youtube.com/" }]) {
		wirelessRedstone.handlers.saveExperimentFlags({ ...patch, changes: { "web:c": null }, ...changed }, (ok) =>
			assert.equal(ok, false),
		);
	}
	assert.deepEqual(JSON.parse(stored), { "web:c": false });
	wirelessRedstone.handlers.saveExperimentFlags({}, (ok) => assert.equal(ok, true));
	assert.equal(stored, "");
});

test("classic sidebar overrides only Fox pages without persisting changes to manual flags", (t) => {
	const data = { EXPERIMENT_FLAGS: { web_fox_guide_collapsible_sections: true, kevlar_mini_guide_no_labels: true, unrelated: true } };
	const page: any = {
		ytcfg: {
			get: (key: string) => Reflect.get(data, key),
			set: (next: object) => Object.assign(data, next),
		},
	};
	page.top = page;
	const manual = { "web:web_fox_guide_collapsible_sections": true, "web:unrelated": false };
	Object.assign(globalThis, {
		window: page,
		location: new URL("https://www.youtube.com/"),
		localStorage: { getItem: (key: string) => (key === sidebarStorageKey ? "1" : JSON.stringify(manual)) },
	});
	t.after(() => {
		for (const key of ["window", "location", "localStorage"]) Reflect.deleteProperty(globalThis, key);
		delete wirelessRedstone.handlers.getExperimentFlags;
		delete wirelessRedstone.handlers.saveExperimentFlags;
		delete wirelessRedstone.handlers.getAnonymousExperimentFlags;
	});
	initExperiments();
	assert.deepEqual(data.EXPERIMENT_FLAGS, {
		web_fox_guide_collapsible_sections: false,
		kevlar_mini_guide_no_labels: false,
		unrelated: false,
	});
	wirelessRedstone.handlers.getExperimentFlags(null, (reply) => {
		assert.deepEqual(reply.overrides, manual);
		assert.equal(reply.flags["web:web_fox_guide_collapsible_sections"], true);
	});
	page.ytcfg.set({ EXPERIMENT_FLAGS: { kevlar_mini_guide_no_labels: true } });
	assert.deepEqual(data.EXPERIMENT_FLAGS, { kevlar_mini_guide_no_labels: true });
});
