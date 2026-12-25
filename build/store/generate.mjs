import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import sharp from "sharp";

const {
	values: { lang, port, video, platform, page },
} = parseArgs({
	options: {
		video: { type: "string", default: "DHirTqvmpM4" },
		lang: { type: "string" },
		page: { type: "string" },
		port: { type: "string" },
		platform: { type: "string", default: "desktop" },
	},
});
const { pages, locales } = JSON.parse(await readFile(new URL("./screenshots.json", import.meta.url), "utf8"));
if (page !== undefined && !pages.some((_, i) => String(i + 1) === page)) throw Error("Expected --page=1 to " + pages.length);
for (const [id, { copy, appleIntro }] of Object.entries(locales)) {
	if (copy.length !== pages.length) throw Error("Unexpected screenshot count for " + id);
	for (const [title, subtitle, emphasis] of [...copy, appleIntro]) {
		if (!title?.trim() || !subtitle?.trim() || (emphasis && !title.startsWith(emphasis)))
			throw Error("Invalid screenshot copy for " + id);
	}
}
const profiles = {
	desktop: { build: "chrome-mv3", width: 1280, height: 800, scale: 1 },
	firefox: { build: "firefox-mv2", width: 1280, height: 800, scale: 1 },
	macos: { build: "safari-mv2", width: 1280, height: 800, scale: 2 },
	ipados: { build: "safari-mv2", width: 1376, height: 1032, scale: 2 },
};
if (lang && !Object.hasOwn(locales, lang)) throw Error("Unknown store locale: " + lang);
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw Error("Specify the authorized Chrome CDP port with --port");
if (!/^[a-zA-Z0-9_-]{11}$/.test(video)) throw Error("--video expects an 11-character YouTube video ID");
const targets = platform === "all" ? Object.keys(profiles) : platform === "apple" ? ["macos", "ipados"] : [platform];
const builds = new Map();
for (const target of targets) {
	if (!Object.hasOwn(profiles, target)) throw Error("Unknown --platform. Choose desktop, firefox, macos, ipados, apple or all");
	const { build } = profiles[target];
	if (builds.has(build)) continue;
	const root = ".output/" + build + "/";
	const popup = await readFile(root + "popup.html", "utf8").catch((error) => {
		if (error.code === "ENOENT")
			throw Error("Missing " + root + "popup.html. Run npx --no-install tsx build/extension.ts " + build.split("-")[0]);
		throw error;
	});
	builds.set(build, { root, popup });
}
const output = ".output/web-store-info";
const template = await readFile(new URL("./template.html", import.meta.url), "utf8");

// Only the isolated preview target receives these APIs. No extension storage or live videos.
function previewBrowser(locale, video, tablet) {
	localStorage.setItem("lang", locale);
	const listener = { addListener() {}, removeListener() {} };
	const tab = { id: 1, url: "https://www.youtube.com/watch?v=" + video.videoDetails.videoId, title: video.videoDetails.title };
	const settings = {
		"index.videoPerRow.enable": true,
		"player.ui.functionButtons.enableRotateButton": true,
		"player.ui.functionButtons.enableMirrorButton": true,
		"player.ui.functionButtons.enableScreenshotButton": true,
		"player.ui.speedButtons": [0.5, 1, 1.25, 1.5, 2, 3],
		"player.settings.volumeBooster": true,
	};
	window.browser = {
		windows: tablet ? undefined : { get() {}, getAll() {}, create() {}, update() {}, onRemoved: listener },
		runtime: { id: "preview", getManifest: () => ({ version: "preview" }), getURL: (path) => new URL(path, location.href).href },
		storage: { onChanged: listener, sync: { get: async () => ({ settings }) } },
		tabs: {
			onUpdated: listener,
			get: async () => tab,
			query: async () => [tab],
			sendMessage: async (_, { action }) => {
				if (action === "getInsightsData") return { video };
				if (action === "getInsightsFormats") return { formats: video.streamingData.adaptiveFormats };
				return {};
			},
		},
	};
}

const version = await fetch("http://[::1]:" + port + "/json/version").catch(() => fetch("http://127.0.0.1:" + port + "/json/version"));
const socket = new WebSocket((await version.json()).webSocketDebuggerUrl);
const pending = new Map();
let sequence = 0;
let sessionId,
	targetId,
	locale,
	data,
	target = targets[0];
