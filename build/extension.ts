import { createZip } from "@aklinker1/zero-zip";
import { existsSync, statSync, readdirSync, readFileSync, writeFileSync, mkdirSync, renameSync, rmSync, copyFileSync } from "node:fs";
import { relative } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import pkg from "../package.json";
import { fillMissingTranslations } from "../modules/i18n-check";
import { writeLocales } from "../modules/i18n-locales";
import { bundle, getBuildInfo, scripts, viteConfig, type Script } from "./bundle";
import { createManifest, extensionTarget, type ExtensionTarget } from "./manifest";

export async function writeAssets(target: ExtensionTarget, info: ReturnType<typeof getBuildInfo>, origin?: string) {
	const { outDir, branding, browser } = target;
	mkdirSync(outDir + "/icons", { recursive: true });
	writeLocales(outDir, browser, branding.isSafari);
	writeFileSync(outDir + "/LICENSE", `Source code: ${info.commit.url}\n\n${readFileSync("LICENSE", "utf8")}`);
	copyFileSync("docs/THIRD_PARTY_NOTICES", outDir + "/THIRD_PARTY_NOTICES");
	await Promise.all(
		target.iconSizes.map((size) => {
			const image = branding.isSafari
				? sharp("src/assets/img/logo_apple.svg").resize(size, size, { fit: "contain" })
				: sharp("src/assets/img/logo.svg").resize(size);
			return image.png({ compressionLevel: 9, adaptiveFiltering: !branding.isSafari }).toFile(`${outDir}/icons/${size}.png`);
		}),
	);
	const manifest = createManifest(target, origin);
	writeFileSync(outDir + "/manifest.json", JSON.stringify(manifest));
	return manifest;
}

async function archive(root: string, name: string, files: string[]) {
	const zip = createZip({ level: 9 });
	for (const file of files.sort()) zip.addFile(file, readFileSync(root + "/" + file));
	writeFileSync(`.output/${pkg.name}-${pkg.version}-${name}.zip`, await zip.toBuffer());
}

function filesIn(dir: string) {
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && !entry.name.startsWith("."))
		.map((entry) => relative(dir, entry.parentPath + "/" + entry.name).replaceAll("\\", "/"));
}

async function buildExtension(browser: string) {
	if (browser !== "chrome" && browser !== "edge" && browser !== "firefox" && browser !== "safari")
		throw Error("Unknown target: " + browser);
	const target = extensionTarget(browser);
	const { outDir } = target;
	const info = getBuildInfo();
	rmSync(outDir, { recursive: true, force: true });
	const options = viteConfig(target, info);
	const [manifest] = await Promise.all([
		writeAssets(target, info),
		bundle(options, "popup"),
		...Object.keys(scripts).map((name) => bundle(options, name as Script)),
	]);
	renameSync(outDir + "/index.html", outDir + "/popup.html");
	// Fail on an incomplete bundle, e.g. if the bundler inlines the manifest stylesheet.
	for (const file of [
		"background.js",
		"popup.html",
		"metronome.js",
		...manifest.content_scripts!.flatMap(({ js, css }) => [...js, ...(css ?? [])]),
	]) {
		if (!statSync(outDir + "/" + file).size) throw Error("Missing extension resource: " + file);
	}
	if (browser !== "chrome") await archive(outDir, browser, filesIn(outDir));
	if (browser === "firefox") {
		// Only include build inputs. Never archive profiles, signing material or local certificates.
		await archive(".", "sources", [
			"package.json",
			"package-lock.json",
			"tsconfig.json",
			"LICENSE",
			"docs/THIRD_PARTY_NOTICES",
			"changelog.json",
			"build/extension.ts",
			"build/manifest.ts",
			"build/bundle.ts",
			"build/branding.ts",
			"build/injectMessages.ts",
			"modules/i18n-check.ts",
			"modules/i18n-locales.ts",
			...filesIn("src")
				.filter((file) => file === "assets/public.pem" || /\.(ts|vue|json|svg|scss|html)$/.test(file))
				.map((file) => "src/" + file),
		]);
	}
	console.log("Built", outDir);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (existsSync(".env")) process.loadEnvFile();
	fillMissingTranslations();
	const browsers = process.argv.slice(2);
	for (const browser of browsers.length ? browsers : ["chrome"]) await buildExtension(browser);
}
