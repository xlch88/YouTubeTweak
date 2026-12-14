import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

test("paused automatic translation leaves manual items intact and never sends canceled texts", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
	});
	const { googleTranslate } = await import("../src/inject/util/translate");
	const requests: string[][] = [];
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const [texts] = JSON.parse(String(options.body))[0];
		requests.push(texts);
		return { json: async () => [texts, ["en"]] };
	});
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const controller = new AbortController();
	const dropped = googleTranslate("cancel", "auto", "zh-TW", true, controller.signal);
	const kept = googleTranslate("keep", "auto", "zh-TW");
	const other = googleTranslate("also canceled", "auto", "ja", true, controller.signal);
	controller.abort();
	t.mock.timers.tick(500);
	await setImmediate();
	assert.deepEqual(await dropped, [[], []]);
	assert.deepEqual(await other, [[], []]);
	assert.deepEqual(await kept, [["keep"], ["en"]]);
	assert.deepEqual(requests, [["keep"]]);
});

test("title translation can toggle repeatedly, clean old results and resume on mounted titles", async (t) => {
	let enabled = 0,
		pending = 0;
	const title = {
		textContent: "title",
		dataset: {} as Record<string, string>,
		isConnected: true,
		closest: () => null,
		parentElement: null,
		nextElementSibling: null,
		after() {
			throw new Error("stale title");
		},
	};
	const globals = {
		__IS_DEV__: false,
		location: new URL("https://www.youtube.com/"),
		window: new EventTarget(),
		document: { querySelectorAll: () => [title], querySelector: () => null },
		MutationObserver: class {
			observe() {
				enabled++;
			}
			disconnect() {
				enabled--;
			}
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { default: plugins } = await import("../src/inject/plugins/translate-dom");
	t.mock.timers.enable({ apis: ["setTimeout"] });
	t.mock.method(globalThis, "setInterval", () => ++pending);
	t.mock.method(globalThis, "clearInterval", () => pending--);
	const sent = t.mock.method(globalThis, "fetch", async () => {
		throw new Error("unexpected request");
	});
	const plugin = plugins["translate.enable.videoListTitle"];
	for (let i = 0; i < 10; i++) {
		plugin.enable?.();
		assert.equal(pending, 1);
		assert.equal(enabled, 1);
		assert.ok(title.dataset.yttweakTranslation);
		plugin.disable?.();
		assert.equal(pending, 0);
		assert.equal(enabled, 0);
		assert.equal(title.dataset.yttweakTranslation, undefined);
	}
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(sent.mock.callCount(), 0);
});

test("a reused comment rejects a late translation and a mounted thread obeys hot toggles", async (t) => {
	class El {
		isConnected = true;
		childNodes: { textContent: string; nodeType?: number }[] = [];
		get textContent() {
			return this.childNodes.map((node) => node.textContent).join("");
		}
		closest(selector: string): El | null {
			return selector === "ytd-comment-view-model" ? comment : null;
		}
		contains(node: unknown) {
			return node === this;
		}
		querySelector() {
			return body;
		}
		querySelectorAll() {
			return [];
		}
		appendChild(node: { textContent: string }) {
			this.childNodes.push(node);
		}
		classList = { add() {}, remove() {} };
	}
	const comment = new El();
	const body = new El();
	const text = (textContent: string) => ({ textContent, nodeType: 3 });
	body.childNodes = [text("A")];
	const host = { querySelectorAll: () => [comment] };
	const globals = {
		__IS_DEV__: false,
		window: {},
		Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
		Element: El,
		HTMLElement: El,
		document: {
			body: new El(),
			createTextNode: text,
			createElement: () => new El(),
			createDocumentFragment: () => new El(),
			querySelectorAll: (selector: string) => (selector.includes("ytd-comment-view-model") ? [comment] : []),
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { default: plugins } = await import("../src/inject/plugins/comment-translate");
	const calls: ((value: string) => void)[] = [];
	t.mock.method(
		globalThis,
		"fetch",
		() => new Promise((resolve) => calls.push((value) => resolve({ json: async () => [[value], ["en"]] }))),
	);
	t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
	const plugin = plugins["comment.autoTranslate"];
	let notify!: (changes: MutationRecord[]) => void;
	plugin.initComments(host as unknown as HTMLDivElement, (fn) => {
		notify = fn;
	});
	plugin.enable();
	t.mock.timers.tick(100);
	t.mock.timers.tick(400);
	function replace(value: string) {
		const old = body.childNodes;
		body.childNodes = [text(value)];
		notify([{ type: "childList", target: body, addedNodes: body.childNodes, removedNodes: old }] as unknown as MutationRecord[]);
		t.mock.timers.tick(100);
		t.mock.timers.tick(400);
	}
	replace("B");
	assert.equal(calls.length, 2);
	calls[1]("new");
	await setImmediate();
	calls[0]("old");
	await setImmediate();
	assert.equal(body.textContent, "B\nnew");

	// A cached thread may change while the observer on its old host is disconnected.
	body.childNodes = [text("cached")];
	plugin.initComments(host as unknown as HTMLDivElement, (fn) => {
		notify = fn;
	});
	t.mock.timers.tick(100);
	t.mock.timers.tick(400);
	assert.equal(calls.length, 3);
	calls[2]("fresh");
	await setImmediate();
	assert.equal(body.textContent, "cached\nfresh");
	plugin.initComments(host as unknown as HTMLDivElement, (fn) => {
		notify = fn;
	});
	t.mock.timers.tick(100);
	t.mock.timers.tick(400);
	assert.equal(calls.length, 3);
	plugin.disable();
	replace("C");
	assert.equal(calls.length, 3);
	plugin.enable();
	t.mock.timers.tick(100);
	t.mock.timers.tick(400);
	assert.equal(calls.length, 4);
	plugin.disable();
	calls[3]("canceled");
	await setImmediate();
	assert.equal(body.textContent, "C");
});

test("timedtext toggles dynamically and cancels queued conversion without changing the original", async (t) => {
	const globals = {
		__IS_DEV__: false,
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		window: { XMLHttpRequest: class {} },
		localStorage: { setItem() {}, removeItem() {} },
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { default: plugins } = await import("../src/inject/plugins/translate-timedtext");
	const { default: hooker } = await import("../src/inject/xmlHttpRequestHooker");
	const plugin = plugins["translate.enable.timedtext"];
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const fetch = t.mock.method(globalThis, "fetch", async () => {
		throw new Error("unexpected request");
	});
	plugin.enable?.();
	const original = { events: [{ tStartMs: 0, segs: [{ utf8: "Hello" }] }] };
	const result = hooker.hooks.translateTimedtext.handler(original, "/api/timedtext?lang=en&v=AAAAAAAAAAA", {} as XMLHttpRequest);
	plugin.disable?.();
	t.mock.timers.tick(500);
	assert.deepEqual(await result, { events: [{ tStartMs: 0, segs: [{ utf8: "Hello" }] }] });
	assert.equal(fetch.mock.callCount(), 0);
	assert.equal(hooker.hooks.translateTimedtext, undefined);
	plugin.enable?.();
	assert.ok(hooker.hooks.translateTimedtext);
	plugin.disable?.();
});
