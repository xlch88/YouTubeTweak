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

test("immediate and queued translation deduplicate within the UTF-8 limit and preserve response positions", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
	});
	const { googleTranslate } = await import("../src/inject/util/translate");
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const sent: string[][] = [];
	const long = "猫".repeat(10000);
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const [[texts]] = JSON.parse(String(options.body));
		sent.push(texts);
		return { json: async () => (texts[0] === long ? [["cat"], []] : [["hi"], ["fr"]]) };
	});
	const [translated, detected] = await googleTranslate([long, "salut", long, "salut"], "auto", "en", false);
	assert.deepEqual(sent, [[long], ["salut"]]);
	assert.deepEqual(translated, ["cat", "hi", "cat", "hi"]);
	assert.equal(detected[0], undefined);
	assert.equal(detected[1], "fr");
	assert.equal(detected[3], "fr");

	sent.length = 0;
	const a = googleTranslate(["salut", long], "auto", "en");
	const b = googleTranslate("salut", "auto", "en");
	t.mock.timers.tick(500);
	assert.deepEqual((await a)[0], ["hi", "cat"]);
	assert.deepEqual(await b, [["hi"], ["fr"]]);
	assert.deepEqual(sent, [["salut"], [long]]);
	sent.length = 0;
	const [partial] = await googleTranslate([long + "!", "salut"], "auto", "en", false);
	assert.equal(partial[0], undefined);
	assert.equal(partial[1], "hi");
	assert.deepEqual(sent, [["salut"]]);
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
		document: Object.assign(new EventTarget(), { hidden: false, querySelectorAll: () => [title], querySelector: () => null }),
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
		globals.document.hidden = true;
		document.dispatchEvent(new Event("visibilitychange"));
		assert.equal(pending, 0);
		globals.document.hidden = false;
		document.dispatchEvent(new Event("visibilitychange"));
		assert.equal(pending, 1);
		assert.equal(enabled, 1);
		plugin.disable?.();
		assert.equal(pending, 0);
		assert.equal(enabled, 0);
		assert.equal(title.dataset.yttweakTranslation, undefined);
	}
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(sent.mock.callCount(), 0);
});

