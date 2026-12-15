import { appName, content, isSafari } from "./content.ts";
import { renderFeatures } from "./showcase.ts";
import { renderDocument } from "./documents.ts";
import { icon } from "./icons.ts";

const repo = "https://github.com/xlch88/YouTubeTweak";
const productLogo = isSafari ? "assets/img/logo_apple.svg" : "assets/img/logo.svg";
const primaryBrowser = isSafari ? "Safari" : "Chrome";
export const stores = {
	Chrome: "https://chromewebstore.google.com/detail/malfbchbmmlhkjjbepjodfkmnbngckoi",
	Edge: "https://microsoftedge.microsoft.com/addons/detail/eebgfpfoggpnfolkknkdkbjkbejdoedg",
	Firefox: "https://addons.mozilla.org/firefox/addon/youtube-tweak/",
	Safari: "https://apps.apple.com/us/app/youtweak/id6788401713",
};

function renderHome(lang: keyof typeof content, version: string) {
	const t = content[lang];
	const original = lang === "en" ? content.ja : content.en;
	const help = repo + "/blob/main/docs/" + lang.toLowerCase() + "/help/";
	const covers = [
		["coast", "12:06"],
		["coffee", "8:24"],
		["tokyo", "24:18"],
		["fuji", "10:02"],
		["drive", "32:48"],
		["windmill", "6:12"],
		["ramen", "9:11"],
		["vinyl", "47:28"],
		["beacon", "13:26"],
		["camp", "16:03"],
	];

	return `<main>
		<section class="hero">
			<div class="wrap">
				<div class="intro">
					<a class="release" href="./changelog/${t.file}">${icon("stars")}v${version} ${t.release}${icon("right")}</a>
					<h1>${t.headline[0]}<br><span>${t.headline[1]}
						<svg class="stroke" viewBox="0 0 350 24" preserveAspectRatio="none" aria-hidden="true">
							<path d="M4 17Q145 -10 339 10C355 12 350 18 338 17Q167 5 8 23C0 24 -3 20 4 17Z"/>
						</svg>
					</span></h1>
					<p>${t.intro}</p>
					<div class="actions">
						<a class="button primary" href="${stores[primaryBrowser]}"${isSafari ? "" : ` data-add="${t.add}"`}><img width="24" height="24" alt="" src="./assets/img/${primaryBrowser.toLowerCase()}.svg"><span>${lang === "ja" ? primaryBrowser + t.add : t.add + " " + primaryBrowser}</span></a>
						<a class="button primary mobile-install" href="#install" hidden>${t.nav.install}${icon("down")}</a>
						<a class="button source" href="${repo}">${icon("github")}GitHub${icon("out")}</a>
					</div>
					<div class="alternatives">
						<span>${t.also}</span>
						${Object.entries(stores)
							.map(
								([name, url]) =>
									`<a href="${url}" data-browser="${name}" ${name === primaryBrowser ? "hidden" : ""}><img width="20" height="20" src="./assets/img/${name.toLowerCase()}.svg" alt="">${name}</a>`,
							)
							.join("")}
					</div>
				</div>

				<div class="preview" role="group" aria-label="${t.demo}">
					<svg class="rays" viewBox="0 0 62 62" aria-hidden="true">
						<path d="M7 29 13 6m10 31L44 14M33 51l23-5" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
					</svg>
					<div class="feed translated" data-columns="3" aria-hidden="true">
						<div class="toolbar">
							${icon("menu")}<b>${isSafari ? '<img src="./assets/img/pineapple.svg" alt="">WhoTube' : "<i></i>YouTube"}</b>
							<div>${icon("search")}</div>
							${icon("bell")}<i class="avatar"></i>
						</div>
						<div class="recommendations">
							${covers
								.map(
									([key, duration], i) => `
							<div class="video">
								<div class="cover ${key}"><span>${duration}</span></div>
								<div class="byline">
									<i class="avatar"></i>
									<div><strong lang="${lang === "en" ? "ja" : "en"}">${original.titles[i]}</strong><span>${t.titles[i]}</span></div>
								</div>
							</div>`,
								)
								.join("")}
							<div class="shorts" hidden>
								<b>${icon("shorts")}Shorts</b>
								<div>${["vinyl", "ramen", "camp", "beacon", "windmill", "drive"].map((key) => `<i class="cover ${key}"></i>`).join("")}</div>
							</div>
						</div>
					</div>
					<div class="tweaks">
						<div class="panel-head">
							<img src="./${productLogo}" width="28" height="28" alt="">${appName}
							<button id="compare" aria-pressed="false">${icon("compare")}<span>${t.before}</span><span>${t.after}</span></button>
						</div>
						<fieldset aria-label="${t.demo}">
							<div class="columns" role="group" aria-label="${t.perRow}">
								${icon("columns")}${t.perRow}
								<div>${[2, 3, 4].map((count) => `<button aria-pressed="${count === 3}">${count}</button>`).join("")}</div>
							</div>
							<button id="shorts" role="switch" aria-checked="true">${icon("hide")}${t.hideShorts}<i class="switch"></i></button>
							<button id="titles" role="switch" aria-checked="true">${icon("translate")}${t.translate}<i class="switch"></i></button>
						</fieldset>
					</div>
					<div class="hint" aria-hidden="true">${t.tryIt}
						<svg viewBox="0 0 78 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
							<path d="M3 9Q26 40 72 10" stroke-dasharray="5 6"/><path d="m60 8 14 1-6 12"/>
						</svg>
					</div>
				</div>
			</div>
		</section>

		<section id="features" class="wrap">
			<h2>${t.nav.features}</h2>
			${renderFeatures(lang)}
			<a class="more" href="./functions/${t.file}">${t.all}${icon("arrow")}</a>
		</section>

		<section id="demo" aria-labelledby="demo-title">
			<h2 id="demo-title">${t.trial.title}</h2>
			<p class="wrap">${t.trial.intro}</p>
			<div class="demo-window wrap">
				<button type="button" data-loading="${t.trial.loading}" data-retry="${t.trial.retry}" data-local="${t.trial.local}">
					<span class="skeleton" aria-hidden="true">
						<span class="tabs">
							<span><img src="./${productLogo}" width="29" height="29" alt=""><i></i></span>
							${(["player", "translate", "columns", "chart", "sliders"] as const)
								.map((name) => `<span>${icon(name)}<i></i></span>`)
								.join("")}
						</span>
						<span class="sidebar">
							${(["sliders", "translate", "columns", "mini", "keyboard", "hide", "zoom"] as const)
								.map((name) => `<span>${icon(name)}<i></i></span>`)
								.join("")}
						</span>
						<span class="settings">
							${[["on", "select", "off"], ["on", "off", "select"], ["off", "on"]]
								.map((rows) => `<span>${rows
									.map((control) => `<span><i></i><b class="${control}">${control === "select" ? icon("down") : ""}</b></span>`)
									.join("")}</span>`)
								.join("")}
						</span>
					</span>
					<span class="launch">${icon("cursor")}<span aria-live="polite">${t.trial.start}</span></span>
				</button>
			</div>
		</section>

		<section id="install" class="wrap">
			<h2>${t.installTitle}</h2>
			<p>${t.setup}</p>
			<div class="stores">
				${Object.entries(stores)
					.map(
						([name, url]) => `
				<a href="${url}"><img width="38" height="38" src="./assets/img/${name.toLowerCase()}.svg" alt="">
					<strong>${name}</strong><span>${t.install}${icon("out")}</span>
				</a>`,
					)
					.join("")}
			</div>
			<p>${t.safari} <a href="${help}ios.md#safari-enable">${t.guide} ${icon("out")}</a></p>
		</section>

		<section id="faq" class="wrap">
			<h2>${t.nav.faq}</h2>
			${t.questions.map(([question, answer]) => `<details><summary>${question}${icon("plus")}</summary><p>${answer}</p></details>`).join("")}
		</section>
	</main>`;
}