const loaded = Promise.withResolvers();
function send(method, params = {}) {
	const id = ++sequence;
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => {
			pending.delete(id);
			reject(Error(method + " timed out"));
		}, 15000);
		pending.set(id, (response) => {
			clearTimeout(timeout);
			if (response.error) reject(Error(response.error.message));
			else resolve(response.result);
		});
		socket.send(JSON.stringify({ id, method, params, sessionId: method.startsWith("Target.") ? undefined : sessionId }));
	});
}

// Serve the build directly from memory, without starting a server or reaching external hosts.
const origin = "https://store-preview.invalid";
const types = { js: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2" };
async function serve({ requestId, request }) {
	const url = new URL(request.url);
	if (url.origin === "https://i.ytimg.com" && url.pathname === "/vi/" + video + "/hqdefault.jpg") {
		return send("Fetch.continueRequest", { requestId });
	}
	const file = url.pathname.slice(1);
	let body,
		type = "text/html; charset=utf-8";
	if (url.origin === origin) {
		const { root, popup } = builds.get(profiles[target].build);
		if (file === "") body = '<!doctype html><body style="margin:0;overflow:hidden">';
		else if (file === "template.html") body = template;
		else if (file === "popup.html") {
			body = popup.replace(
				"<head>",
				() => `<head>
				<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>
				<script>(${previewBrowser})(${JSON.stringify(locale)}, ${JSON.stringify(data).replaceAll("<", "\\u003c")}, ${target === "ipados"})</script>`,
			);
		} else if (/^(chunks|assets|icons)\/[\w.-]+$/.test(file)) {
			type = types[file.split(".").pop()];
			if (type) body = await readFile(root + file);
		}
	}
	if (!body) return send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
	await send("Fetch.fulfillRequest", {
		requestId,
		responseCode: 200,
		responseHeaders: [{ name: "Content-Type", value: type }],
		body: Buffer.from(body).toString("base64"),
	});
}
socket.onmessage = ({ data }) => {
	const event = JSON.parse(data);
	if (event.id) {
		pending.get(event.id)?.(event);
		pending.delete(event.id);
	} else if (event.method === "Page.loadEventFired") loaded.resolve();
	else if (event.method === "Fetch.requestPaused") serve(event.params).catch(console.error);
	else if (event.method === "Runtime.exceptionThrown") console.error(event.params.exceptionDetails.exception?.description);
};

async function evaluate(expression) {
	const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
	if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
	return result.value;
}

// Read only public fields. Never pass signed stream URLs, cookies or watch history into the preview.
function publicVideo() {
	const player = document.querySelector("#movie_player")?.getPlayerResponse?.() || window.ytInitialPlayerResponse;
	const { videoId, title, author, lengthSeconds, viewCount } = player.videoDetails;
	const { publishDate, likeCount } = player.microformat.playerMicroformatRenderer;
	const captions = player.captions?.playerCaptionsTracklistRenderer;
	const { formats, adaptiveFormats } = player.streamingData;
	return {
		videoDetails: {
			videoId,
			title,
			author,
			lengthSeconds,
			viewCount,
			thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg" }] },
		},
		microformat: { playerMicroformatRenderer: { publishDate, likeCount } },
		captions: {
			playerCaptionsTracklistRenderer: {
				captionTracks: captions?.captionTracks?.map(({ languageCode, name, kind }) => ({ languageCode, name, kind })),
				audioTracks: captions?.audioTracks?.map(({ captionTrackIndices }) => ({ captionTrackIndices })),
			},
		},
		streamingData: {
			adaptiveFormats: [...(formats || []), ...adaptiveFormats].map(
				({ width, height, fps, qualityLabel, itag, mimeType, bitrate, averageBitrate, contentLength, isDrc }) => ({
					width,
					height,
					fps,
					qualityLabel,
					itag,
					mimeType,
					bitrate,
					averageBitrate,
					contentLength,
					isDrc,
				}),
			),
		},
	};
}

try {
	await new Promise((resolve, reject) => {
		socket.onopen = resolve;
		socket.onerror = reject;
	});
	const source = (await send("Target.getTargets")).targetInfos.find(
		({ type, url }) =>
			type === "page" && url.startsWith("https://www.youtube.com/watch?") && new URL(url).searchParams.get("v") === video,
	);
	if (!source) throw Error("Open https://www.youtube.com/watch?v=" + video + " in the debug browser first");
	({ sessionId } = await send("Target.attachToTarget", { targetId: source.targetId, flatten: true }));
	data = await evaluate("(" + publicVideo.toString() + ")()");
	await send("Target.detachFromTarget", { sessionId });
	if (data.videoDetails.videoId !== video) throw Error("Video changed during capture");
	// A background tab can suspend rendering before capture on Windows.
	({ targetId } = await send("Target.createTarget", { url: "about:blank" }));
	({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
	await send("Runtime.enable");
	await send("Fetch.enable");
	await send("Page.enable");
	await send("Page.navigate", { url: origin + "/" });
	const timeout = setTimeout(() => loaded.reject(Error("Store preview did not load")), 6000).unref();
	await loaded.promise;
	clearTimeout(timeout);
	const languages = lang ? [lang] : Object.keys(locales);
	for (target of targets) {
		const profile = profiles[target];
		for (locale of target === "firefox" ? ["en-US"] : languages) {
			const dir =
				target === "firefox"
					? output + "/firefox"
					: output + (target === "desktop" ? "/img/screenshot/" : "/apple/" + target + "/") + locale;
			await mkdir(dir, { recursive: true });
			const { copy, appleIntro } = locales[locale];
			const frames = [];
			for (const [i, [tab, panel, selector]] of pages.entries()) {
				if (page && i + 1 !== Number(page)) continue;
				const text = i === 0 && profile.build === "safari-mv2" ? appleIntro : copy[i];
				frames.push({
					width: profile.width,
					height: profile.height,
					file: dir + "/" + (i + 1) + ".png",
					args: [target, new URLSearchParams({ tab, panel }).toString(), selector, ...text],
				});
			}
			if (!page && target === "desktop" && locale === languages[0]) {
				await mkdir(output + "/img/promo", { recursive: true });
				frames.push(
					{ width: 1400, height: 560, file: output + "/img/promo/banner.png" },
					{ width: 440, height: 280, file: output + "/img/promo/logo.png" },
				);
			}
			const width = Math.max(...frames.map((frame) => frame.width));
			const height = frames.reduce((sum, frame) => sum + frame.height, 0);
			await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
			await evaluate("(" + renderSheet + ")(" + JSON.stringify(frames) + ")");
			const shot = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
			const { data: pixels, info } = await sharp(Buffer.from(shot.data, "base64"))
				.removeAlpha()
				.raw()
				.toBuffer({ resolveWithObject: true });
			if (info.width !== width * 2 || info.height !== height * 2) throw Error("Unexpected screenshot dimensions");
			let top = 0;
			await Promise.all(
				frames.map(({ file, width, height }) => {
					const stride = info.width * info.channels;
					const strip = pixels.subarray(top * stride, (top + height * 2) * stride);
					const image = sharp(strip, { raw: { ...info, height: height * 2 } }).extract({
						left: 0,
						top: 0,
						width: width * 2,
						height: height * 2,
					});
					top += height * 2;
					if (profile.scale === 1) image.resize(width, height);
					return image.png().toFile(file);
				}),
			);
			console.log(target, locale, frames.length, "images →", dir);
		}
		if (target === "firefox") {
			// AMO uses one image set, but captions can be localized per preview.
			for (const language of languages) {
				const captions = locales[language].copy.map(([title, subtitle]) => title + " — " + subtitle);
				await writeFile(output + "/firefox/" + language + ".json", JSON.stringify(captions, null, 2) + "\n");
			}
		}
	}
} finally {
	try {
		if (targetId && socket.readyState === WebSocket.OPEN) await send("Target.closeTarget", { targetId });
	} finally {
		socket.close();
	}
}

// Each template has its own viewport, but Chrome only needs to capture once per language.
async function renderSheet(frames) {
	document.body.replaceChildren();
	const previews = frames.map(async ({ width, height, args }) => {
		const frame = document.createElement("iframe");
		frame.style.cssText = "display:block;border:0";
		frame.width = width;
		frame.height = height;
		frame.src = "/template.html";
		await new Promise((resolve) => {
			frame.onload = resolve;
			document.body.append(frame);
		});
		if (args) return frame.contentWindow.render(args);
		await frame.contentWindow.brand(await previews[0]);
	});
	await Promise.all(previews);
	await document.fonts.ready;
	await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
