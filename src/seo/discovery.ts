import { appName, content, isSafari, repo, stores } from "../content.ts";
import { alternates, languages, pageUrl, sections, siteUrl } from "./metadata.ts";

export function discoveryFiles(docs: Record<string, string>, version: string) {
	const entries = sections.flatMap((section) => languages.map((lang) => `	<url>
		<loc>${pageUrl(lang, section)}</loc>
		${alternates(section).map((attrs) => `<xhtml:link ${attrs} />`).join("\n\t\t")}
	</url>`));
	const summary = `# ${appName}

> ${isSafari ? "YouTweak is the Safari edition of YouTube Tweak for macOS, iPadOS and iOS." : "YouTube Tweak is a free, open-source browser extension for the YouTube website. Its Safari edition is called YouTweak."}

Release: v${version}. License: GPL-3.0-only. The extension does not modify the native YouTube app.

## Features

${Object.values(content.en.features).map(([title, text]) => `- **${title}** — ${text}`).join("\n")}

## Documentation

- [Official website](${siteUrl})
- [Release history](${siteUrl}changelog/)
${languages.map((lang) => {
		const file = (content[lang].file || "index.html").replace(/\.html$/, ".md");
		return `- [Feature guide (${lang})](${siteUrl}functions/${file})\n- [YouTweak privacy policy (${lang})](${siteUrl}privacy/${file})`;
	}).join("\n")}

## Installation

${Object.entries(stores).filter(([browser]) => !isSafari || browser === "Safari").map(([browser, url]) => `- [${browser}](${url})`).join("\n")}

## Project

- [Source code](${repo})
- [Report an issue](${repo}/issues)
`;
	return {
		...docs,
		"robots.txt": `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`,
		"sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>
`,
		"llms.txt": summary,
		"llms-full.txt": [summary, docs["functions/index.md"], docs["privacy/index.md"]].join("\n\n").replace(/<a name="[\w-]+"><\/a>\s*/g, ""),
	};
}
