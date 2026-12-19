import { type ChildProcess, fork, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import type { Readable, Writable } from "node:stream";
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

	const chrome = spawn(
		chromePath,
		[
			`--user-data-dir=${userData}`,
			`--profile-directory=${profile}`,
			`--remote-debugging-port=${port}`,
			"--remote-debugging-pipe",
			"--enable-unsafe-extension-debugging",
			"about:blank",
		],
		// Keep console Ctrl+C from reaching Chrome before Browser.close.
		{ detached: true, stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
	);
	const input = chrome.stdio[3] as Writable;
	const output = chrome.stdio[4] as Readable;
	output.setEncoding("utf8");

	// Chrome reads NUL-delimited CDP messages on fd 3 and replies on fd 4.
	let id = 0;
	let buffer = "";
	async function send(method: string, params: object, sessionId?: string) {
		input.write(JSON.stringify({ id: ++id, method, params, sessionId }) + "\0");
		for await (const chunk of output.iterator({ destroyOnReturn: false })) {
			buffer += chunk;
			let end;
			while ((end = buffer.indexOf("\0")) >= 0) {
				const message = JSON.parse(buffer.slice(0, end));
				buffer = buffer.slice(end + 1);
				if (message.id !== id) continue;
				if (message.error) throw Error(`${method}: ${message.error.message}`);
				return message.result;
			}
		}
		throw Error(`Chrome pipe closed. Close the Chrome instance using ${userData} before restarting.`);
	}

	const timeout = setTimeout(() => output.destroy(Error("Chrome startup timed out")), 30000);
	input.on("error", (error) => output.destroy(error));
	const exited = new Promise<void>((resolve) => {
		chrome.once("exit", () => {
			input.destroy();
			output.destroy();
			resolve();
		});
		chrome.once("error", () => resolve());
	});
	let closing = false;
	closeBrowser = () => {
		if (!closing && chrome.exitCode === null && !chrome.signalCode && input.writable) {
			closing = true;
			clearTimeout(timeout);
			input.write(JSON.stringify({ id: 0, method: "Browser.close" }) + "\0");
		}
		return exited;
	};
	try {
		await once(chrome, "spawn");
		const extension = await send("Extensions.loadUnpacked", { path: resolve(".output/chrome-mv3-dev") });
		console.log(`[Chrome] ${profile} :${port} — ${extension.id}`);
		// Reuse Chrome's startup tab after the extension is ready.
		for (let attempt = 0; ; attempt++) {
			const { targetInfos } = await send("Target.getTargets", {});
			const tab = targetInfos.find((t: { type: string; url: string }) => t.type === "page" && t.url === "about:blank");
			if (tab) {
				const { sessionId } = await send("Target.attachToTarget", { targetId: tab.targetId, flatten: true });
				await send("Page.navigate", { url: VIDEO_URL }, sessionId);
				await send("Target.detachFromTarget", { sessionId });
				await send("Target.activateTarget", { targetId: tab.targetId });
				break;
			}
			if (attempt === 20) {
				await send("Target.createTarget", { url: VIDEO_URL });
				break;
			}
			await sleep(100);
		}
		output.resume();
	} catch (error) {
		await closeBrowser();
		throw error;
	} finally {
		clearTimeout(timeout);
	}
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
	await closeBrowser?.();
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
