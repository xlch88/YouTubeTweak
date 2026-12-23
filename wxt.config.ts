import { coreMessages, metronomeMessages } from "./build/injectMessages";
import en from "./src/assets/i18n/en-US.json";
import { defineConfig } from "wxt";
import vueDevTools from "vite-plugin-vue-devtools";
import pkg from "./package.json";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import "dotenv/config";
import { getBranding } from "./build/branding";

const githubRepositoryUrl = "https://github.com/xlch88/YouTubeTweak";
const extensionIconSizes = [16, 32, 48, 64, 128, 256, 512, 1024];
const localDevDomain = "192.168.233.245.local-dev.yttweak.com";
const localDevCertPath = "build/local-dev.yttweak.com.pem";
const localDevKeyPath = "build/local-dev.yttweak.com.key";
const useLocalDevHttps = process.env.LOCAL_DEV_HTTPS === "1";
const managedChrome = process.env.YTT_WXT_CHILD === "1";

if (managedChrome && !process.listenerCount("disconnect")) process.once("disconnect", () => process.exit());

if (useLocalDevHttps && (!fs.existsSync(localDevCertPath) || !fs.existsSync(localDevKeyPath))) {
	throw new Error(`Missing local dev certificate. Run npm run cert:local-dev before npm run dev:safari.`);
}

function commandOutput(command: string, args: string[]) {
	try {
		return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
	} catch {
		return "";
	}
}

function normalizeGitRemoteUrl(remoteUrl: string) {
	const trimmedUrl = remoteUrl.trim();
	if (!trimmedUrl) return "";

	const sshMatch = trimmedUrl.match(/^git@github\.com:(.+?)(?:\.git)?$/);
	if (sshMatch) return `https://github.com/${sshMatch[1]}`;

	const httpsMatch = trimmedUrl.match(/^(https:\/\/github\.com\/.+?)(?:\.git)?$/);
	if (httpsMatch) return httpsMatch[1];

	return trimmedUrl.replace(/\.git$/, "");
}

function getBuildInfo() {
	const commitId = commandOutput("git", ["rev-parse", "--short=7", "HEAD"]) || "unknown";
	const repositoryUrl = normalizeGitRemoteUrl(commandOutput("git", ["config", "--get", "remote.origin.url"])) || githubRepositoryUrl;

	return {
		build: new Date().toISOString(),
		commit: {
			id: commitId,
			url: commitId === "unknown" ? repositoryUrl : `${repositoryUrl}/commit/${commitId}`,
		},
	};
}

