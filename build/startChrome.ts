import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { resolve, relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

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

export async function ownsChromeProcess(
	chrome: Pick<ChildProcess, "pid" | "spawnfile" | "exitCode" | "signalCode">,
	port: number,
	pid: number,
	expectedPid?: number,
) {
	if (!chrome.pid || chrome.signalCode || !Number.isSafeInteger(pid) || pid <= 0) return false;
	if (expectedPid !== undefined && pid !== expectedPid) return false;
	if (pid === chrome.pid) return chrome.exitCode === null;
	// An elevated Windows launcher can hand the browser off to a non-elevated child.
	if (process.platform !== "win32" || (chrome.exitCode !== null && chrome.exitCode !== 0) || !Number.isSafeInteger(port)) return false;
	const { stdout } = await promisify(execFile)(
		"powershell.exe",
		[
			"-NoProfile",
			"-NonInteractive",
			"-Command",
			`
			(Get-CimInstance Win32_Process -Filter "ProcessId=${pid} AND ParentProcessId=${chrome.pid}" | Where-Object {
				$_.ExecutablePath -eq $env:YTT_CHROME_EXE -and $_.CommandLine -notmatch ' --type=' -and
				$_.CommandLine -match '(?:^| )--remote-debugging-port=${port}(?: |$)'
			}).ProcessId
			`,
		],
		{ windowsHide: true, timeout: 5000, encoding: "utf8", env: { ...process.env, YTT_CHROME_EXE: resolve(chrome.spawnfile) } },
	);
	return Number(stdout.trim()) === pid;
}

async function chromeSession(
	chrome: ChildProcess,
	port: number,
	run: (send: Send, signal: AbortSignal, pid: number) => Promise<void>,
	expectedPid?: number,
) {
	const signal = AbortSignal.timeout(10000);
	const url = `http://127.0.0.1:${port}/json/version`;
	let response;
	while (!response) {
		if (!chrome.pid || chrome.signalCode || (chrome.exitCode !== null && (process.platform !== "win32" || chrome.exitCode !== 0)))
			throw Error("Chrome exited or reused another process");
		try {
			response = await fetch(url, { signal, redirect: "error" });
		} catch (error) {
			if ((error as { cause?: NodeJS.ErrnoException }).cause?.code !== "ECONNREFUSED") throw error;
			if (expectedPid) return; // The user already closed the browser.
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
		const pid = processInfo.find((p: { type: string }) => p.type === "browser")?.id;
		if (!(await ownsChromeProcess(chrome, port, pid, expectedPid)))
			throw Error(`Chrome on port ${port} does not belong to this launcher`);
		await run(send, signal, pid);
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
	let browserPid: number | undefined;
	try {
		await chromeSession(chrome, port, (send, _signal, pid) => {
			browserPid = pid;
			return ensureChromeExtension(send, outDir);
		});
	} catch (error) {
		console.warn("[Chrome]", error instanceof Error ? error.message : error);
		console.log(`If needed, load ${outDir} as an unpacked extension in chrome://extensions.`);
	}
	return async () => {
		if (!browserPid || (browserPid === chrome.pid && chrome.exitCode !== null)) return;
		await chromeSession(
			chrome,
			port,
			async (send, signal, pid) => {
				if (pid === chrome.pid) {
					await Promise.all([once(chrome, "exit", { signal }), send("Browser.close")]);
					return;
				}
				await send("Browser.close");
				// Signal zero checks for exit without sending a signal to the browser.
				for (;;) {
					try {
						process.kill(pid, 0);
					} catch (error) {
						if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
						throw error;
					}
					await sleep(100, undefined, { signal });
				}
			},
			browserPid,
		);
	};
}
