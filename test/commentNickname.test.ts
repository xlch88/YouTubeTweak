import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

test("nickname requests share one author lookup, reject stale nodes and retry unsuccessful lookups", async (t) => {
	Object.assign(globalThis, { __IS_DEV__: false, document: { createElement: () => ({ dataset: {} }) } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "__IS_DEV__");
		Reflect.deleteProperty(globalThis, "document");
	});
	const { default: plugins } = await import("../src/inject/plugins/comment-nickname");
	const now = t.mock.method(Date, "now", () => 0);
	const requests: ((response: Response) => void)[] = [];
	t.mock.method(globalThis, "fetch", () => new Promise<Response>((resolve) => requests.push(resolve)));
	const rendered: string[] = [];
	const username = {
		innerText: "@same",
		classList: { add() {}, remove() {} },
		before: (node: HTMLElement) => rendered.push(node.textContent!),
	};
	const comments = Array.from({ length: 10 }, () => {
		const link = {
			href: "https://www.youtube.com/@same",
			querySelector: (selector: string) => (selector.startsWith("span") ? username : null),
		};
		return {
			link,
			isConnected: true,
			matches: () => true,
			querySelector: (selector: string) => (selector === "#author-text" ? link : null),
		};
	});
	const host = { querySelectorAll: () => comments } as unknown as HTMLElement;
	const plugin = plugins["comment.nickname"];
	plugin.initComments!(host, () => {});
	assert.equal(requests.length, 1);
	comments[0].link.href = "https://www.youtube.com/@other";
	comments[1].isConnected = false;
	requests[0](new Response('<meta property="og:title" content="Tom &amp; Jerry&#39;s &quot;First&quot; &amp;lt;">'));
	await setImmediate();
	assert.deepEqual(rendered, Array(8).fill(`Tom & Jerry's "First" &lt;`));

	comments.splice(2);
	comments[1].isConnected = true;
	plugin.initComments!(host, () => {});
	assert.equal(requests.length, 2);
	requests[1](new Response("unavailable", { status: 503 }));
	await setImmediate();
	assert.equal(rendered.length, 9);
	comments.pop();
	plugin.initComments!(host, () => {});
	assert.equal(requests.length, 3);
	requests[2](new Response('<meta property="og:title" content="Second">'));
	await setImmediate();
	assert.equal(rendered[9], "Second");
	now.mock.mockImplementation(() => 10 * 60_000);
	plugin.initComments!(host, () => {});
	assert.equal(requests.length, 4);
	requests[3](new Response('<meta property="og:title" content="Renamed">'));
	await setImmediate();
	assert.equal(rendered[10], "Renamed");

	// Sorting can reuse an empty comment and change only the author href.
	let update!: (records: MutationRecord[]) => void;
	plugin.initComments!(host, (fn) => (update = fn));
	await setImmediate();
	const stale = { dataset: { yttweakChannelUrl: comments[0].link.href }, remove: t.mock.fn() };
	const link = Object.assign(comments[0].link, {
		querySelector: (selector: string) => (selector.startsWith("span") ? username : stale),
		matches: (selector: string) => selector.includes("#author-text"),
		closest: () => comments[0],
	});
	link.href = "https://www.youtube.com/@new";
	const change = { type: "attributes", attributeName: "href", target: link } as unknown as MutationRecord;
	update([change, change]);
	assert.equal(stale.remove.mock.callCount(), 1);
	assert.equal(requests.length, 5);
	requests[4](new Response('<meta property="og:title" content="New author">'));
	await setImmediate();
	assert.equal(rendered.at(-1), "New author");
});

test("nickname browse validates IDs, falls back to HTML and shares rate limits across both routes", async (t) => {
	const globals = {
		__IS_DEV__: false,
		document: { createElement: () => ({ dataset: {} }) },
		location: new URL("https://www.youtube.com/watch"),
		window: { ytcfg: { get: () => "test-version" } },
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const { default: plugins } = await import("../src/inject/plugins/comment-nickname");
	let now = Date.UTC(2026, 0, 1);
	t.mock.method(Date, "now", () => now);
	const id = "UC" + "a".repeat(22);
	const rendered: string[] = [];
	const username = {
		innerText: "@test",
		classList: { add() {} },
		before: (node: HTMLElement) => rendered.push(node.textContent!),
	};
	const link = Object.assign(new URL("https://www.youtube.com/@test"), {
		querySelector: (selector: string) => (selector.startsWith("span") ? username : null),
	});
	const author = { channelId: id, displayName: "@test" };
	const comment = {
		commentEntity: { author },
		isConnected: true,
		matches: () => true,
		querySelector: (selector: string) => (selector === "#author-text" ? link : null),
	};
	const host = { querySelectorAll: () => [comment] } as unknown as HTMLElement;
	const requests: { url: string; options?: RequestInit }[] = [];
	const responses: Response[] = [];
	t.mock.method(globalThis, "fetch", async (url: string, options?: RequestInit) => {
		requests.push({ url, options });
		return responses.shift()!;
	});
	async function show(handle: string) {
		author.displayName = handle;
		link.pathname = "/" + handle;
		plugins["comment.nickname"].initComments!(host, () => {});
		await setImmediate();
	}

	responses.push(Response.json({ metadata: { channelMetadataRenderer: { externalId: id, title: "Alice" } } }));
	await show("@test");
	assert.equal(requests.length, 1);
	assert.match(requests[0].url, /browse\?.*fields=metadata\(channelMetadataRenderer\(title,externalId\)\)/);
	assert.equal(requests[0].options?.credentials, "omit");
	assert.equal(JSON.parse(String(requests[0].options?.body)).browseId, id);
	assert.deepEqual(rendered, ["Alice"]);

	responses.push(
		Response.json({ metadata: { channelMetadataRenderer: { externalId: "wrong", title: "Wrong" } } }),
		new Response('<meta property="og:title" content="Fallback">'),
	);
	await show("@different");
	assert.equal(requests[2].url, link.href);
	assert.deepEqual(rendered, ["Alice", "Fallback"]);

	responses.push(new Response(null, { status: 429, headers: { "Retry-After": "90" } }));
	await show("@limited");
	now += 89_999;
	await show("@blocked");
	await show("@test");
	assert.equal(rendered.at(-1), "Alice");
	assert.equal(requests.length, 4);
	now++;
	responses.push(new Response(null, { status: 429 }));
	await show("@limited");
	now += 119_999;
	await show("@blocked");
	assert.equal(requests.length, 5);

	now++;
	author.channelId = "";
	responses.push(new Response(null, { status: 429, headers: { "Retry-After": new Date(now + 300_000).toUTCString() } }));
	await show("@html");
	assert.equal(requests[5].url, link.href);
	author.channelId = id;
	now += 299_999;
	await show("@blocked");
	assert.equal(requests.length, 6);
	now++;
	responses.push(Response.json({ metadata: { channelMetadataRenderer: { externalId: id, title: "Recovered" } } }));
	await show("@limited");
	assert.equal(requests.length, 7);
	assert.equal(rendered.at(-1), "Recovered");
});
