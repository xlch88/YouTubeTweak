import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import pkg from "../../package.json" with { type: "json" };
import { getBranding } from "../branding.ts";

const root = import.meta.dirname;
const runtime = resolve(root, "runtime.ts");
const browser = process.env.YTT_BRAND === "safari" ? "safari" : "chrome";
const commit = spawnSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).stdout?.trim();

export default defineConfig({
	root,
	base: "./",
	envDir: false,
	publicDir: false,
	plugins: [vue()],
	resolve: {
		alias: { "@": resolve(root, "../../src") },
	},
	define: {
		__APP_INFO__: JSON.stringify({
			version: pkg.version,
			build: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
			commit: { id: commit || "main", url: "https://github.com/xlch88/YouTubeTweak/commit/" + (commit || "main") },
		}),
		"import.meta.env.DEMO_BROWSER": JSON.stringify(browser),
		"import.meta.env.DEMO_NAME": JSON.stringify(getBranding({ browser, command: "build", mode: "production", manifestVersion: 3 }).displayName),
		__IS_DEV__: false,
	},
	build: {
		outDir: resolve(root, "../../.output/demo"),
		emptyOutDir: true,
		assetsInlineLimit: 0,
		modulePreload: { polyfill: false },
		rolldownOptions: {
			output: {
				entryFileNames: "assets/script/[name]-[hash].js",
				chunkFileNames: "assets/script/[name]-[hash].js",
				assetFileNames: ({ names }) =>
					names.some((name) => name.endsWith(".css"))
						? "assets/style/[name]-[hash][extname]"
						: "assets/img/[name]-[hash][extname]",
			},
			// Bind free identifiers to imports in the demo only. Never patch the host window.
			transform: {
				inject: {
					browser: [runtime, "demoBrowser"],
					localStorage: [runtime, "preferences"],
					__APP_BRANDING__: [runtime, "demoBranding"],
				},
			},
		},
	},
});
