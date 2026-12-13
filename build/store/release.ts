import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pkg from "../../package.json" with { type: "json" };
import { verifyArtifact } from "./artifact.ts";

export function releaseNotes(version: string) {
	const parts = ["CHANGELOG.md", "docs/zh-cn/CHANGELOG.md", "docs/ja/CHANGELOG.md"].map((file, i) => {
		const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
		const [first, next] = text.matchAll(/^## \[([^\]]+)\] - \d{4}-\d\d-\d\d$/gm);
		if (!first || first[1] !== version) throw Error("Expected " + version + " in " + file);
		const body = text.slice(first.index + first[0].length, next?.index).trim();
		if (!body.startsWith("### ")) throw Error("Missing release notes in " + file);
		return i ? body : first[0] + "\n\n" + body;
	});
	const footer = readFileSync("build/store/release-footer.md", "utf8").trim();
	return [...parts, footer].join("\n\n---\n\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const tag = process.argv[2];
	if (tag !== "v" + pkg.version || !/^v\d+\.\d+\.\d+$/.test(tag)) throw Error("Invalid release tag");
	const dir = process.env.STORE_ARTIFACT_DIR || ".output";
	mkdirSync(dir, { recursive: true });
	writeFileSync(dir + "/release.md", releaseNotes(pkg.version));
	if (process.argv.includes("--verify")) {
		for (const kind of ["chrome", "edge", "firefox", "sources"]) {
			const name = pkg.name + "-" + pkg.version + "-" + kind + (kind === "chrome" ? ".crx" : ".zip");
			verifyArtifact(readFileSync(dir + "/" + name), kind, pkg.version);
			console.log("Verified", name);
		}
	}
}
