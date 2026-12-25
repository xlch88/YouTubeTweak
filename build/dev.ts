import { config } from "dotenv";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { TabRefresh, type DevServerInfo } from "./devProtocol";
import { createServer, normalizePath } from "vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { bundle, getBuildInfo, scripts, viteConfig, type Script } from "./bundle";
import { writeAssets } from "./extension";
import { extensionTarget, devScripts } from "./manifest";
import { fillMissingTranslations } from "../modules/i18n-check";

config({ quiet: true });
process.env.NODE_ENV = "development";
const browser = process.argv[2];
if (browser !== "chrome" && browser !== "firefox" && browser !== "safari") throw Error("Expected chrome, firefox or safari");
process.once("disconnect", () => process.exit());

const target = extensionTarget(browser, true);
const { outDir, mv3 } = target;
const https = browser === "safari" || process.env.LOCAL_DEV_HTTPS === "1";
const bind = process.env.YTT_DEV_HOST || (https ? "0.0.0.0" : "localhost");
// Wildcard addresses bind the listener but the extension needs a reachable URL.
let host = bind;
if (https) host = process.env.LOCAL_DEV_DOMAIN || "192.168.233.245.local-dev.yttweak.com";
else if (bind === "0.0.0.0") host = "127.0.0.1";
else if (bind === "::") host = "[::1]";
else if (bind.includes(":")) host = `[${bind}]`;
const cert = process.env.LOCAL_DEV_CERT_BASE || "build/local-dev.yttweak.com";
if (https && (!existsSync(cert + ".pem") || !existsSync(cert + ".key")))
	throw Error("Run npm run cert:local-dev before npm run dev:safari.");
