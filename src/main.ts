import "./styles/index.scss";
import { launchDemo } from "./demo.ts";
import { initFeed, matchBrowser } from "./home.ts";
import { loadChangelog } from "./changelog.ts";

if (document.location?.pathname.endsWith("/index.html") && /^https?:$/.test(location.protocol)) {
	history.replaceState(history.state, "", "./" + location.search + location.hash);
}

const theme = document.querySelector<HTMLButtonElement>("#theme")!;
const menu = document.querySelector<HTMLButtonElement>("#menu")!;
const language = document.querySelector<HTMLDetailsElement>(".language")!;

function setDarkMode(dark: boolean) {
	document.documentElement.classList.toggle("dark", dark);
	theme.setAttribute("aria-pressed", String(dark));
}

const hint = document.querySelector<HTMLElement>(".language-hint")!;
let dismissed = false;
try {
	setDarkMode(localStorage.getItem("ytt-theme") === "dark");
	dismissed = localStorage.getItem("ytt-language-dismissed") === "1";
} catch {
	// Local files and private windows may not have storage.
}

if (typeof navigator !== "undefined" && navigator.language) {
	const links = document.querySelectorAll<HTMLAnchorElement>("a[hreflang]");
	function syncLanguageLinks() {
		for (const link of links) {
			link.search = location.search;
			link.hash = location.hash;
		}
	}
	syncLanguageLinks();
	window.addEventListener("hashchange", syncLanguageLinks);

	if (!dismissed) {
		const preferred = (navigator.languages?.length ? navigator.languages : [navigator.language])
			.map((tag) => tag.toLowerCase().split("-")[0])
			.find((code) => ["en", "zh", "ja"].includes(code));
		const target = preferred && hint.querySelector<HTMLAnchorElement>(`a[hreflang|="${preferred}"]`);
		if (target) {
			target.hidden = false;
			hint.hidden = false;
			hint.querySelector("button")!.onclick = () => {
				hint.hidden = true;
				try {
					localStorage.setItem("ytt-language-dismissed", "1");
				} catch {
					// Dismiss for this page even if storage is blocked.
				}
			};
		}
	}
}

theme.onclick = () => {
	setDarkMode(!document.documentElement.classList.contains("dark"));
	try {
		localStorage.setItem("ytt-theme", document.documentElement.classList.contains("dark") ? "dark" : "light");
	} catch {
		// Keep the in-page choice even when it cannot be persisted.
	}
};

menu.onclick = () => menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", (event) => {
	if (!language.contains(event.target as Node)) language.open = false;
	if (!menu.contains(event.target as Node)) menu.setAttribute("aria-expanded", "false");
});
document.addEventListener("keydown", (event) => {
	if (event.key !== "Escape") return;
	if (language.open) {
		language.open = false;
		language.querySelector("summary")!.focus();
	}
	if (menu.getAttribute("aria-expanded") === "true") {
		menu.setAttribute("aria-expanded", "false");
		menu.focus();
	}
});

const historyPage = document.querySelector<HTMLElement>(".history");
if (historyPage) loadChangelog(historyPage);

const install = document.querySelector<HTMLAnchorElement>(".hero [data-add]");
if (install) matchBrowser(install);

const feed = document.querySelector<HTMLElement>(".feed");
if (feed) initFeed(feed);

const launch = document.querySelector<HTMLButtonElement>("#demo button");
if (launch) launch.onclick = () => launchDemo(launch);
