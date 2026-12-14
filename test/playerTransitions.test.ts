import assert from "node:assert/strict";
import { test } from "node:test";

class Control extends EventTarget {
	children: Control[] = [];
	parentElement?: Control;
	className = "";
	dataset: Record<string, string> = {};
	style = { setProperty() {}, getPropertyValue: () => "", removeProperty() {} };
	classList = { toggle() {}, contains: () => false, add() {}, remove() {} };
	get firstChild() {
		return this.children[0];
	}
	append(...nodes: Control[]) {
		for (const node of nodes) this.insertBefore(node);
	}
	appendChild(node: Control) {
		this.append(node);
		return node;
	}
	insertBefore(node: Control) {
		node.remove();
		this.children.push(node);
		node.parentElement = this;
	}
	remove() {
		if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
		this.parentElement = undefined;
	}
	replaceChildren(...nodes: Control[]) {
		this.children = [];
		this.append(...nodes);
	}
	getAttribute() {
		return null;
	}
	setAttribute() {}
	removeAttribute() {}
	querySelector(selector: string): Control | undefined {
		for (const child of this.children) {
			if (selector === "." + child.className) return child;
			const nested = child.querySelector(selector);
			if (nested) return nested;
		}
	}
	querySelectorAll() {
		return [];
	}
	closest() {
		return null;
	}
	contains(node: Control): boolean {
		return this === node || this.children.some((child) => child.contains(node));
	}
	getBoundingClientRect() {
		return { width: 500, height: 740, left: 200, bottom: 740 };
	}
}

function installPage(t: import("node:test").TestContext, url: string, querySelector: (selector: string) => unknown) {
	const globals = {
		__IS_DEV__: false,
		location: new URL(url),
		innerWidth: 1200,
		document: Object.assign(new Control(), {
			querySelector,
			getElementById: () => null,
			body: new Control(),
			head: new Control(),
			createElement: () => new Control(),
		}),
		window: Object.assign(new EventTarget(), { location: new URL(url), clearTimeout, setTimeout: () => 1 }),
		HTMLMediaElement: { HAVE_FUTURE_DATA: 3, HAVE_METADATA: 1 },
		Element: Control,
		getComputedStyle: (el: object) => el,
		localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
		matchMedia: () => ({ matches: true }),
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	return Object.assign(new Control(), { readyState: 4, playbackRate: 1, volume: 0.5, preservesPitch: true });
}

test("watch Insights ignores stale player and caption data across a route change", async (t) => {
	const id = "AAAAAAAAAAA";
	installPage(t, "https://www.youtube.com/watch?v=" + id, () => null);
	const { initWatchInsights } = await import("../src/inject/util/watchInsights");
	const { videoPlayer } = await import("../src/inject/shared/player");
	const { default: wire } = await import("../src/inject/wirelessRedstone");
	const video = { videoDetails: { videoId: id }, captions: { tracks: [] } };
	videoPlayer.player = Object.assign(new Control(), { getPlayerResponse: () => video }) as unknown as typeof videoPlayer.player;
	initWatchInsights();
	const read = (name: string) => new Promise<any>((resolve) => wire.handlers[name](null, resolve));
	assert.equal((await read("getInsightsData")).video, video);
	assert.equal(await read("getInsightsCaptions"), video.captions);
	location.search = "?v=BBBBBBBBBBB";
	assert.equal((await read("getInsightsData")).video, null);
	assert.equal(await read("getInsightsCaptions"), null);
	videoPlayer.player = null;
});
