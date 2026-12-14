import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import hooker from "../src/inject/xmlHttpRequestHooker";

test("XHR reuse, cancellation, stale transforms, native errors and fallback to original data", async (t) => {
	let native!: NativeXHR;
	class NativeXHR extends EventTarget {
		response = "";
		status = 200;
		readyState = 0;
		constructor() {
			super();
			native = this;
		}
		open(_method: string, url: string) {
			this.response = JSON.stringify({ url });
		}
		send() {
			this.dispatchEvent(new Event("loadstart"));
		}
		get responseText() {
			return this.response;
		}
		getResponseHeader() {
			return "application/json";
		}
		abort() {} // Native request already completed.
	}
	Object.assign(globalThis, { window: { XMLHttpRequest: NativeXHR }, localStorage: { setItem() {} } });
	t.after(() => {
		hooker.hooks = {};
		Reflect.deleteProperty(globalThis, "window");
		Reflect.deleteProperty(globalThis, "localStorage");
	});
	hooker.init();
	const xhr = new window.XMLHttpRequest();
	const events: string[] = [];
	for (const event of ["load", "error", "abort", "timeout", "loadend"]) xhr.addEventListener(event, () => events.push(event));
	const start = (url: string, result = "load") => {
		xhr.open("GET", url);
		xhr.send();
		native.dispatchEvent(new Event(result));
	};
	for (const url of ["a", "b"]) {
		start(url);
		assert.equal(xhr.readyState, 4);
		assert.deepEqual(events.splice(0), ["load", "loadend"]);
		assert.deepEqual(JSON.parse(xhr.responseText), { url });
	}
	hooker.addHook("replace", { match: "match", mutator: true, handler: () => ({ changed: true }) });
	start("match");
	await setImmediate();
	assert.deepEqual(JSON.parse(xhr.responseText), { changed: true });
	assert.deepEqual(events.splice(0), ["load", "loadend"]);
	start("plain");
	assert.deepEqual(JSON.parse(xhr.responseText), { url: "plain" });
	assert.deepEqual(events.splice(0), ["load", "loadend"]);
	let finish!: () => void;
	hooker.addHook("async", {
		match: "later",
		mutator: true,
		handler: () =>
			new Promise((resolve) => {
				finish = () => resolve("stale");
			}),
	});
	start("later");
	xhr.abort();
	finish();
	await setImmediate();
	assert.deepEqual(events.splice(0), ["abort", "loadend"]);
	start("later");
	start("next");
	finish();
	await setImmediate();
	assert.deepEqual(JSON.parse(xhr.responseText), { url: "next" });
	assert.deepEqual(events.splice(0), ["load", "loadend"]);
	t.mock.method(console, "error", () => {});
	hooker.addHook("bad", {
		match: "bad",
		mutator: true,
		handler() {
			throw Error("conversion");
		},
	});
	start("bad");
	await setImmediate();
	assert.deepEqual(events.splice(0), ["load", "loadend"]);
	assert.deepEqual(JSON.parse(xhr.responseText), { url: "bad" });
	for (const event of ["error", "timeout", "abort"]) {
		start("native", event);
		assert.deepEqual(events.splice(0), [event, "loadend"]);
	}
});
