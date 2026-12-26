import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import vue from "@vitejs/plugin-vue";
import { build, type InlineConfig } from "vite";
import pkg from "../package.json";
import { coreMessages, metronomeMessages } from "./injectMessages";
import { packLocale, popupMessages } from "../src/util/popupLocale";
import type { ExtensionTarget } from "./manifest";

const githubRepositoryUrl = "https://github.com/xlch88/YouTweak";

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

export function getBuildInfo() {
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

export function viteConfig(target: ExtensionTarget, info: ReturnType<typeof getBuildInfo>): InlineConfig {
	const en = JSON.parse(readFileSync("src/assets/i18n/en-US.json", "utf8"));
	const metronome = metronomeMessages(en);
	return {
		configFile: false,
		publicDir: false,
		envDir: false,
		mode: target.dev ? "development" : "production",
		logLevel: "warn",
		resolve: { alias: { "@": resolve("src") } },
		define: {
			__INJECT_MESSAGES__: JSON.stringify(coreMessages(en)),
			__METRONOME_MESSAGES__: JSON.stringify(metronome),
			__METRONOME_KEYS__: JSON.stringify(Object.keys(metronome)),
			// Chrome can preview Safari branding without Safari's manifest preload.
			__PRELOAD_METRONOME__: target.browser === "safari",
			__APP_INFO__: JSON.stringify({ ...info, version: pkg.version }),
			__APP_BRANDING__: JSON.stringify(target.branding),
			__IS_DEV__: target.dev,
			"import.meta.env.FIREFOX": target.browser === "firefox",
		},
		build: {
			outDir: resolve(target.outDir),
			emptyOutDir: false,
			sourcemap: target.dev ? "inline" : false,
			minify: !target.dev,
			cssMinify: !target.dev,
			rolldownOptions: {
				transform: { inject: { browser: [resolve("src/browser.ts"), "browser"] } },
				output: {
					minify: target.dev ? false : { mangle: true, compress: true },
				},
			},
		},
	};
}

export const scripts = {
	background: "background.ts",
	isolatedWorld: "isolatedWorld.content.ts",
	mainWorld: "mainWorld.content.ts",
	metronome: "metronome.ts",
};
export type Script = keyof typeof scripts;

const popupGroups = [
	// Keep startup dependencies out of lazy pages, and shared controls out of sibling categories.
	{ name: "startup", tags: ["$initial" as const], priority: 100 },
	{
		name: "shared",
		test: /\/src\/(?:.*\.ts$|entrypoints\/popup\/components\/)/,
		minShareCount: 2,
		priority: 80,
	},
	...["player", "subtitle", "translate", "other", "general", "insights"].map((name) => ({
		name,
		test: new RegExp("/popup/pages/" + name + "/"),
	})),
];

export async function bundle(config: InlineConfig, name: Script | "popup") {
	const popup = name === "popup";
	const path = name === "isolatedWorld" || name === "mainWorld" ? "content-scripts/" + name : name;
	const dependencies = new Set<string>();
	const development = config.mode === "development";
	const english = popup && !development && popupMessages(JSON.parse(readFileSync("src/assets/i18n/en-US.json", "utf8")));
	const input = popup
		? { popup: resolve("src/entrypoints/popup/index.html") }
		: development && (name === "background" || name === "isolatedWorld")
			? resolve("build/dev", name + ".ts")
			: resolve("src/entrypoints", scripts[name]);
	await build({
		...config,
		root: popup ? resolve("src/entrypoints/popup") : process.cwd(),
		plugins: [
			popup && vue(),
			english && {
				name: "pack-popup-locales",
				enforce: "pre",
				transform(source, id) {
					if (!/\/assets\/i18n\/[^/]+\.json$/.test(id)) return;
					return JSON.stringify(id.endsWith("/en-US.json") ? english : packLocale(english, JSON.parse(source)));
				},
			},
			development && {
				name: "script-dependencies",
				buildEnd() {
					for (const file of this.getModuleIds()) {
						if (!file.startsWith("\0")) dependencies.add(resolve(file.split("?")[0]));
					}
				},
			},
		],
		build: {
			...config.build,
			cssCodeSplit: popup,
			rolldownOptions: {
				...config.build?.rolldownOptions,
				input,
				output: {
					...config.build?.rolldownOptions?.output,
					...(popup
						? {
								entryFileNames: "chunks/[name]-[hash].js",
								chunkFileNames: "chunks/[name]-[hash].js",
								assetFileNames: "assets/[name]-[hash][extname]",
								codeSplitting: development ? true : { groups: popupGroups },
							}
						: {
								format: "iife",
								codeSplitting: false,
								entryFileNames: path + ".js",
								assetFileNames: path + "[extname]",
							}),
				},
			},
		},
	});
	return dependencies;
}
