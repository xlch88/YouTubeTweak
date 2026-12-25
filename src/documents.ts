import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { marked, Renderer } from "marked";
import { content, repo } from "./content.ts";

// A local main worktree can contain edits that aren't committed yet.
const main = process.env.YTT_SOURCE_DIR || execFileSync("git", ["worktree", "list", "--porcelain", "-z"], { encoding: "utf8" })
	.split("\0\0")
	.find((entry) => entry.split("\0").includes("branch refs/heads/main"))
	?.split("\0")[0].slice("worktree ".length);

export function readSource(file: string) {
	if (main) return readFileSync(join(main, file), "utf8");
	for (const ref of ["refs/heads/main", "refs/remotes/origin/main"]) {
		try {
			return execFileSync("git", ["show", ref + ":" + file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
		} catch {
			// A website-only checkout may only have origin/main.
		}
	}
	throw new Error("Missing " + file + " on main. Run git fetch origin main:refs/remotes/origin/main before building.");
}

export function readMarkdown(lang: keyof typeof content, section: "functions" | "privacy") {
	const folder = "docs/" + lang.toLowerCase() + "/";
	const file = section === "privacy" ? folder + "help/apple-privacy.md" : (lang === "en" ? "" : folder) + "FUNCTIONS.md";
	// Keep the published guide and data practices intact while the last
	// pre-rename release is live, including its original telemetry host.
	const markdown = readSource(file);
	return (section === "privacy" ? markdown.replaceAll("yttweak@dark495.me", "privacy@youtweak.org") : markdown)
		.replaceAll("https://yttweak.com", "https://youtweak.org")
		.replaceAll("xlch88/YouTubeTweak", "xlch88/YouTweak")
		.replace("YouTube Tweak / YouTweak", "YouTweak")
		.replace(" and is called YouTweak in Safari", "")
		.replace("，在 Safari 中名为 YouTweak", "")
		.replace("Safari では YouTweak と表示されます。", "")
		.replaceAll("YouTube Tweak", "YouTweak")
		.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
		.replace(/^\[.+\]\(.+(?:FUNCTIONS|apple-privacy)\.md\)\s*\|.*$/gm, "")
		.replace(/\]\(\/docs\//g, "](" + repo + "/blob/main/docs/");
}

export function renderDocument(lang: keyof typeof content, markdown: string) {
	const renderer = new Renderer();
	const toc: string[] = [];
	const anchors: string[][] = [];
	// Several historic help anchors may point to one heading.
	const source = markdown.replace(/((?:<a name="[\w-]+"><\/a>\s*)*)^(#{1,6} )/gm, (_, tags: string, heading: string) => {
		anchors.push([...tags.matchAll(/name="([\w-]+)"/g)].map((match) => match[1]));
		return heading;
	});
	let index = 0;
	let inCategory = false;
	renderer.heading = ({ tokens, depth }) => {
		const ids = anchors[index++] ?? [];
		const id = ids.pop() ?? "section-" + index;
		const label = renderer.parser.parseInline(tokens);
		// FUNCTIONS uses additional top-level headings for the extension tabs.
		if (index > 1 && depth === 1) inCategory = true;
		const level = inCategory ? Math.min(6, depth + 1) : depth;
		if (index > 1 && depth <= 2) toc.push(`<a class="depth-${level}" href="#${id}">${label}</a>`);
		return ids.map((alias) => `<span id="${alias}"></span>`).join("") +
			`<h${level} id="${id}">${label}</h${level}>\n`;
	};
	renderer.html = () => "";
	renderer.link = (token) => {
		if (!/^(https?:\/\/|mailto:|#)/i.test(token.href)) return renderer.parser.parseInline(token.tokens);
		return Renderer.prototype.link.call(renderer, token);
	};
	const html = marked.parse(source, { renderer, async: false });
	return `<main class="reader wrap">
		<details class="toc" open><summary>${content[lang].contents}</summary><nav>${toc.join("")}</nav></details>
		<article>${html}</article>
	</main>`;
}
