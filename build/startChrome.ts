import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { resolve, relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const extensionId = "malfbchbmmlhkjjbepjodfkmnbngckoi";

type Send = (method: string, params?: object) => Promise<any>;

export async function ensureChromeExtension(send: Send, outDir: string) {
	const { extensions }: { extensions: { id: string; enabled: boolean; path: string }[] } = await send("Extensions.getExtensions");
	const existing = extensions.find((extension) => extension.id === extensionId);
	const path = resolve(outDir);
	if (existing) {
		if (!existing.enabled) throw Error("YouTweak is disabled. Enable it in chrome://extensions.");
		if (!existing.path || relative(path, existing.path)) throw Error("YouTweak is already installed from another location.");
		return;
	}
	const { id } = await send("Extensions.loadUnpacked", { path });
	if (id !== extensionId) throw Error("Unexpected YouTweak extension ID");
	console.log(`[Chrome] Loaded ${outDir} via CDP`);
}

async function chromeSession(chrome: ChildProcess, port: number, run: (send: Send, signal: AbortSignal) => Promise<void>) {
	const signal = AbortSignal.timeout(10000);
	const url = `http://127.0.0.1:${port}/json/version`;
	let response;
	while (!response) {
		if (!chrome.pid || chrome.exitCode !== null || chrome.signalCode) throw Error("Chrome exited or reused another process");
		try {
			response = await fetch(url, { signal, redirect: "error" });
		} catch (error) {
			if ((error as { cause?: NodeJS.ErrnoException }).cause?.code !== "ECONNREFUSED") throw error;
			await sleep(150, undefined, { signal });
		}
	}
	const endpoint = new URL((await response.json()).webSocketDebuggerUrl);
	if (endpoint.protocol !== "ws:" || endpoint.host !== `127.0.0.1:${port}`) throw Error("Unexpected Chrome debug endpoint");
	const socket = new WebSocket(endpoint);
	let id = 0;
	async function send(method: string, params = {}) {
		socket.send(JSON.stringify({ id: ++id, method, params }));
		for (;;) {
			const [event] = await once(socket, "message", { signal });
			const message = JSON.parse(event.data);
			if (message.id !== id) continue;
			if (message.error) throw Error(`${method}: ${message.error.message}`);
			return message.result;
		}
	}
	try {
		await once(socket, "open", { signal });
		// A pre-existing browser can own the requested port. Never install or close in it.
		const { processInfo } = await send("SystemInfo.getProcessInfo");
		if (!processInfo.some((p: { type: string; id: number }) => p.type === "browser" && p.id === chrome.pid))
			throw Error(`Chrome on port ${port} does not belong to this launcher`);
		await run(send, signal);
	} finally {
		socket.close();
	}
}

export async function openChrome(port: number, profile: string, outDir: string, startUrl: string) {
	const chromePath =
		process.env.CHROME_PATH ||
		[process.env.ProgramFiles, process.env.LOCALAPPDATA, process.env["ProgramFiles(x86)"]]
			.flatMap((root) => (root ? [resolve(root, "Google/Chrome/Application/chrome.exe")] : []))
			.find((path) => existsSync(path));
	if (!chromePath || !existsSync(chromePath)) throw Error("Chrome not found. Set CHROME_PATH in .env.");
	const userData = resolve(process.env.CHROME_USER_DATA_DIR || process.env.CHROME_PROFILE || ".profile/chrome");

	// Keep fixed-port CDP. Pipe mode interferes with YouTube subtitles in this profile.
	const chrome = spawn(
		chromePath,
		[`--user-data-dir=${userData}`, `--profile-directory=${profile}`, `--remote-debugging-port=${port}`, "--no-first-run", startUrl],
		{ detached: true, stdio: "ignore" },
	);
	await once(chrome, "spawn");
	console.log(`[Chrome] ${profile} :${port}`);
	try {
		await chromeSession(chrome, port, (send) => ensureChromeExtension(send, outDir));
	} catch (error) {
		console.warn("[Chrome]", error instanceof Error ? error.message : error);
		console.log(`If needed, load ${outDir} as an unpacked extension in chrome://extensions.`);
	}
	return async () => {
		if (chrome.exitCode !== null || chrome.signalCode || !chrome.pid) return;
		await chromeSession(chrome, port, async (send, signal) => {
			await Promise.all([once(chrome, "exit", { signal }), send("Browser.close")]);
		});
	};
}
