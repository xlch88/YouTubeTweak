import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const safari = process.env.YTT_BRAND === "safari";
const base = (process.env.YTT_SITE_URL || (safari ? "https://pineapple.yttweak.com" : "https://yttweak.com")).replace(/\/?$/, "/");
const urls = { en: "", "zh-CN": "zh.html", ja: "ja.html", "x-default": "" };
const sitemap = readFileSync("dist/sitemap.xml", "utf8");

test("robots and sitemap expose only canonical localized pages", () => {
	assert.equal(readFileSync("dist/robots.txt", "utf8").trim(), `User-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml`);
	const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
	assert.equal(locations.length, 12);
	assert.equal(new Set(locations).size, 12);
	assert.doesNotMatch(sitemap, /index\.html|\/demo\/|\.md</);
	assert.match(readFileSync("dist/demo/index.html", "utf8"), /name="robots" content="noindex, follow"/);
});

for (const section of ["", "functions/", "privacy/", "changelog/"]) {
	test(section + " metadata matches the sitemap, locale and brand", () => {
		for (const file of ["", "zh.html", "ja.html"]) {
			const html = readFileSync("dist/" + section + (file || "index.html"), "utf8");
			const url = base + section + file;
			const entry = sitemap.split("<url>").find((item) => item.includes(`<loc>${url}</loc>`));
			assert.ok(entry, url);
			assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
			assert.ok(html.includes(`property="og:url" content="${url}"`));
			assert.ok(html.includes(`name="twitter:image" content="${base}assets/img/coast.webp"`));
			for (const [lang, path] of Object.entries(urls)) {
				const attrs = `hreflang="${lang}" href="${base}${section}${path}"`;
				assert.ok(entry.includes(attrs) && html.includes(attrs), attrs);
			}
			const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])["@graph"];
			const types = Object.fromEntries(graph.map((item) => [item["@type"], item]));
			assert.equal(types.WebSite.url, base);
			if (section === "") {
				assert.equal(types.SoftwareApplication.name, safari ? "YouTweak" : "YouTube Tweak");
				const titles = [...html.matchAll(/<article [^>]+>\s*<h3>.*?<\/svg>([^<]+)<\/h3>/g)].map((match) => match[1]);
				assert.equal(titles.length, 12);
				assert.deepEqual(types.SoftwareApplication.featureList, titles);
				assert.equal(types.FAQPage.mainEntity.length, (html.match(/<details><summary>/g) || []).length);
			} else {
				assert.equal(types.BreadcrumbList.itemListElement[1].item, url);
				if (section === "functions/") assert.equal(types.TechArticle.url, url);
			}
		}
	});
}

test("AI index links to all six published Markdown documents", () => {
	const index = readFileSync("dist/llms.txt", "utf8");
	const full = readFileSync("dist/llms-full.txt", "utf8");
	assert.ok(full.startsWith(index));
	for (const folder of ["functions", "privacy"]) {
		for (const file of ["index.md", "zh.md", "ja.md"]) {
			const path = folder + "/" + file;
			assert.ok(index.includes("(" + base + path + ")"));
			const doc = readFileSync("dist/" + path, "utf8");
			assert.ok(doc.length > 1000);
			assert.doesNotMatch(doc, /\]\(\.{0,2}\//);
			if (file === "index.md") assert.ok(full.includes(doc.trim().split("\n").at(-1)));
		}
	}
	assert.ok(full.includes("yttweak@dark495.me"));
});
