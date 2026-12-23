import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync("dist/assets/script/main.js", "utf8");
const safari = process.env.YTT_BRAND === "safari";
const version = process.env.YTT_RELEASE || JSON.parse(readFileSync("package.json", "utf8")).version;

test("local resources and links resolve under a Pages project path", () => {
	const base = "https://example.org/project/";
	const css = readFileSync("dist/assets/style/style.css", "utf8");
	assert.ok(!css.includes("coast.webp"));
	const images = [...css.matchAll(/url\(["']?([^"')]+\.webp)/g)].map(([, url]) =>
		new URL(url, base + "assets/style/style.css").href);
	assert.deepEqual([...new Set(images)], [base + "assets/img/feed.webp"]);
	assert.ok(existsSync("dist/assets/img/feed.webp"));
	assert.ok(existsSync("dist/assets/img/coast.webp"));
	for (const section of ["", "functions/", "privacy/", "changelog/", "demo/"]) {
		for (const file of section === "demo/" ? ["index.html"] : ["index.html", "zh.html", "ja.html"]) {
			// Inline demo code contains Vue templates with their own links and IDs.
			const html = readFileSync("dist/" + section + file, "utf8").replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, "$1</script>");
			const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
			assert.equal(new Set(ids).size, ids.length);
			for (const [, href] of html.matchAll(/ (?:href|src)="([^"]+)"/g)) {
				if (/^(https:|mailto:|data:)/.test(href)) continue;
				const url = new URL(href, base + section + file);
				assert.ok(url.href.startsWith(base), href);
				assert.ok(existsSync("dist/" + url.pathname.slice(new URL(base).pathname.length) + (url.pathname.endsWith("/") ? "index.html" : "")), href);
				if (href.startsWith("#")) assert.ok(ids.includes(href.slice(1)), href);
			}
		}
	}
	const demo = readFileSync("dist/demo/index.html", "utf8");
	const inline = demo.match(/<script type="module">([\s\S]+?)<\/script>/);
	if (inline) {
		const hash = createHash("sha256").update(inline[1]).digest("base64");
		assert.ok(demo.includes("script-src 'sha256-" + hash + "'"));
	}
	assert.ok(demo.includes('data-browser="' + (safari ? "safari" : "chrome") + '"'));
});

for (const [file, lang] of [["zh.html", "zh-CN"], ["index.html", "en"], ["ja.html", "ja"]]) {
	test(file + " has matching branding, stores, navigation and twelve static cards", () => {
		const html = readFileSync("dist/" + file, "utf8");
		assert.ok(html.includes('<html lang="' + lang + '" data-brand="YouTweak"'));
		assert.ok(html.includes("v" + version));
		assert.ok(!html.includes("undefined"));
		assert.equal(html.includes("WhoTube"), safari);
		assert.equal(html.includes(" data-add="), !safari);
		assert.doesNotMatch(html, /<iframe|<video|<audio/);
		assert.equal(html.match(/class="video"/g)?.length, 10);
		assert.equal(html.match(/ data-browser="/g)?.length, 4);
		for (const host of ["chromewebstore.google.com", "microsoftedge.microsoft.com", "addons.mozilla.org", "apps.apple.com"]) {
			assert.ok(html.includes('href="https://' + host + '/'));
		}
		const nav = html.match(/<nav id="navigation"[\s\S]*?<\/nav>/)[0];
		assert.match(nav, /privacy\//);
		assert.match(nav, /github\.com/);
		assert.doesNotMatch(nav, /#faq/);
		const cards = [...html.matchAll(/<article [\s\S]*?<\/article>/g)];
		assert.equal(cards.length, 12);
		assert.match(html, /class="watch-title"><strong lang="en">Coastal summer<\/strong>/);
		assert.match(cards[0][0], /<article class="rollback">/);
		assert.doesNotMatch(html, /<article class="zoom">/);
		for (const [card] of cards) {
			assert.match(card, /class="example"/);
			assert.doesNotMatch(card, /<(?:a |button|input|select|textarea)|tabindex/);
		}
	});
}

function boot(elements, globals = {}) {
	const events = {};
	const classes = new Set();
	const document = {
		documentElement: { lang: "en", dataset: { brand: "YouTweak" }, classList: {
			toggle: (key, on) => on ? classes.add(key) : classes.delete(key),
			contains: (key) => classes.has(key),
		} },
		querySelector: (key) => elements[key] ?? null,
		addEventListener: (name, fn) => events[name] = fn,
	};
	runInNewContext(script, { document, ...globals });
	return { document, events, classes };
}

test("theme and menu still work when storage is unavailable", () => {
	const theme = { setAttribute() {} };
	const menu = {
		focus() {}, contains: () => false,
		setAttribute(key, value) { this[key] = value; },
		getAttribute(key) { return this[key]; },
	};
	const { events, classes } = boot({ "#theme": theme, "#menu": menu, ".language": { contains: () => false } });
	theme.onclick();
	assert.ok(classes.has("dark"));
	menu.onclick();
	assert.equal(menu["aria-expanded"], "true");
	events.click({});
	assert.equal(menu["aria-expanded"], "false");
	menu.onclick();
	events.keydown({ key: "Escape" });
	assert.equal(menu["aria-expanded"], "false");
});

test("demo waits for a click and a mounted popup, with retry on timeout", () => {
	let frame, timeout, delay, notify, busy, removed;
	const label = {};
	const button = {
		dataset: { loading: "Loading", retry: "Retry" },
		querySelector: () => label,
		hasAttribute: () => busy,
		setAttribute() { busy = true; },
		removeAttribute() { busy = false; },
		after(node) { frame = node; },
		remove() { removed = true; },
	};
	const { document } = boot({ "#demo button": button, "#theme": {}, "#menu": {} }, {
		location: { protocol: "https:" },
		MutationObserver: class {
			constructor(callback) { notify = callback; }
			observe() {}
			disconnect() {}
		},
		setTimeout(callback, ms) { timeout = callback; delay = ms; },
		clearTimeout() { timeout = null; },
	});
	document.getElementById = () => ({ textContent: "Demo" });
	document.createElement = () => ({
		remove() { this.gone = true; },
		contentDocument: { getElementById: () => ({ querySelector: () => null }), querySelector: () => null },
	});
	assert.equal(frame, undefined);
	button.onclick();
	const first = frame;
	button.onclick();
	assert.equal(frame, first);
	assert.equal(delay, 90_000);
	frame.onload();
	assert.equal(delay, 20_000);
	notify();
	assert.ok(frame.inert && !removed);
	timeout();
	assert.ok(first.gone && !busy);
	assert.equal(label.textContent, "Retry");
	button.onclick();
	frame.onload();
	frame.contentDocument.querySelector = (key) => key === "#app > header";
	notify();
	assert.ok(removed && !frame.inert && !timeout);
});

test("feed comparison preserves column and switch choices", () => {
	const control = (textContent, value) => ({
		textContent, value,
		getAttribute() { return this.value; },
		setAttribute(_, next) { this.value = next; },
	});
	const columns = ["2", "3", "4"].map((number) => control(number, String(number === "3")));
	const titles = control("", "true"), shorts = control("", "true"), compare = control("", "false");
	const switches = { "#titles": titles, "#shorts": shorts, "#below": control("", "true"), "#compact": control("", "true"), "#classic-font": control("", "true") };
	const views = ["watch", "home"].map((view) => ({ ...control("", String(view === "watch")), dataset: { view } }));
	const tweaks = {
		querySelectorAll: (key) => key === ".columns button" ? columns : Object.values(switches),
		querySelector: (key) => switches[key] ?? columns.find((c) => c.value === "true"),
	};
	const list = {};
	const feed = { dataset: {}, querySelectorAll: () => views, querySelector: () => list, classList: { toggle: (name, on) => feed[name] = on } };
	boot({ "#theme": {}, "#menu": {}, ".feed": feed, "#compare": compare, ".tweaks fieldset": tweaks });
	switches["#below"].onclick();
	assert.ok(!feed.below && feed.compact && feed["classic-font"]);
	switches["#classic-font"].onclick();
	assert.ok(!feed["classic-font"] && feed.compact);
	switches["#classic-font"].onclick();
	views[1].onclick();
	assert.equal(feed.dataset.view, "home");
	columns[2].onclick();
	titles.onclick();
	compare.onclick();
	assert.equal(feed.dataset.columns, "2");
	assert.ok(!list.hidden && !feed.compact && !feed["classic-font"]);
	views[0].onclick();
	assert.equal(feed.dataset.view, "watch");
	compare.onclick();
	assert.ok(!feed.below && feed.compact && feed["classic-font"]);
	assert.equal(feed.dataset.columns, "4");
	assert.ok(list.hidden && !feed.translated);
	shorts.onclick();
	assert.ok(!list.hidden);
});

test("desktop browser selection and mobile install guide", () => {
	for (const userAgent of ["Chrome/140", "Edg/140", "Firefox/140", "Safari/605", "iPhone Safari/605", "Android Chrome/140"]) {
		const install = { dataset: { add: "Add to" }, querySelector: () => ({}), href: "Chrome" };
		const mobile = { hidden: true };
		const elements = { "#theme": {}, "#menu": {}, ".mobile-install": mobile, ".alternatives span": {}, ".hero [data-add]": install };
		for (const href of ["Chrome", "Edge", "Firefox", "Safari"]) {
			elements['[data-browser="' + href + '"]'] = { href, querySelector: () => ({}) };
		}
		boot(elements, { navigator: { userAgent } });
		if (/Android|iPhone/.test(userAgent)) assert.ok(install.hidden && !mobile.hidden);
		else assert.equal(install.href, userAgent.split("/")[0].replace(/^Edg$/, "Edge"));
	}
});
