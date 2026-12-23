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
				assert.ok(html.includes('<a href="mailto:privacy@youtweak.org">privacy@youtweak.org</a>'));
			}
		}
	});

	test(file + " retries GitHub and paginates the localized archive locally", async () => {
		const html = readFileSync("dist/changelog/" + file, "utf8");
		assert.ok(html.includes('<div id="releases">'));
		const requests = [];
		const element = () => ({ children: [], append(...nodes) { this.children.push(...nodes); } });
		const list = element();
		const status = {};
		const button = {};
		const version = process.env.YTT_RELEASE || JSON.parse(readFileSync("package.json", "utf8")).version;
		assert.ok(html.includes('data-version="' + version + '"'));
		const page = { dataset: { version }, querySelector: (s) => s === "#releases" ? list : s === "button" ? button : status };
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
				if (requests.length === 1) return { ok: false, status: 503 };
				return { ok: true, json: async () => ({
					releases: Array.from({ length: 6 }, (_, i) => ({
						version: String(6 - i), changes: { [lang]: { added: [{ text: "<literal>" + locale }] } },
					})),
				}) };
			},
		});
		await setImmediate();
		assert.ok(status.textContent && !button.hidden);
		assert.equal(requests.length, 1);
		await button.onclick();
		assert.equal(list.children[0].children.length, 5);
		assert.ok(JSON.stringify(list).includes("<literal>" + locale));
		assert.ok(!button.hidden);
		await button.onclick();
		assert.equal(list.children[1].children.length, 1);
		assert.ok(button.hidden);
		assert.equal(requests.length, 2);
		for (const request of requests) {
			assert.equal(String(request.url), "https://raw.githubusercontent.com/xlch88/YouTweak/refs/tags/v" + version + "/changelog.json");
			assert.equal(request.options.credentials, "omit");
		}
	});
}
