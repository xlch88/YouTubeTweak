import assert from "node:assert/strict";
import { test } from "node:test";
import hooker, { UNCHANGED } from "../src/inject/fetchHooker";

test("fetch hooks compose with wrappers installed both before and after YouTweak", async (t) => {
	const calls: string[] = [];
	let response: Response;
	const page = {
		async fetch(input: RequestInfo | URL) {
			calls.push("earlier");
			response = Response.json({ id: input instanceof Request ? input.url : String(input) });
			response.headers.set("content-length", "123");
			response.headers.set("content-encoding", "gzip");
			Object.defineProperties(response, {
				url: { value: "https://example.invalid/final" },
				redirected: { value: true },
				type: { value: "cors" },
			});
			return response;
		},
	};
	Object.assign(globalThis, { window: page, localStorage: { setItem() {} } });
	t.after(() => {
		hooker.hooks = {};
		Reflect.deleteProperty(globalThis, "window");
		Reflect.deleteProperty(globalThis, "localStorage");
	});
	hooker.init();
	const previous = page.fetch;
	page.fetch = async (input) => {
		calls.push("later");
		return previous(input);
	};
	assert.equal(Object.getOwnPropertyDescriptor(page, "fetch")?.configurable, true);
	hooker.addHook("modify", {
		match: "/player",
		mutator: true,
		handler(data) {
			calls.push("modify");
			return { ...data, changed: true };
		},
	});
	hooker.addHook("noop", { match: "/", mutator: true, handler: () => UNCHANGED });
	const url = "https://example.invalid/player";
	const rewritten = await page.fetch(new Request(url));
	for (const result of [rewritten, rewritten.clone().clone()]) {
		assert.equal(result.url, "https://example.invalid/final");
		assert.equal(result.redirected, true);
		assert.equal(result.type, "cors");
		assert.equal(result.headers.get("content-type"), "application/json");
		assert.equal(result.headers.get("content-length"), null);
		assert.equal(result.headers.get("content-encoding"), null);
		assert.deepEqual(await result.json(), { id: url, changed: true });
	}
	assert.throws(() => rewritten.clone(), TypeError);
	assert.equal(response!.headers.get("content-encoding"), "gzip");
	assert.deepEqual(calls.splice(0), ["later", "earlier", "modify"]);
	assert.equal(await page.fetch("/plain"), response!);
	assert.deepEqual(calls.splice(0), ["later", "earlier"]);

	delete hooker.hooks.noop;
	const observed = new Promise<string>((resolve) => {
		hooker.addHook("metadata", { match: "/next", handler: (data) => resolve(data.id) });
	});
	const next = new URL("https://example.invalid/next");
	const original = await page.fetch(next);
	assert.equal(original, response!);
	assert.equal(await observed, next.href);
	assert.deepEqual(await original.json(), { id: next.href });
	assert.deepEqual(calls, ["later", "earlier"]);
});

test("fetch keeps failures and cancellation intact without retrying or consuming the original response", async (t) => {
	const replies = [
		new Response("limited", { status: 429 }),
		new Response("not json"),
		Response.json({ id: 1 }),
		Response.json({ id: 2 }),
	];
	const inputs: RequestInfo[] = [];
	const page = {
		async fetch(input: RequestInfo, options?: RequestInit) {
			inputs.push(input);
			options?.signal?.throwIfAborted();
			return replies[inputs.length - 1];
		},
	};
	Object.assign(globalThis, { window: page, localStorage: { setItem() {} } });
	t.after(() => {
		hooker.hooks = {};
		Reflect.deleteProperty(globalThis, "window");
		Reflect.deleteProperty(globalThis, "localStorage");
	});
	t.mock.method(console, "warn", () => {});
	hooker.init();
	const seen: number[] = [];
	hooker.addHook("modify", {
		match: "/player",
		mutator: true,
		async handler(data) {
			seen.push(data.id);
			if (data.id === 1) {
				data.id = 3;
				throw new Error("conversion failed");
			}
			data.self = data;
			return data;
		},
	});
	const expected = ["limited", "not json", '{"id":1}', '{"id":2}'];
	for (const [index, original] of replies.entries()) {
		const result = await page.fetch("/player");
		assert.equal(result, original);
		assert.equal(result.bodyUsed, false);
		assert.equal(await result.text(), expected[index]);
	}
	assert.deepEqual(seen, [1, 2]);
	for (const url of ["/plain", "/player"]) {
		await assert.rejects(page.fetch(url, { signal: AbortSignal.abort() }), { name: "AbortError" });
	}
	assert.deepEqual(inputs, ["/player", "/player", "/player", "/player", "/plain", "/player"]);
});