// See https://wxt.dev/api/config.html
export default defineConfig({
	srcDir: "src",
	modules: ["@wxt-dev/module-vue", "@wxt-dev/auto-icons"],

	autoIcons: {
		baseIconPath: "assets/img/logo.svg",
		developmentIndicator: false,
		sizes: extensionIconSizes,
	},

	hooks: {
		"build:manifestGenerated": (wxt, manifest) => {
			// WXT injects "tabs" for development reloads. All our content scripts match the granted YouTube hosts.
			if (wxt.config.command === "serve") manifest.permissions = manifest.permissions?.filter((permission) => permission !== "tabs");
		},
		"build:publicAssets": (wxt, files) => {
			files.push({
				relativeDest: "LICENSE",
				contents: `Source code: ${getBuildInfo().commit.url}\n\n${fs.readFileSync(resolve(wxt.config.root, "LICENSE"), "utf8")}`,
			});
			files.push({
				relativeDest: "THIRD_PARTY_NOTICES",
				absoluteSrc: resolve(wxt.config.root, "docs/THIRD_PARTY_NOTICES"),
			});
		},
		"build:done": async (wxt) => {
			if (wxt.config.dev.server && wxt.config.browser === "chrome") {
				const { origin, port } = wxt.config.dev.server;
				fs.mkdirSync(wxt.config.wxtDir, { recursive: true });
				fs.writeFileSync(resolve(wxt.config.wxtDir, "chrome-dev.json"), JSON.stringify({ pid: process.pid, origin, port }));
			}
			if (managedChrome) process.send?.("ready");
			if (!getBranding(wxt.config).isSafari) return;

			const appleLogoPath = resolve(wxt.config.srcDir, "assets/img/logo_apple.svg");
			await Promise.all(
				extensionIconSizes.map((size) =>
					sharp(appleLogoPath)
						.resize(size, size, { fit: "contain" })
						.png()
						.toFile(resolve(wxt.config.outDir, `icons/${size}.png`)),
				),
			);
		},
	},

	webExt: {
		disabled: managedChrome,
		keepProfileChanges: true,
		chromiumProfile: process.env.CHROME_PROFILE,
		firefoxProfile: process.env.FIREFOX_PROFILE,
		startUrls: ["https://www.youtube.com/watch?v=zczjerfFrSI"],
	},

	dev: {
		server: {
			host: useLocalDevHttps ? "0.0.0.0" : undefined,
			origin: useLocalDevHttps ? `https://${localDevDomain}` : undefined,
		},
	},

	manifest: (env) => {
		const { browser, manifestVersion } = env;
		const { isSafari, compactName } = getBranding(env);

		return {
			name: "__MSG_manifest_name__",
			description: "__MSG_manifest_description__",
			short_name: compactName,
			...(isSafari
				? manifestVersion === 2
					? { browser_action: { default_title: compactName } }
					: { action: { default_title: compactName } }
				: {}),
			default_locale: "en",
			permissions: ["storage", ...(browser === "chrome" || browser === "edge" ? ["fontSettings" as const] : [])],
			web_accessible_resources: [{ resources: ["metronome.js"], matches: ["https://www.youtube.com/*"] }],
			// Chromium cannot load an extension page in a private window in spanning mode.
			...(browser === "chrome" || browser === "edge" ? { incognito: "split" as const } : {}),
			host_permissions: ["*://*.youtube.com/*"],
			key:
				browser === "edge"
					? undefined
					: fs
							.readFileSync("src/assets/public.pem", "utf8")
							.trim()
							.split("\n")
							.slice(1, -1)
							.map((v) => v.trim())
							.join(""),
			browser_specific_settings: {
				gecko: {
					id: "youtubetweak@dark495.me",
					strict_min_version: "88.0",
					data_collection_permissions: {
						required: ["websiteContent", "browsingActivity"],
						optional: ["technicalAndInteraction"],
					},
				},
			},
		};
	},
	vite: (env) => ({
		build: {
			sourcemap: env.mode === "production" ? true : "inline",
			cssMinify: env.mode === "production",
			rolldownOptions: {
				output: {
					// Syntax compression increases the combined archive size of JS and source maps.
					minify: env.mode === "production" ? { mangle: true, compress: false } : false,
				},
			},
		},
		server: {
			cors: {
				origin: [/^safari-web-extension:\/\//, /^chrome-extension:\/\//, /^moz-extension:\/\//],
			},
			...(useLocalDevHttps && env.command === "serve"
				? {
						https: {
							cert: fs.readFileSync(localDevCertPath),
							key: fs.readFileSync(localDevKeyPath),
						},
						hmr: {
							protocol: "wss",
							host: localDevDomain,
						},
					}
				: {}),
		},
		define: {
			__INJECT_MESSAGES__: JSON.stringify(coreMessages(en)),
			__METRONOME_MESSAGES__: JSON.stringify(metronomeMessages(en)),
			__METRONOME_KEYS__: JSON.stringify(Object.keys(metronomeMessages(en))),
			__APP_INFO__: JSON.stringify({
				...getBuildInfo(),
				version: pkg.version,
			}),
			__APP_BRANDING__: JSON.stringify(getBranding(env)),
			__IS_DEV__: env.mode === "development",
		},
		plugins:
			env.mode !== "production"
				? [
						vueDevTools({
							launchEditor: "vscode",
							appendTo: "/src/entrypoints/popup/main.js",
						}),
					]
				: [],
	}),
});
