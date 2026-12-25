import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createConnection, type Socket } from "node:net";
import { resolve } from "node:path";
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
const prefs = `user_pref("devtools.chrome.enabled", true);
user_pref("devtools.debugger.remote-enabled", true);
user_pref("devtools.debugger.force-local", true);
user_pref("devtools.debugger.prompt-connection", false);
user_pref("youtweak.dev.profile", ${JSON.stringify(profile)});
`;

export async function openFirefox(outDir: string, startUrl: string, onLaunch: (runner: { exit(): Promise<void> }) => void) {
	const port = Number(process.env.FIREFOX_DEBUG_PORT || 9337);
	if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid FIREFOX_DEBUG_PORT");
	let firefox: ChildProcess | undefined;
	const timeout = AbortSignal.timeout(15000);
	async function exit() {
		if (!firefox?.pid) return;
		if (process.platform === "win32") {
			// The Windows launcher can exit after handing the profile to a child process.
			execFileSync(
				"powershell.exe",
				[
					"-NoProfile",
					"-NonInteractive",
					"-Command",
					`
					$browser = Get-CimInstance Win32_Process -Filter "Name='firefox.exe' AND (ProcessId=${firefox.pid} OR ParentProcessId=${firefox.pid})" |
						Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:YTT_FIREFOX_PROFILE) -and $_.CommandLine.Contains('--start-debugger-server ${port} ') }
					if (@($browser).Count -eq 1) {
						$process = Get-Process -Id $browser.ProcessId
						if (!$process.CloseMainWindow() -or !$process.WaitForExit(8000)) { Write-Warning 'Firefox did not close' }
					}
				`,
				],
				{ windowsHide: true, env: { ...process.env, YTT_FIREFOX_PROFILE: profile } },
			);
		} else if (firefox.exitCode === null && !firefox.signalCode) {
			const closed = once(firefox, "exit", { signal: AbortSignal.timeout(10000) });
			firefox.kill("SIGTERM");
			await closed;
		}
	}
	for (;;) {
		const socket = createConnection({ host: "127.0.0.1", port });
		try {
			await once(socket, "connect", { signal: timeout });
		} catch (error) {
			socket.destroy();
			if ((error as NodeJS.ErrnoException).code !== "ECONNREFUSED") throw error;
			if (!firefox) {
				mkdirSync(profile, { recursive: true });
				const file = resolve(profile, "user.js");
				if (!existsSync(file) || !readFileSync(file, "utf8").includes(prefs)) appendFileSync(file, "\n" + prefs);
				firefox = spawn(
					firefoxPath(),
					["-no-remote", "-profile", profile, "--start-debugger-server", String(port), "about:blank"],
					{
						detached: true,
						stdio: "ignore",
					},
				);
				// Keep ownership even when the subsequent RDP handshake or installation fails.
				onLaunch({ exit });
				await once(firefox, "spawn");
				firefox.unref();
			}
			await sleep(150, undefined, { signal: timeout });
			continue;
		}
		try {
			socket.setTimeout(2500, () =>
				socket.destroy(Error(`No Firefox RDP response on port ${port}. Close any old BiDi instance first.`)),
			);
			const packets = readPackets(socket);
			async function receive(actor: string) {
				for (;;) {
					const { value, done } = await packets.next();
					if (done) throw Error("Firefox RDP disconnected");
					if (value.from !== actor || (value.type && !value.error)) continue;
					if (value.error) throw Error(value.message || value.error);
					return value;
				}
			}
			async function call(to: string, type: string, params = {}) {
				const data = JSON.stringify({ to, type, ...params });
				socket.write(Buffer.byteLength(data) + ":" + data);
				return receive(to);
			}
			await receive("root");
			const { preferenceActor, addonsActor } = await call("root", "getRoot");
			if (
				!preferenceActor ||
				!addonsActor ||
				(await call(preferenceActor, "getCharPref", { value: "youtweak.dev.profile" })).value !== profile
			)
				throw Error(`Port ${port} belongs to a different Firefox profile`);
			socket.setTimeout(15000);
			await call(addonsActor, "installTemporaryAddon", { addonPath: resolve(outDir) });
			const { tabs } = await call("root", "listTabs");
			const blank = tabs.find((tab: { url: string }) => tab.url === "about:blank");
			if (blank && !tabs.some((tab: { url: string }) => tab.url.startsWith("https://www.youtube.com/")))
				await call(blank.actor, "navigateTo", { url: startUrl, waitForLoad: false });
			console.log(`[Firefox] Loaded ${outDir} via Firefox RDP on 127.0.0.1:${port}`);
			return;
		} finally {
			socket.destroy();
		}
	}
}

// RDP prefixes each JSON packet with its UTF-8 byte count. TCP reads can split or combine packets.
async function* readPackets(socket: Socket) {
	let buffer = Buffer.alloc(0);
	for await (const chunk of socket) {
		buffer = Buffer.concat([buffer, chunk]);
		for (;;) {
			const colon = buffer.indexOf(":");
			if (colon < 0) {
				if (buffer.length > 9) throw Error("Invalid Firefox RDP header");
				break;
			}
			const length = Number(buffer.toString("ascii", 0, colon));
			if (!Number.isSafeInteger(length) || length < 1 || length > 16 * 1024 * 1024) throw Error("Invalid Firefox RDP packet length");
			const end = colon + 1 + length;
			if (buffer.length < end) break;
			yield JSON.parse(buffer.toString("utf8", colon + 1, end));
			buffer = buffer.subarray(end);
		}
	}
}
