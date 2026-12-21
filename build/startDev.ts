import { type ChildProcess, fork, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { config } from "dotenv";

const VIDEO_URL = "https://www.youtube.com/watch?v=zczjerfFrSI";

process.chdir(resolve(import.meta.dirname, ".."));
config({ quiet: true });
const {
	values: { port, profile },
} = parseArgs({
	options: {
		port: { type: "string", default: "9336" },
		profile: { type: "string", default: process.env.CHROME_PROFILE_DIRECTORY || "Profile 3" },
	},
});
if (!/^\d+$/.test(port) || +port < 1 || +port > 65535) throw Error("Invalid Chrome --port");
if (!/^Profile \d+$/.test(profile)) throw Error('Expected --profile "Profile 3"');

async function openChrome() {
	if (running()?.port === +port) throw Error(`Chrome --port ${port} conflicts with WXT`);
	const chromePath =
		process.env.CHROME_PATH ||
		[process.env.ProgramFiles, process.env.LOCALAPPDATA, process.env["ProgramFiles(x86)"]]
			.flatMap((root) => (root ? [resolve(root, "Google/Chrome/Application/chrome.exe")] : []))
			.find((path) => existsSync(path));
	if (!chromePath || !existsSync(chromePath)) throw Error("Chrome not found. Set CHROME_PATH in .env.");
	const userData = resolve(process.env.CHROME_USER_DATA_DIR || process.env.CHROME_PROFILE || ".profile/chrome");

	// Keep port-only CDP and load the unpacked extension manually in this profile.
	// With --remote-debugging-pipe and --enable-unsafe-extension-debugging, YouTube returned
	// empty HTTP 200 responses for /api/timedtext. Removing both restored subtitles.
	const chrome = spawn(
		chromePath,
		[`--user-data-dir=${userData}`, `--profile-directory=${profile}`, `--remote-debugging-port=${port}`, VIDEO_URL],
		{ detached: true, stdio: "ignore" },
	);
	closeBrowser = async () => {
		if (chrome.exitCode !== null || chrome.signalCode || !chrome.pid) return;
		const signal = AbortSignal.timeout(5000);
		const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal });
		const { webSocketDebuggerUrl } = await response.json();
		const socket = new WebSocket(webSocketDebuggerUrl);
		try {
			await once(socket, "open", { signal });
			// A pre-existing Chrome may own the port. Only close our own process.
			socket.send(JSON.stringify({ id: 1, method: "SystemInfo.getProcessInfo" }));
			for (;;) {
				const [event] = await once(socket, "message", { signal });
				const message = JSON.parse(event.data);
				if (message.id !== 1) continue;
				if (!message.result?.processInfo?.some((p: { type: string; id: number }) => p.type === "browser" && p.id === chrome.pid))
					throw Error(`Chrome on port ${port} does not belong to this launcher`);
				break;
			}
			socket.send(JSON.stringify({ id: 2, method: "Browser.close" }));
			await once(chrome, "exit", { signal });
		} finally {
			socket.close();
		}
	};
	await once(chrome, "spawn");
	console.log(`[Chrome] ${profile} :${port} — enable .output/chrome-mv3-dev in chrome://extensions on first use`);
}

function running() {
	try {
		const server = JSON.parse(readFileSync(".wxt/chrome-dev.json", "utf8"));
		process.kill(server.pid, 0);
		return server;
	} catch {
		return undefined;
	}
}

let child: ChildProcess | undefined;
let retry: (() => void) | undefined;
let restart = false;
let opening = false;
let quitting = false;
let closeBrowser: (() => Promise<void>) | undefined;

async function launchBrowser() {
	if (opening || quitting) return;
	opening = true;
	try {
		await closeBrowser?.();
		if (!quitting) await openChrome();
	} catch (error) {
		if (!quitting) console.error("[Chrome]", error);
	} finally {
		opening = false;
	}
}

async function quit() {
	if (quitting) return;
	quitting = true;
	if (closeBrowser) console.log("[Chrome] Closing the development browser…");
	await closeBrowser?.().catch((error) => console.warn("[Chrome]", error));
	child?.kill();
	process.exit();
}

process.on("SIGINT", quit);
process.on("SIGTERM", quit);
process.on("SIGHUP", quit);
if (process.stdin.isTTY) {
	createInterface({ input: process.stdin }).on("line", (line) => {
		if (quitting) return;
		switch (line.trim().toLowerCase()) {
			case "h":
				console.log(`
  h + Enter  Show help
  r + Enter  Restart WXT
  b + Enter  Reopen Chrome
  q + Enter  Quit
  c + Enter  Clear the console
`);
				break;
			case "r":
				if (retry) {
					retry();
				} else if (child) {
					restart = true;
					child.kill();
				} else {
					console.warn("[WXT] Restart WXT in the terminal that started it.");
				}
				break;
			case "b":
				if (running()) void launchBrowser();
				else console.warn("[Chrome] Wait for WXT to finish building.");
				break;
			case "q":
				quit();
				break;
			case "c":
				console.clear();
				break;
		}
	});
}

function ready() {
	if (process.stdin.isTTY) console.log("\n  ➜  Press h + Enter to show help\n");
	if (!closeBrowser) void launchBrowser();
}

while (!quitting) {
	const server = running();
	if (server) {
		console.log(`[WXT] Reusing ${server.origin}. Logs remain in the terminal that started WXT.`);
		ready();
		do {
			await sleep(3000);
		} while (running());
	} else {
		child = fork(resolve("node_modules/wxt/bin/wxt.mjs"), [], {
			execArgv: [],
			env: { ...process.env, YTT_WXT_CHILD: "1" },
			stdio: ["ignore", "inherit", "inherit", "ipc"],
		});
		child.once("message", (message) => {
			if (message === "ready" && !restart) ready();
		});
		await once(child, "exit");
		child = undefined;
		if (restart) {
			restart = false;
			continue;
		}
	}
	if (quitting) break;
	console.warn("[WXT] Server exited. Retrying in 3s...");
	await new Promise<void>((done) => {
		const timer = setTimeout(done, 3000);
		retry = () => {
			clearTimeout(timer);
			done();
		};
	});
	retry = undefined;
}
