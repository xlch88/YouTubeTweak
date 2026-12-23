import { ref } from "vue";
import appleLogo from "@/assets/img/logo_apple.svg";
import logo from "@/assets/img/logo.svg";

export const branding = {
	...__APP_BRANDING__,
	website: __APP_BRANDING__.isSafari ? "https://pineapple.youtweak.org" : "https://youtweak.org",
	logo: __APP_BRANDING__.isSafari ? appleLogo : logo,
	siteName: __APP_BRANDING__.isSafari ? "WhoTube" : "YouTube",
};
export const params = new URLSearchParams(location.search);
export const sourceRevision = ref(0);
// Unapplied edits live only for this settings window and never cross YouTube origins.
export const experimentEdits = new Map<string, Record<string, boolean | null>>();

export { watchVideoId } from "@/util/watchVideoId";

export async function getActiveTab() {
	const sourceWindow = params.get("sourceWindow");
	const [tab] = await browser.tabs.query({
		active: true,
		...(sourceWindow ? { windowId: Number(sourceWindow) } : { currentWindow: true }),
	});
	return tab;
}
