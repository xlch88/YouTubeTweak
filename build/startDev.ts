import { type ChildProcess, fork } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { openChrome } from "./startChrome";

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

async function running() {
	try {
		const server = JSON.parse(readFileSync(".output/chrome-dev.json", "utf8"));
		process.kill(server.pid, 0);
		if (server.origin !== "http://localhost:" + server.port) return;
		const status = await fetch(server.origin + "/__youtweak_ready", { signal: AbortSignal.timeout(1500) });
		await status.body?.cancel();
		if (status.ok && status.headers.get("X-YouTweak-Pid") === String(server.pid)) return server;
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
		if ((await running())?.port === +port) throw Error(`Chrome --port ${port} conflicts with Vite`);
		if (!quitting) closeBrowser = await openChrome(+port, profile, ".output/chrome-mv3-dev", VIDEO_URL);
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
	createInterface({ input: process.stdin }).on("line", async (line) => {
		if (quitting) return;
		switch (line.trim().toLowerCase()) {
			case "h":
				console.log(`
  h + Enter  Show help
  r + Enter  Restart Vite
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
					console.warn("[Vite] Restart Vite in the terminal that started it.");
				}
				break;
			case "b":
				if (await running()) void launchBrowser();
				else console.warn("[Chrome] Wait for Vite to finish building.");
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

let vitePort = process.env.YTT_DEV_PORT;
function ready(listeningPort: number) {
	// The running extension reconnects to this port on a Vite restart.
	vitePort = String(listeningPort);
	if (process.stdin.isTTY) console.log("\n  ➜  Press h + Enter to show help\n");
	if (!closeBrowser) void launchBrowser();
}

while (!quitting) {
	const server = await running();
	if (server) {
		console.log(`[Vite] Reusing ${server.origin}. Logs remain in the terminal that started Vite.`);
		ready(server.port);
		do {
			await sleep(3000);
		} while (await running());
	} else {
		child = fork(resolve("build/dev.ts"), ["chrome"], {
			execArgv: ["--import", "tsx"],
			env: { ...process.env, YTT_DEV_CHILD: "1", YTT_DEV_PORT: vitePort },
			stdio: ["ignore", "inherit", "inherit", "ipc"],
		});
		child.once("message", (listeningPort) => {
			if (typeof listeningPort === "number" && !restart) ready(listeningPort);
		});
		await once(child, "exit");
		child = undefined;
		if (restart) {
			restart = false;
			continue;
		}
	}
	if (quitting) break;
	console.warn("[Vite] Server exited. Retrying in 3s...");
	await new Promise<void>((done) => {
		const timer = setTimeout(done, 3000);
		retry = () => {
			clearTimeout(timer);
			done();
		};
	});
	retry = undefined;
}