const info = getBuildInfo();
const entries = Object.keys(scripts) as Script[];
const popup = "src/entrypoints/popup/index.html";
const dependencies = new Map<Script, Set<string>>();
fillMissingTranslations();
const server = await createServer({
	...viteConfig(target, info),
	cacheDir: `node_modules/.vite/${browser}`,
	appType: "custom",
	plugins: [
		vue(),
		vueDevTools({ launchEditor: "vscode", appendTo: "/src/entrypoints/popup/main.ts" }),
		{
			name: "dev-browser-import",
			transform(code, id) {
				if (/\/src\/.*\.(vue|ts)$/.test(id) && !id.endsWith("/src/browser.ts") && /\bbrowser\??\./.test(code)) {
					return 'import { browser } from "/src/browser.ts";\n' + code;
				}
			},
		},
	],
	optimizeDeps: { entries: [popup] },
	server: {
		port: Number(process.env.YTT_DEV_PORT || 3000),
		host: bind,
		allowedHosts: [host],
		...(https && {
			https: { key: readFileSync(cert + ".key"), cert: readFileSync(cert + ".pem") },
			hmr: { protocol: "wss", host },
		}),
		cors: { origin: [/^safari-web-extension:\/\//, /^chrome-extension:\/\//, /^moz-extension:\/\//] },
		fs: {
			allow: [resolve("src"), resolve("node_modules"), resolve("build/injectMessages.ts"), resolve("changelog.json")],
			deny: [".env", ".env.*", "**/*.{crt,pem,key,p8,p12}", "**/.git/**", "**/.secret/**", "**/.profile/**", "**/.output/**"],
		},
		watch: {
			ignored: (file) => {
				const path = normalizePath(relative(process.cwd(), file));
				return path !== "." && path !== "build" && !/^(src|build\/dev)(\/|$)/.test(path);
			},
		},
	},
});

let origin: string;
let ready = false;
let status: DevServerInfo;
const refresh = new TabRefresh();
server.middlewares.use("/__youtweak_ready", (_req, res) => {
	res.statusCode = ready ? 200 : 503;
	res.setHeader("Cache-Control", "no-store");
	res.setHeader("Content-Type", "application/json");
	res.setHeader("X-YouTweak-Pid", process.pid);
	res.end(ready ? JSON.stringify(status) : "{}");
});
server.ws.on("youtweak:ready", (data, client) => {
	if (refresh.claim(data?.incognito === true)) client.send("youtweak:change", { kind: "tabs" });
});
process.on("message", (message) => {
	if (message !== "reload" && message !== "opening") return;
	refresh.reset();
	if (message === "reload") server.ws.send("youtweak:change", { kind: "extension" });
});

async function writePopup() {
	const html = await server.transformIndexHtml("/" + popup, readFileSync(popup, "utf8"));
	writeFileSync(
		outDir + "/popup.html",
		html.replace(/(src|href)="([^"]+)"/g, (_, attr, url) => `${attr}="${new URL(url, origin + "/" + popup)}"`),
	);
}

async function rebuild(names: Script[]) {
	const options = viteConfig(target, info);
	options.define = {
		...options.define,
		__DEV_SOCKET__: JSON.stringify(`${origin.replace(/^http/, "ws")}/?token=${server.config.webSocketToken}`),
		__DEV_SERVER__: JSON.stringify(status),
		__DEV_SCRIPTS__: JSON.stringify(devScripts),
	};
	await Promise.all(
		names.map(async (name) => {
			dependencies.set(name, await bundle(options, name));
		}),
	);
}

async function update(files: string[]) {
	const metadata = files.some(
		(file) => file.startsWith("src/assets/i18n/") || file.startsWith("src/assets/img/logo") || file === "src/assets/public.pem",
	);
	if (metadata) {
		fillMissingTranslations();
		await writeAssets(target, info, origin);
	}
	if (files.includes(popup)) await writePopup();
	const injectStyle = files.some((file) => file.startsWith("src/inject/") && file.endsWith(".scss"));
	const affected = entries.filter(
		(name) =>
			metadata ||
			files.some(
				(file) =>
					dependencies.get(name)?.has(resolve(file)) ||
					(name === "mainWorld" && /^src\/inject\/(?:plugins|plugins_before)\/[^/]+\.[jt]s$/.test(file)) ||
					(injectStyle && (name === "isolatedWorld" || name === "mainWorld")),
			),
	);
	if (!affected.length) return;
	await rebuild(affected);
	const styles = files.every((file) => file.endsWith(".scss") && !file.endsWith("other-metronome.scss"));
	const kind = styles ? "styles" : !mv3 || affected.includes("background") ? "extension" : "content";
	if (kind === "extension") refresh.reset();
	server.ws.send("youtweak:change", { kind, css: styles ? readFileSync(outDir + "/content-scripts/mainWorld.css", "utf8") : undefined });
	console.log("[Vite]", files.join(", "), "→", affected.join(", "), kind);
}

// Queue edits made during compilation, including a second save of the same file.
let building = true;
const changed = new Set<string>();
let timer: ReturnType<typeof setTimeout>;
async function flush() {
	if (building) return;
	building = true;
	while (changed.size) {
		const batch = [...changed];
		changed.clear();
		try {
			await update(batch);
		} catch (error) {
			console.error(error);
		}
	}
	building = false;
}
server.watcher.on("all", (event, path) => {
	if (!["add", "unlink", "change"].includes(event)) return;
	const file = normalizePath(relative(process.cwd(), path));
	if (!file.startsWith("src/") && !file.startsWith("build/dev/")) return;
	changed.add(file);
	clearTimeout(timer);
	timer = setTimeout(flush, 75);
});

try {
	await server.listen();
	// Vite advances to the next free port when another browser is already running.
	const { port } = server.config.server;
	origin = new URL(`${https ? "https" : "http"}://${host}:${port}`).origin;
	status = { project: "youtweak", browser, build: info.build, origin, port, pid: process.pid };
	server.config.server.origin = origin;
	mkdirSync(outDir, { recursive: true });
	await Promise.all([writeAssets(target, info, origin), writePopup(), rebuild(entries)]);
	building = false;
	await flush();
	// Publish the address last, once reloading the unpacked extension is safe.
	writeFileSync(outDir + "/dev-server.json", JSON.stringify(status));
	if (browser === "chrome") {
		const address = server.httpServer?.address();
		if (!address || typeof address === "string") throw Error("Missing Vite listener");
		writeFileSync(".output/chrome-dev.json", JSON.stringify({ ...status, address: address.address }));
	}
	ready = true;
} catch (error) {
	await server.close();
	throw error;
}

console.log(`[Vite] ${origin} → ${outDir}`);
process.send?.(status);
