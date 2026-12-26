import { readFileSync } from "node:fs";
import pkg from "../package.json";
import { getBranding, type Target } from "./branding";

export function extensionTarget(browser: Target, dev = false) {
	const mv3 = browser === "chrome" || browser === "edge";
	const branding = getBranding({ browser, command: dev ? "serve" : "build" });
	const iconSizes = [16, 32, 48, 64, 128];
	if (branding.isSafari) iconSizes.push(256, 512, 1024);
	return { browser, branding, dev, mv3, iconSizes, outDir: `.output/${browser}-mv${mv3 ? 3 : 2}${dev ? "-dev" : ""}` };
}

export type ExtensionTarget = ReturnType<typeof extensionTarget>;

const injection = {
	matches: ["*://*.youtube.com/*"],
	all_frames: true,
	exclude_matches: ["*://*.youtube.com/live_chat*"],
	run_at: "document_start" as const,
};

const contentScripts = [
	{ ...injection, js: ["content-scripts/isolatedWorld.js"], world: "ISOLATED" as const },
	{ ...injection, js: ["content-scripts/mainWorld.js"], world: "MAIN" as const },
];

// Chromium development uses the scripting API so edits don't restart the background worker.
export const devScripts: chrome.scripting.RegisteredContentScript[] = contentScripts.map((script) => ({
	id: "youtweak-" + script.world,
	matches: script.matches,
	excludeMatches: script.exclude_matches,
	allFrames: script.all_frames,
	runAt: script.run_at,
	js: script.js,
	world: script.world,
}));

export function createManifest({ browser, branding, mv3, iconSizes }: ExtensionTarget, origin?: string) {
	const scripts = contentScripts.map((script) => ({
		...script,
		css: !origin && script.world === "MAIN" ? ["content-scripts/mainWorld.css"] : undefined,
	}));
	// Safari blocks extension script URLs under YouTube's CSP. Preload only on top-level SPA entry pages.
	if (browser === "safari") {
		scripts.unshift({
			...injection,
			matches: ["https://www.youtube.com/*"],
			all_frames: false,
			world: "MAIN",
			js: ["metronome.js"],
			css: undefined,
		});
	}
	const hosts = [...injection.matches];
	if (origin) hosts.push(new URL(origin).origin.replace(/:\d+$/, "") + "/*");
	const popup = { default_popup: "popup.html", ...(branding.isSafari && { default_title: branding.displayName }) };
	const csp = `script-src 'self' 'wasm-unsafe-eval' ${origin}; object-src 'self';`;
	return {
		manifest_version: mv3 ? 3 : 2,
		name: "__MSG_manifest_name__",
		description: "__MSG_manifest_description__",
		version: pkg.version,
		short_name: branding.displayName,
		default_locale: "en",
		icons: Object.fromEntries(iconSizes.map((size) => [size, `icons/${size}.png`])),
		...(browser !== "edge" && {
			key: readFileSync("src/assets/public.pem", "utf8")
				.trim()
				.split("\n")
				.slice(1, -1)
				.map((line) => line.trim())
				.join(""),
		}),
		browser_specific_settings: {
			gecko: {
				id: "youtubetweak@dark495.me",
				strict_min_version: "88.0",
				data_collection_permissions: { required: ["websiteContent", "browsingActivity"], optional: ["technicalAndInteraction"] },
			},
		},
		...(mv3
			? {
					action: popup,
					permissions: origin ? ["storage", "fontSettings", "scripting"] : ["storage", "fontSettings"],
					host_permissions: hosts,
					incognito: "split",
					web_accessible_resources: [{ resources: ["metronome.js"], matches: ["https://www.youtube.com/*"] }],
					background: { service_worker: "background.js" },
				}
			: {
					browser_action: popup,
					permissions: ["storage", ...hosts],
					...(browser !== "safari" && { web_accessible_resources: ["metronome.js"] }),
					// Firefox suspends idle MV2 event pages even with a development WebSocket open.
					background: { persistent: browser === "firefox" && !!origin, scripts: ["background.js"] },
				}),
		content_scripts: origin && mv3 ? undefined : scripts,
		...(origin && {
			content_security_policy: mv3 ? { extension_pages: csp } : csp,
			commands: {
				"reload-extension": { description: "Reload the extension during development", suggested_key: { default: "Alt+R" } },
			},
		}),
	};
}
