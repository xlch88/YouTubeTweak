import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { appName, content, isSafari, stores } from "./src/content.ts";
import { renderPage } from "./src/page.ts";
import { languages, sections } from "./src/seo/metadata.ts";
import { discoveryFiles } from "./src/seo/discovery.ts";
import { readMarkdown, readSource } from "./src/documents.ts";
import site from "./package.json" with { type: "json" };

export default defineConfig(({ mode }) => ({
	base: "./",
	build: {
		// Library filenames already include assets/ when Vite resolves relative CSS URLs.
		assetsDir: "",
		lib: {
			entry: "src/main.ts",
			formats: ["iife"],
			name: "YouTubeTweak",
			fileName: () => "assets/script/main.js",
			cssFileName: "assets/style/style",
		},
	},
	plugins: [
		{
			name: "static-pages",
			generateBundle() {
				if (isSafari) {
					const pineapple = readSource("src/entrypoints/popup/components/PineappleIcon.vue").match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
					if (!pineapple) throw new Error("PineappleIcon.vue is missing its SVG");
					this.emitFile({
						type: "asset",
						fileName: "assets/img/pineapple.svg",
						source: pineapple.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '),
					});
					this.emitFile({ type: "asset", fileName: "assets/img/logo_apple.svg", source: readSource("src/assets/img/logo_apple.svg") });
				}
				// Only the entry HTML varies. The same lazy chunks support both brands.
				const demo = readFileSync("public/demo/index.html", "utf8");
				if (!demo.includes('data-browser="')) throw new Error("Refresh public/demo with the latest build:demo output");
				this.emitFile({
					type: "asset",
					fileName: "demo/index.html",
					source: demo
						.replace("</head>", '<meta name="robots" content="noindex, follow"></head>')
						.replace(/data-browser="[^"]*"/, `data-browser="${isSafari ? "safari" : "chrome"}"`)
						.replace(/<title>.*?<\/title>/, `<title>${appName} · Demo</title>`),
				});
				const changelogApi = mode === "development" || mode === "dev"
					? "https://api.local.yttweak.com/v1/changelog"
					: "https://api.yttweak.com/v1/changelog";
				const version = process.env.YTT_RELEASE || site.version;
				const docs: Record<string, string> = {};
				for (const lang of languages) {
					const file = content[lang].file || "index.html";
					for (const section of sections) {
						let markdown = "";
						if (section === "functions" || section === "privacy") {
							markdown = readMarkdown(lang, section);
							docs[section + "/" + file.replace(/\.html$/, ".md")] = markdown;
						}
						this.emitFile({
							type: "asset",
							fileName: section === "home" ? file : section + "/" + file,
							source: renderPage(lang, version, section, changelogApi, markdown),
						});
					}
				}
				for (const [fileName, source] of Object.entries(discoveryFiles(docs, version))) {
					this.emitFile({ type: "asset", fileName, source });
				}
				for (const name of Object.keys(stores)) {
					const fileName = name.toLowerCase() + ".svg";
					this.emitFile({
						type: "asset",
						fileName: "assets/img/" + fileName,
						source: readFileSync("node_modules/@browser-logos/" + name.toLowerCase() + "/" + fileName),
					});
				}
				this.emitFile({
					type: "asset",
					fileName: "assets/style/inter-license.txt",
					source: readFileSync("node_modules/@fontsource-variable/inter/LICENSE"),
				});
			},
		},
	],
}));