test("mounted descriptions survive hover changes and reset on navigation and hot toggles", async (t) => {
	const translations: { remove(): void }[] = [];
	let source = {
		textContent: "bonjour",
		isConnected: true,
		dataset: {},
		querySelectorAll: () => [],
		cloneNode() {
			return {
				data: this.textContent,
				removeAttribute() {},
				querySelectorAll: () => [],
				classList: { add() {} },
				remove() {
					translations.splice(translations.indexOf(this), 1);
				},
			};
		},
	};
	const expanded = { ...source, dataset: {}, textContent: "bonjour tout le monde", closest: () => ({ append: mount }) };
	function mount(node: (typeof translations)[number]) {
		translations.push(node);
	}
	const expander = {
		querySelectorAll(selector: string) {
			if (selector.includes("data-yttweak-translation")) return [source, expanded];
			if (selector.startsWith(".yttweak-video-description-translate")) return [...translations];
			return [];
		},
		querySelector(selector: string) {
			if (selector.includes("[data-yttweak-translation]")) return translations[0] ?? source;
			if (selector === ".yttweak-video-description-translate-snippet") return translations[0];
			if (selector === ".yttweak-video-description-translate-expanded") return translations[1];
			if (selector.includes("#snippet-text")) return source;
			if (selector.includes("#expanded")) return expanded;
			if (selector === "#expand") return { after: mount };
			return null;
		},
	};
	const metadata = {
		isConnected: true,
		querySelector: (selector: string) => (selector.startsWith("#title") ? { textContent: "title" } : expander),
	};
	const globals = {
		__IS_DEV__: false,
		location: new URL("https://www.youtube.com/watch?v=aaaaaaaaaaa"),
		window: new EventTarget(),
		NodeFilter: { SHOW_TEXT: 4 },
		document: {
			body: { classList: { add() {}, remove() {} } },
			querySelector: () => metadata,
			querySelectorAll: expander.querySelectorAll,
			createTreeWalker(node: { data: string }) {
				let visited = false;
				return { currentNode: node, nextNode: () => !visited && (visited = true) };
			},
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { default: plugins } = await import("../src/inject/plugins/translate-dom");
	const plugin = plugins["translate.enable.videoDescription"];
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const sent: string[] = [];
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const [[texts]] = JSON.parse(String(options.body));
		sent.push(...texts);
		return { json: async () => [texts.map(() => "hello"), texts.map(() => "fr")] };
	});
	let refresh!: (records: MutationRecord[]) => void;
	plugin.initWatchMetadata?.(metadata as unknown as HTMLElement, (fn) => {
		refresh = fn;
	});
	plugin.enable?.();
	refresh([]);
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(translations.length, 2);
	for (const textContent of ["bonjour", "salut", "bonjour"]) {
		source.isConnected = false;
		source = { ...source, dataset: {}, isConnected: true, textContent };
		refresh([]);
		t.mock.timers.tick(500);
		await setImmediate();
		assert.equal(translations.length, 2);
	}
	assert.deepEqual(sent, ["bonjour", "bonjour tout le monde"]);
	globals.window.dispatchEvent(new Event("yt-navigate-start"));
	refresh([]);
	assert.equal(translations.length, 0);
	source.textContent = "salut";
	globals.window.dispatchEvent(new Event("yt-page-data-updated"));
	t.mock.timers.tick(500);
	await setImmediate();
	assert.deepEqual(sent.slice(2), ["salut", "bonjour tout le monde"]);
	plugin.disable?.();
	assert.equal(translations.length, 0);
	plugin.enable?.();
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(translations.length, 2);
	const { metadata: playerMetadata } = await import("../src/inject/shared/player");
	t.after(() => {
		playerMetadata.video = null;
	});
	// The new video can report an empty description while the old DOM is still mounted.
	playerMetadata.video = { videoDetails: { videoId: "bbbbbbbbbbb", shortDescription: "" } };
	refresh([]);
	assert.equal(translations.length, 2);
	globals.location.search = "?v=bbbbbbbbbbb";
	refresh([]);
	assert.equal(translations.length, 0);
	const previousRequests = sent.length;
	refresh([]);
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(sent.length, previousRequests);
	globals.location.search = "?v=ccccccccccc";
	refresh([]);
	t.mock.timers.tick(500);
	playerMetadata.video = { videoDetails: { videoId: "ccccccccccc", shortDescription: "  " } };
	await setImmediate();
	assert.equal(translations.length, 0);
	refresh([]);
	playerMetadata.video = null;
	refresh([]);
	t.mock.timers.tick(500);
	await setImmediate();
	assert.equal(translations.length, 2);
	source.textContent = expanded.textContent = "";
	refresh([]);
	assert.equal(translations.length, 0);
	plugin.disable?.();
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
	// English mock responses must differ from the target even on English runners.
	const { default: config } = await import("../src/inject/config");
	const previous = config.config["comment.targetLanguage"];
	config.config["comment.targetLanguage"] = "zh-CN";
	t.after(() => {
		config.config["comment.targetLanguage"] = previous;
	});
	const calls: ((value: string) => void)[] = [];
	t.mock.method(
		globalThis,
		"fetch",
		() => new Promise((resolve) => calls.push((value) => resolve({ json: async () => [[value], ["en"]] }))),
	);
	t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
	const interval = t.mock.method(globalThis, "setInterval");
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
		body.childNodes = value.split("\n").map(text);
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
	assert.equal(interval.mock.callCount(), 0);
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
	plugin.enable();
	t.mock.timers.tick(100);
	plugin.disable();
	t.mock.timers.tick(1000);
	assert.equal(calls.length, 4);

	// A short heading can be detected as Chinese even when the body is Japanese.
	plugin.enable();
	t.mock.method(globalThis, "fetch", async () => ({
		json: async () => [
			["考察", "译文一", "译文二"],
			["zh-CN", "ja", "ja"],
		],
	}));
	replace("考察について\nひとつめ\nふたつめ");
	await setImmediate();
	assert.match(body.textContent, /译文二/);
	replace("这是一段更长的中文正文\nひとつめ\nふたつめ");
	await setImmediate();
	assert.doesNotMatch(body.textContent, /译文二/);
	plugin.disable();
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
	const plugin = plugins["player.settings.secondaryLanguages"];
	const { default: config } = await import("../src/inject/config");
	config.config["player.settings.subtitleCustom"] = true;
	config.config["player.settings.subtitleLanguages"] = ["zh-CN:translate"];
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const fetch = t.mock.method(globalThis, "fetch", async () => {
		throw new Error("unexpected request");
	});
	plugin.enable?.();
	const original = { events: [{ tStartMs: 0, segs: [{ utf8: "Hello" }] }] };
	const result = hooker.hooks.translateTimedtext.handler(original, "/api/timedtext?lang=en&v=AAAAAAAAAAA", {} as XMLHttpRequest);
	await setImmediate();
	plugin.disable?.();
	t.mock.timers.tick(500);
	assert.deepEqual(await result, { events: [{ tStartMs: 0, segs: [{ utf8: "Hello" }] }] });
	assert.equal(fetch.mock.callCount(), 0);
	assert.equal(hooker.hooks.translateTimedtext, undefined);
	plugin.enable?.();
	assert.ok(hooker.hooks.translateTimedtext);
	plugin.disable?.();
});

