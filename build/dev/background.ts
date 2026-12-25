import "@/entrypoints/background";
import { matchesServer, type DevServerInfo } from "../devProtocol";

declare const __DEV_SERVER__: DevServerInfo;
declare const __DEV_SOCKET__: string;
declare const __DEV_SCRIPTS__: chrome.scripting.RegisteredContentScript[];

const mv3 = browser.runtime.getManifest().manifest_version === 3;

// Update only this extension's own registrations. Old development installs can retain
// registrations for the same files after switching build systems.
async function registerScripts() {
	if (!mv3) return;
	const registered = await browser.scripting.getRegisteredContentScripts();
	const stale = registered.filter(({ id }) => id === "wxt:content-scripts/mainWorld.js" || id === "wxt:content-scripts/isolatedWorld.js");
	if (stale.length) await browser.scripting.unregisterContentScripts({ ids: stale.map(({ id }) => id) });
	const existing = new Set(registered.map(({ id }) => id));
	const add = __DEV_SCRIPTS__.filter(({ id }) => !existing.has(id));
	const update = __DEV_SCRIPTS__.filter(({ id }) => existing.has(id));
	if (add.length) await browser.scripting.registerContentScripts(add);
	if (update.length) await browser.scripting.updateContentScripts(update);
}

async function refreshTabs(css?: string) {
	const tabs = await browser.tabs.query({ url: "*://*.youtube.com/*", discarded: false });
	await Promise.allSettled(
		tabs.map(async ({ id, url }) => {
			if (id == null || !/^https?:\/\/(?:[\w-]+\.)*youtube\.com(?::\d+)?\//i.test(url ?? "")) return;
			if (css != null) {
				const applied = await browser.tabs.sendMessage(id, { type: "dev:styles", css }).catch(() => false);
				if (applied) return;
			}
			await browser.tabs.reload(id);
		}),
	);
}

let pending = registerScripts().catch(console.error);
function connect() {
	const socket = new WebSocket(__DEV_SOCKET__, "vite-hmr");
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
		if (message.type === "connected") {
			socket.send(
				JSON.stringify({
					type: "custom",
					event: "youtweak:ready",
					data: { incognito: browser.extension?.inIncognitoContext === true },
				}),
			);
			return;
		}
		if (message.type !== "custom" || message.event !== "youtweak:change") return;
		pending = pending
			.then(async () => {
				if (message.data.kind === "extension") return browser.runtime.reload();
				if (message.data.kind !== "tabs") await registerScripts();
				await refreshTabs(message.data.css);
			})
			.catch(console.error);
	};
	socket.onclose = async () => {
		// The previous port may belong to another browser after a restart.
		for (;;) {
			await new Promise((resolve) => setTimeout(resolve, 1000));
			try {
				const local = await fetch(browser.runtime.getURL("dev-server.json"), { cache: "no-store" });
				const target: DevServerInfo = await local.json();
				if (target.project !== "youtweak" || target.browser !== __DEV_SERVER__.browser) continue;
				const res = await fetch(target.origin + "/__youtweak_ready", {
					cache: "no-store",
					redirect: "error",
					signal: AbortSignal.timeout?.(3000),
				});
				if (!res.ok || !matchesServer(await res.json(), target)) continue;
				if (!matchesServer(target, __DEV_SERVER__)) browser.runtime.reload();
				else connect();
				return;
			} catch {}
		}
	};
}
browser.commands?.onCommand.addListener((command) => {
	if (command === "reload-extension") browser.runtime.reload();
});
if (mv3) setInterval(() => browser.runtime.getPlatformInfo(), 15000);
connect();
