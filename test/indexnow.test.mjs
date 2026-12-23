import assert from "node:assert/strict";
import { test } from "node:test";
import { notify, pageHashes } from "../scripts/indexnow.mjs";

const host = process.env.YTT_BRAND === "safari" ? "pineapple.youtweak.org" : "youtweak.org";
const root = "https://" + host + "/";
const pages = pageHashes(host, "3.1.0");

test("only canonical pages are submitted and a release updates the dynamic changelogs", () => {
	assert.equal(Object.keys(pages).length, 12);
	const updated = pageHashes(host, "3.2.0");
	assert.deepEqual(Object.keys(updated).filter((url) => updated[url] !== pages[url]).sort(),
		["changelog/", "changelog/ja.html", "changelog/zh.html"].map((path) => root + path));
});

test("IndexNow checks the public key and batches only new, changed and removed URLs", async () => {
	const previous = { ...pages, [root]: "old", [root + "removed/"]: "removed" };
	delete previous[root + "zh.html"];
	const requests = [];
	const accepted = await notify(host, pages, previous, async (url, options) => {
		requests.push(url);
		if (!options.method) return new Response(new URL(url).pathname.slice(1, -4));
		assert.equal(url, "https://api.indexnow.org/indexnow");
		const data = JSON.parse(options.body);
		assert.equal(data.host, host);
		assert.equal(data.keyLocation, root + data.key + ".txt");
		assert.equal(requests[0], data.keyLocation);
		assert.deepEqual(data.urlList.sort(), [root, root + "removed/", root + "zh.html"]);
		return new Response(null, { status: 202 });
	});
	assert.ok(accepted);
	assert.equal(requests.length, 2);
	assert.equal(await notify(host, pages, pages, assert.fail), false);
});

test("IndexNow rejects invalid keys, foreign URLs and throttling without accepting state", async () => {
	await assert.rejects(notify(host, pages, {}, async () => new Response("wrong")), /verification file/);
	await assert.rejects(notify(host, pages, { "https://invalid.example/": "old" }, assert.fail), /Unexpected/);
	await assert.rejects(notify(host, pages, {}, async (url, options) => options.method
		? new Response(null, { status: 429 })
		: new Response(new URL(url).pathname.slice(1, -4))), /429/);
});
