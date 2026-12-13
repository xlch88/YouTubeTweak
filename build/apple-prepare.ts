import { execFileSync } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import { version } from "../package.json";
import { appleMetadata } from "./apple-metadata";

const dir = ".output/safari-mv2/";
const manifest = JSON.parse(await readFile(dir + "manifest.json", "utf8"));
if (
	manifest.version !== version ||
	manifest.manifest_version !== 2 ||
	manifest.short_name !== "YouTweak" ||
	!manifest.background?.scripts?.length ||
	!manifest.content_scripts?.length ||
	!manifest.icons?.[128]
)
	throw Error("Expected a YouTweak Safari MV2 build for " + version);
const files = [
	manifest.browser_action.default_popup,
	...manifest.background.scripts,
	...Object.values(manifest.icons),
	...manifest.content_scripts.flatMap((script: { js: string[]; css?: string[] }) => [...script.js, ...(script.css ?? [])]),
	"_locales/" + manifest.default_locale + "/messages.json",
];
for (const file of files) {
	const info = await stat(dir + file);
	if (!info.isFile() || !info.size) throw Error("Empty Safari resource: " + file);
}

const commit = process.env.CI_COMMIT ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40,64}$/i.test(commit)) throw Error("Invalid Apple build commit");
const settings = appleMetadata(commit.slice(0, 7), "https://github.com/xlch88/YouTubeTweak", process.env.CI_BUILD_NUMBER);
// xcconfig treats a literal double slash as a comment, even in URLs.
const config = Object.entries(settings)
	.map(([key, value]) => key + " = " + value.replace("https://", "https:/$()/"))
	.join("\n");
await writeFile(".output/apple-cloud.xcconfig", config + "\nYTTWEAK_CLOUD = YES\n");
console.log("Verified Safari resources and generated Apple settings", settings);