test("Japanese timedtext keeps final lines containing spaces or Latin letters", async (t) => {
	const globals = {
		__IS_DEV__: false,
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		window: { XMLHttpRequest: class {} },
		localStorage: { setItem() {}, removeItem() {} },
	};
	Object.assign(globalThis, globals);
	const { default: plugins } = await import("../src/inject/plugins/translate-timedtext");
	const { default: hooker } = await import("../src/inject/xmlHttpRequestHooker");
	const plugin = plugins["player.settings.secondaryLanguages"];
	const { default: config } = await import("../src/inject/config");
	config.config["player.settings.subtitleCustom"] = true;
	config.config["player.settings.subtitleLanguages"] = ["zh-CN:translate"];
	t.after(() => {
		plugin.disable?.();
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const sent: string[] = [];
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const [[texts]] = JSON.parse(String(options.body));
		sent.push(...texts);
		return { json: async () => [texts, ["ja", "ja"]] };
	});
	t.mock.timers.enable({ apis: ["setTimeout"] });
	plugin.enable?.();
	const data = {
		events: [
			{ tStartMs: 0, segs: [{ utf8: "気をつけて\n絶対に 押すな" }] },
			{ tStartMs: 1000, segs: [{ utf8: "最初の一歩\n" }, { utf8: "USBを抜く" }] },
		],
	};
	const result = hooker.hooks.translateTimedtext.handler(data, "/api/timedtext?lang=ja&v=AAAAAAAAAAA", {} as XMLHttpRequest);
	await setImmediate();
	t.mock.timers.tick(500);
	await result;
	assert.deepEqual(sent, ["気をつけて<br/>絶対に 押すな", "最初の一歩<br/>USBを抜く"]);
});

test("translation batches isolate failures and only share work while in flight", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
	});
	const { googleTranslate } = await import("../src/inject/util/translate");
	const sent: string[] = [];
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const [[texts]] = JSON.parse(String(options.body));
		sent.push(texts[0]);
		if (texts[0] === "fail") throw new Error("offline");
		return Response.json([["ok"], ["ja"]]);
	});
	const long = "猫".repeat(10000);
	const [a, b] = await Promise.all([googleTranslate(["fail", long], "auto", "en", false), googleTranslate(long, "auto", "en", false)]);
	assert.deepEqual(sent, ["fail", long]);
	assert.equal(a[0][0], undefined);
	assert.equal(a[0][1], "ok");
	assert.equal(a[1][1], "ja");
	assert.deepEqual(b, [["ok"], ["ja"]]);
	await googleTranslate(long, "auto", "en", false);
	assert.equal(sent.length, 3);
	await assert.rejects(googleTranslate("fail", "auto", "en", false), /offline/);
});
