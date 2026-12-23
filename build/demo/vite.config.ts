import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
	plugins: [
		vue(),
		{
			name: "single-file-demo",
			generateBundle: {
				order: "post",
				handler(_, bundle) {
					const html = bundle["index.html"];
					const script = bundle["demo.js"];
					const style = bundle["style.css"];
					if (html?.type !== "asset" || script?.type !== "chunk" || style?.type !== "asset" || Object.keys(bundle).length !== 3) {
						this.error("Expected one demo document, script and stylesheet");
					}

					const code = script.code.replace(/<\/(script)/gi, "<\\/$1");
					const hash = createHash("sha256").update(code).digest("base64");
					const source = String(html.source);
					const scriptTag = /<script\b[^>]* src="\.\/demo\.js"><\/script>/;
					const styleTag = /<link\b[^>]* href="\.\/style\.css">/;
					if (!scriptTag.test(source) || !styleTag.test(source) || !source.includes("script-src 'self'")) {
						this.error("Missing demo asset tags or script policy");
					}
					html.source = source
						.replace("script-src 'self'", `script-src 'sha256-${hash}'`)
						.replace(styleTag, () => `<style>${style.source}</style>`)
						.replace(scriptTag, () => `<script type="module">${code}</script>`);
					delete bundle[script.fileName];
					delete bundle[style.fileName];
				},
			},
		},
	],
	resolve: {
		alias: { "@": resolve(root, "../../src") },
	},
	define: {
		__APP_INFO__: JSON.stringify({
			version: pkg.version,
			build: new Date().toISOString(),
			commit: { id: commit || "main", url: "https://github.com/xlch88/YouTubeTweak/commit/" + (commit || "main") },
		}),
		"import.meta.env.DEMO_BROWSER": JSON.stringify(browser),
		"import.meta.env.DEMO_NAME": JSON.stringify(getBranding({ browser, command: "build", mode: "production", manifestVersion: 3 }).displayName),
		__IS_DEV__: false,
	},
	build: {
		outDir: resolve(root, "../../.output/demo"),
		emptyOutDir: true,
		assetsInlineLimit: () => true,
		cssCodeSplit: false,
		modulePreload: false,
		rolldownOptions: {
			output: {
				codeSplitting: false,
				entryFileNames: "demo.js",
				assetFileNames: "[name][extname]",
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
