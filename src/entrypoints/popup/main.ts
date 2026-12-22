import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import "./style/global.scss";
import "./style/elements.scss";
import { initI18n } from "./util/i18n";

declare global {
	const __APP_INFO__: { version: string; build: string; commit: { id: string; url: string } };
	const __APP_BRANDING__: { isSafari: boolean; displayName: string; compactName: string };
	interface Window {
		__APP_INFO__: typeof __APP_INFO__;
		browser: typeof browser;
	}
}

window.__APP_INFO__ = {
	...__APP_INFO__,
	// A running dev server may still inject "YYYY-MM-DD HH:mm:ss +08:00".
	build: new Date(__APP_INFO__.build.replace(" ", "T").replace(" ", "")).toISOString().replace(/\.\d{3}Z$/, "Z"),
	version: browser.runtime.getManifest().version,
};
document.title = __APP_BRANDING__.compactName;
document.documentElement.classList.toggle("apple-branding", __APP_BRANDING__.isSafari);

// Chrome dismisses an open picker before click, then label activation would reopen it.
if (CSS.supports("appearance: base-select") && CSS.supports("selector(select:open)")) {
	let closingLabel: HTMLLabelElement | null = null;
	document.addEventListener(
		"pointerdown",
		(event) => {
			closingLabel = null;
			if (event.button !== 0 || !(event.target instanceof Element)) return;
			const label = event.target.closest("label, select, a, button, input, textarea");
			if (label instanceof HTMLLabelElement && label.control?.matches("select:open")) closingLabel = label;
		},
		true,
	);
	document.addEventListener(
		"click",
		(event) => {
			if (closingLabel && event.detail && event.target instanceof Element && event.target.closest("label") === closingLabel) {
				event.preventDefault();
			}
			closingLabel = null;
		},
		true,
	);
}

const app = createApp(App);
const pinia = createPinia();

if (import.meta.env.DEV) app.config.performance = true;

app.use(pinia);

initI18n().then((i18n) => {
	app.use(i18n);
	app.mount("#app");
	document.querySelector("body > .loading")?.remove();
});