export function renderPage(lang: keyof typeof content, version: string, section: "home" | "changelog" | "functions" | "privacy", changelogApi: string) {
	const t = content[lang];
	const root = section === "home" ? "./" : "../";
	const home = section === "home" ? "" : root + t.file;
	const title = section !== "home" ? { changelog: t.nav.changelog, functions: t.help, privacy: t.privacy }[section] + " · " + appName : t.title;
	let body: string;
	if (section === "home") {
		body = renderHome(lang, version);
	} else if (section === "changelog") {
		body = `<main class="history wrap"><h1>${t.nav.changelog}</h1>
			<div id="releases" data-api="${changelogApi}"></div>
			<p role="status"></p><button type="button" hidden></button>
			<noscript><a href="https://github.com/xlch88/YouTubeTweak/blob/main/CHANGELOG.md">CHANGELOG.md</a></noscript></main>`;
	} else {
		body = renderDocument(lang, section);
	}

	const logo = `<a class="brand" href="${home || "#top"}"><img width="44" height="44" src="${root}${productLogo}" alt="">${appName}</a>`;
	return `<!doctype html>
<html lang="${lang}" data-brand="${appName}">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${title}</title>
	<meta name="description" content="${t.intro}">
	<meta property="og:type" content="website">
	<meta property="og:title" content="${title}">
	<meta property="og:description" content="${t.intro}">
	<meta property="og:image" content="${new URL("assets/img/coast.webp", process.env.YTT_SITE_URL || "https://yttweak.com/").href}">
	${Object.entries(content)
		.map(([code, page]) => `<link rel="alternate" hreflang="${code}" href="./${page.file}">`)
		.join("\n\t")}
	<link rel="icon" type="image/svg+xml" href="${root}${productLogo}">
	<link rel="stylesheet" href="${root}assets/style/style.css">
	<script src="${root}assets/script/main.js" defer></script>
</head>
<body id="top">
	<header>
		<div class="wrap">
			${logo}
			<nav id="navigation" aria-label="${t.menu}">
				<a href="${home}#features">${t.nav.features}</a>
				<a href="${home}#demo">${t.trial.title}</a>
				<a href="${home}#install">${t.nav.install}</a>
				<a href="${root}changelog/${t.file}">${t.nav.changelog}</a>
				<a href="${root}privacy/${t.file}">${t.privacy}</a>
				<a href="${repo}" target="_blank" rel="noopener noreferrer">GitHub${icon("out")}</a>
			</nav>
			<div class="tools">
				<details class="language">
					<summary>${icon("globe")}<span>${t.language}</span>${icon("down")}</summary>
					<div>
						${Object.entries(content)
							.map(
								([code, page]) =>
									`<a href="./${page.file}" lang="${code}" hreflang="${code}" ${lang === code ? 'aria-current="page"' : ""}>${page.language}${lang === code ? icon("check") : ""}</a>`,
							)
							.join("")}
					</div>
				</details>
				<button id="theme" aria-pressed="false" aria-label="${t.theme}" title="${t.theme}">${icon("moon")}${icon("sun")}</button>
				<button id="menu" aria-expanded="false" aria-controls="navigation" aria-label="${t.menu}">${icon("menu")}${icon("close")}</button>
			</div>
		</div>
	</header>
	${body}
	<footer>
		<div class="wrap">
			${logo}
			<div class="links">
				<a href="${root}functions/${t.file}">${t.help}</a>
				<a href="${root}privacy/${t.file}">${t.privacy}</a>
				<a href="${repo}/issues">${t.issues}</a>
				<a href="https://t.me/YouTubeTweak">Telegram</a>
				<a href="${repo}">${icon("github")}GitHub</a>
			</div>
			<p>${t.independent}</p>
			<a href="${repo}/blob/main/LICENSE">GPL-3.0-only</a>
		</div>
	</footer>
	<aside class="language-hint" hidden>
		${Object.entries(content)
			.filter(([code]) => code !== lang)
			.map(([code, page]) =>
				`<a href="./${page.file}" lang="${code}" hreflang="${code}" hidden>${icon("globe")}${page.switchLanguage}${icon("arrow")}</a>`)
			.join("")}
		<button type="button" aria-label="${t.dismissLanguage}" title="${t.dismissLanguage}">${icon("close")}</button>
	</aside>
</body>
</html>`;
}
