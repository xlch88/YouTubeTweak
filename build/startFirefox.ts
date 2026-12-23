import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync } from "node:fs";
import { createConnection } from "node:net";
import { relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

function firefoxPath() {
	if (process.env.FIREFOX_PATH) return process.env.FIREFOX_PATH;
	if (process.platform === "darwin") return "/Applications/Firefox.app/Contents/MacOS/firefox";
	if (process.platform === "win32") {
		// App Paths also covers installations outside Program Files.
		for (const hive of ["HKCU", "HKLM"]) {
			try {
				const key = hive + "\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\firefox.exe";
				const result = execFileSync("reg.exe", ["query", key, "/ve"], {
					encoding: "utf8",
					windowsHide: true,
					stdio: ["ignore", "pipe", "ignore"],
				});
				const path = result.match(/REG_SZ\s+"?(.+?\.exe)"?\s*$/i)?.[1];
				if (path && existsSync(path)) return path;
			} catch {}
		}
		for (const dir of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]) {
			if (dir && existsSync(resolve(dir, "Mozilla Firefox/firefox.exe"))) return resolve(dir, "Mozilla Firefox/firefox.exe");
		}
	}
	return "firefox";
}

const profile = resolve(".profile/firefox-bidi");

export async function openFirefox(outDir: string, startUrl: string) {
	const port = Number(process.env.FIREFOX_DEBUG_PORT || 9337);
	if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid FIREFOX_DEBUG_PORT");
	let launched = false;
	const timeout = AbortSignal.timeout(15000);
	for (;;) {
		const probe = createConnection({ host: "127.0.0.1", port });
		try {
			await once(probe, "connect", { signal: timeout });
			break;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ECONNREFUSED") throw error;
			if (!launched) {
				mkdirSync(profile, { recursive: true });
				const firefox = spawn(
					firefoxPath(),
					["-no-remote", "-profile", profile, "--remote-debugging-port", String(port), "about:blank"],
					{
						detached: true,
						stdio: "ignore",
					},
				);
				await once(firefox, "spawn");
				firefox.unref();
				launched = true;
			}
			await sleep(150, undefined, { signal: timeout });
		} finally {
			probe.destroy();
		}
	}

	const pid = await firefoxSession(port, async (send) => {
		await send("webExtension.install", { extensionData: { type: "path", path: resolve(outDir) } });
		const { contexts } = await send<{ contexts: { context: string; url: string }[] }>("browsingContext.getTree", { maxDepth: 0 });
		if (contexts.some((tab) => tab.url.startsWith("https://www.youtube.com/"))) return;
		const blank = launched && contexts.find((tab) => tab.url === "about:blank");
		const { context } = blank || (await send<{ context: string }>("browsingContext.create", { type: "tab" }));
		await send("browsingContext.navigate", { context, url: startUrl, wait: "none" });
		await send("browsingContext.activate", { context });
	});
	console.log(`[Firefox] Loaded ${outDir} via WebDriver BiDi on ws://127.0.0.1:${port}/session`);
	if (!launched) return;
	return {
		async exit() {
			await firefoxSession(port, async (send, currentPid) => {
				if (currentPid === pid) await send("browser.close");
			}).catch((error) => console.warn("[Firefox]", error.message));
		},
	};
}

type Send = <T = void>(method: string, params?: object) => Promise<T>;

async function firefoxSession(port: number, run: (send: Send, pid: number) => Promise<void>): Promise<number> {
	const socket = new WebSocket(`ws://127.0.0.1:${port}/session`);
	const disconnected = new AbortController();
	socket.onclose = socket.onerror = () => disconnected.abort(Error(`Firefox disconnected on port ${port}`));
	let id = 0;
	let closing = false;
	async function send(method: string, params = {}) {
		const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(10000)]);
		socket.send(JSON.stringify({ id: ++id, method, params }));
		for (;;) {
			const [event] = await once(socket, "message", { signal });
			const response = JSON.parse(event.data);
			if (response.id !== id) continue;
			if (response.type === "error") throw Error(`${method}: ${response.message}`);
			if (method === "browser.close") closing = true;
			return response.result;
		}
	}
	try {
		await once(socket, "open", { signal: AbortSignal.any([disconnected.signal, AbortSignal.timeout(5000)]) });
		const { capabilities } = await send("session.new", { capabilities: { alwaysMatch: { browserName: "firefox" } } });
		try {
			if (!capabilities["moz:profile"] || relative(profile, capabilities["moz:profile"]))
				throw Error(`Port ${port} belongs to a different Firefox profile`);
			const pid = capabilities["moz:processID"];
			if (!Number.isInteger(pid) || pid <= 0) throw Error("Missing Firefox process ID");
			await run(send, pid);
			return pid;
		} finally {
			// Release Firefox's single BiDi session so a debugger can attach immediately.
			if (!closing && socket.readyState === WebSocket.OPEN) await send("session.end");
		}
	} finally {
		socket.close();
	}
}
