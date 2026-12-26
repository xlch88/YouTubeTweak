import { detectTelemetryOS } from "@/util/telemetry";

export const appBannerKey = "YTTweak-plugin-HideAppBanner";
export const supportsAppBanner = __APP_BRANDING__.isSafari && window === window.top && detectTelemetryOS() === "ipados";

export default function initAppBanner() {
	if (!supportsAppBanner) return;
	try {
		if (localStorage.getItem(appBannerKey) !== "1") return;
	} catch {
		return;
	}

	// Safari reads the Smart App Banner while parsing the head. Universal Links are independent of this tag.
	const selector = 'meta[name="apple-itunes-app" i]';
	const remove = () => {
		for (const tag of document.querySelectorAll(selector)) tag.remove();
	};
	remove();
	if (document.readyState !== "loading" || document.body) return;
	const observer = new MutationObserver(() => {
		remove();
		if (document.body) observer.disconnect();
	});
	observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["name"] });
	document.addEventListener("DOMContentLoaded", () => observer.disconnect(), { once: true });
}
