import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";

const script = readFileSync("dist/assets/script/main.js", "utf8");

for (const [file, lang, locale] of [["zh.html", "zh-CN", "zh-CN"], ["index.html", "en", "en-US"], ["ja.html", "ja", "ja-JP"]]) {
	test(file + " renders Markdown with working contents and historic help anchors", () => {
		for (const section of ["functions", "privacy"]) {
			const html = readFileSync("dist/" + section + "/" + file, "utf8");
			assert.ok(html.includes('<html lang="' + lang + '"'));
			assert.equal(html.match(/<h1\b/g)?.length, 1);
			assert.ok(html.includes("<article>"));
			const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
			assert.equal(ids.length, new Set(ids).size);
			for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), id);
			if (section === "functions") {
				assert.ok(html.includes("<table>"));
				assert.ok(ids.includes("player-speed-button") && ids.includes("player-speed-button-save"));
			} else {
				assert.ok(html.includes('<a href="mailto:yttweak@dark495.me">yttweak@dark495.me</a>'));
			}
		}
	});

	test(file + " requests the production changelog and retries the same page without dropping entries", async () => {
		const html = readFileSync("dist/changelog/" + file, "utf8");
		const api = html.match(/data-api="([^"]+)"/)[1];
		assert.equal(api, "https://api.yttweak.com/v1/changelog");
		const requests = [];
		const element = () => ({ children: [], append(...nodes) { this.children.push(...nodes); } });
		const list = { ...element(), dataset: { api } };
		const status = {};
		const button = {};
		const page = { querySelector: (s) => s === "#releases" ? list : s === "button" ? button : status };
		const document = {
			documentElement: { lang },
			addEventListener() {},
			querySelector: (s) => s === ".history" ? page : s === "#theme" || s === "#menu" ? {} : null,
			createElement: element,
			createDocumentFragment: element,
		};
		runInNewContext(script, {
			document, URL, AbortSignal,
			async fetch(url, options) {
				requests.push({ url, options });
				if (requests.length === 2) return { ok: false, status: 503 };
				const first = requests.length === 1;
				return {
					ok: true,
					json: async () => ({
						releases: [{ version: first ? "2.0" : "1.0", changes: { [lang]: { added: [{ text: "<literal>" }] } } }],
						nextStart: first ? "2.0" : null,
						hasMore: first,
					}),
				};
			},
		});
		await setImmediate();
		assert.equal(requests[0].url.searchParams.get("lang"), locale);
		assert.equal(requests[0].options.credentials, "omit");
		assert.equal(list.children.length, 1);
		await button.onclick();
		assert.ok(status.textContent && !button.hidden);
		await button.onclick();
		assert.equal(requests[1].url.searchParams.get("start"), "2.0");
		assert.equal(requests[1].url.href, requests[2].url.href);
		assert.equal(list.children.length, 2);
		assert.ok(button.hidden);
		assert.ok(JSON.stringify(list).includes("<literal>"));

		list.children.length = 0;
		const fallback = [];
		runInNewContext(script, {
			document, URL, AbortSignal,
			async fetch(url) {
				fallback.push(String(url));
				if (fallback.length === 1) throw new TypeError("Network error");
				return { ok: true, json: async () => ({
					releases: Array.from({ length: 6 }, (_, i) => ({ version: String(i + 1), changes: {} })),
				}) };
			},
		});
		await setImmediate();
		assert.match(fallback[1], /raw\.githubusercontent\.com\/xlch88\/YouTubeTweak\/refs\/heads\/main\/changelog\.json$/);
		assert.equal(list.children[0].children.length, 5);
		assert.ok(!button.hidden);
		await button.onclick();
		assert.equal(fallback.length, 2);
		assert.equal(list.children[1].children.length, 1);
		assert.ok(button.hidden);
	});
}
