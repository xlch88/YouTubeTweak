import { type ChildProcess, fork } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { existsSync, watchFile } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { devOptions } from "./devOptions";
import { runningChrome } from "./devStatus";
import type { DevServerInfo } from "./devProtocol";
import { openChrome } from "./startChrome";
import { openFirefox } from "./startFirefox";
import { extensionTarget } from "./manifest";

const VIDEO_URL = "https://www.youtube.com/watch?v=zczjerfFrSI";

process.chdir(resolve(import.meta.dirname, ".."));
if (existsSync(".env")) process.loadEnvFile();
const options = devOptions(process.argv.slice(2));
const { browser, managed, port, profile } = options;
const { outDir } = extensionTarget(browser, true);

let child: ChildProcess | undefined;
let retry: (() => void) | undefined;
let restart = false;
let quitting = false;
let closeBrowser: (() => Promise<void>) | undefined;
let runner: { exit(): Promise<void> } | undefined;
let opening: Promise<void> | undefined;
let launched = false;
let listening = false;
let vitePort = options.vitePort;

// Retain the optional web-ext launcher for Chromium and named Firefox profiles.
let launcher: string | undefined;
if (!managed && (browser === "chrome" || (browser === "firefox" && process.env.FIREFOX_PROFILE))) {
	try {
		launcher = import.meta.resolve("web-ext");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ERR_MODULE_NOT_FOUND") throw error;
	}
}

async function open() {
	if (child?.connected) child.send("opening");
	if (managed) {
		await closeBrowser?.();
		if ((await runningChrome())?.port === port) throw Error(`Chrome --port ${port} conflicts with Vite`);
		if (!quitting) closeBrowser = await openChrome(port, profile, outDir, VIDEO_URL);
		return;
	}
	if (browser === "firefox" && !launcher) {
		await openFirefox(outDir, VIDEO_URL, (owned) => {
			runner = owned;
		});
		return;
	}
	if (!launcher) return console.log("Load", outDir, "as a temporary or unpacked extension.");
	const { default: webExt } = await import(launcher);
	await runner?.exit();
	runner = await webExt.cmd.run(
		{
			target: browser === "firefox" ? "firefox-desktop" : "chromium",
			sourceDir: resolve(outDir),
			startUrl: [VIDEO_URL],
			firefoxProfile: process.env.FIREFOX_PROFILE,
			chromiumProfile: process.env.CHROME_PROFILE,
			keepProfileChanges: true,
			noReload: true,
			noInput: true,
		},
		{ shouldExitProgram: false },
	);
}

function launchBrowser() {
	if (opening || quitting) return;
	if (!listening) return console.warn("[Vite] Wait for the build to finish.");
	opening = open()
		.catch((error) => {
			console.warn(`[${browser}]`, error instanceof Error ? error.message : error);
			if (browser === "firefox") console.log(`Set FIREFOX_PATH or load ${outDir}/manifest.json in about:debugging.`);
		})
		.finally(() => {
			opening = undefined;
		});
}

async function quit() {
	if (quitting) return;
	quitting = true;
	try {
		await opening;
		await closeBrowser?.();
		await runner?.exit();
	} catch (error) {
		console.warn(`[${browser}]`, error);
	} finally {
		child?.kill();
		process.exit();
	}
}

function restartVite() {
	if (quitting) return;
	if (retry) retry();
	else if (child) {
		restart = true;
		listening = false;
		child.kill();
	} else if (managed) console.warn("[Vite] Restart Vite in the terminal that started it.");
}

process.on("SIGINT", quit);
process.on("SIGTERM", quit);
process.on("SIGHUP", quit);
const help = managed
	? "  h  Help    r  Restart Vite    b  Reopen Chrome    q  Quit    c  Clear"
	: "  o  Open browser    r  Reload extension    q  Quit    c  Clear";
if (process.stdin.isTTY) {
	createInterface({ input: process.stdin }).on("line", async (line) => {
		if (quitting) return;
		const command = line.trim().toLowerCase();
		if (command === "q") return quit();
		if (command === "h") console.log(help);
		if (command === "c") console.clear();
		if (command === "r") {
			if (managed) restartVite();
			else if (child?.connected) child.send("reload");
		}
		if (command === (managed ? "b" : "o")) {
			if (managed && !(await runningChrome())) return console.warn("[Vite] Wait for the build to finish.");
			launchBrowser();
		}
	});
}

// Reload build modules in a fresh Node process without closing the browser or losing ownership.
let reloadTimer: ReturnType<typeof setTimeout>;
for (const file of [
	"build/dev.ts",
	"build/devProtocol.ts",
	"build/bundle.ts",
	"build/branding.ts",
	"build/manifest.ts",
	"build/extension.ts",
	"build/injectMessages.ts",
	"modules/i18n-check.ts",
	"modules/i18n-locales.ts",
	"package.json",
]) {
	watchFile(file, { interval: 350, persistent: false }, () => {
		if (!child && !retry) return;
		clearTimeout(reloadTimer);
		reloadTimer = setTimeout(() => {
			console.log("[Vite]", file, "changed, restarting…");
			restartVite();
		}, 150);
	});
}

function ready(server: DevServerInfo) {
	listening = true;
	vitePort = String(server.port);
	if (launched) return;
	launched = true;
	if (process.stdin.isTTY) console.log(help);
	if (!options.noOpen) launchBrowser();
}

while (!quitting) {
	const server = managed && (await runningChrome());
	if (server) {
		console.log(`[Vite] Reusing ${server.origin}. Logs remain in the terminal that started Vite.`);
		ready(server);
		do {
			await sleep(3000);
		} while (await runningChrome());
	} else {
		child = fork(resolve("build/dev.ts"), [browser], {
			execArgv: ["--import", "tsx"],
			env: { ...process.env, YTT_DEV_PORT: vitePort, YTT_DEV_HOST: options.host },
			stdio: ["ignore", "inherit", "inherit", "ipc"],
		});
		child.once("message", (message: DevServerInfo) => {
			if (message.project === "youtweak" && message.browser === browser && !restart) ready(message);
		});
		const [code] = await once(child, "exit");
		child = undefined;
		listening = false;
		if (restart) {
			restart = false;
			continue;
		}
		if (!managed && !launched) process.exit(code || 1);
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
