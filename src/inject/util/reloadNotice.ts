import { i18n } from "../i18n";
import wirelessRedstone from "@/inject/wirelessRedstone";
import logoUrl from "@/assets/img/logo.svg?url";
import appleLogoUrl from "@/assets/img/logo_apple.svg?url";

export function showReloadNotice(type: "chromeApiOffline" | "reloadOnToggle" | "unavailable") {
	if (window.top !== window) return;

	let container = document.querySelector<HTMLDivElement>("#__yt_tweak_reload_notice");
	if (!container) {
		container = document.createElement("div");
		container.id = "__yt_tweak_reload_notice";
		container.setAttribute("role", "dialog");
		container.setAttribute("aria-live", "polite");
		container.setAttribute("aria-atomic", "true");
		container.setAttribute("aria-labelledby", "__yt_tweak_reload_notice_message");
		container.style.setProperty("--yttweak-notice-logo", `url("${__APP_BRANDING__.isSafari ? appleLogoUrl : logoUrl}")`);
		document.body.appendChild(container);
	}
	container.dataset.noticeType = type === "unavailable" ? "chromeApiOffline" : type;

	const tips = document.createElement("p");
	tips.id = "__yt_tweak_reload_notice_message";
	tips.textContent =
		type === "unavailable"
			? i18n.extension_unavailable
			: type === "chromeApiOffline"
				? i18n.reload_notice_chrome_api_offline.replaceAll("$APP_NAME$", __APP_BRANDING__.displayName)
				: i18n.reload_notice_on_toggle;

	const actions = document.createElement("div");
	actions.className = "actions";

	const reloadCurrentPageButton = document.createElement("button");
	reloadCurrentPageButton.type = "button";
	reloadCurrentPageButton.className = "reload-current";
	reloadCurrentPageButton.textContent = i18n.reload_notice_current_page;
	reloadCurrentPageButton.onclick = () => location.reload();
	actions.appendChild(reloadCurrentPageButton);

	if (type === "reloadOnToggle") {
		const reloadAllYouTubePagesButton = document.createElement("button");
		reloadAllYouTubePagesButton.type = "button";
		reloadAllYouTubePagesButton.className = "reload-all";
		reloadAllYouTubePagesButton.textContent = i18n.reload_notice_all_youtube_pages;
		reloadAllYouTubePagesButton.onclick = () => wirelessRedstone.send("reloadAllYouTubeTabs", true);
		actions.appendChild(reloadAllYouTubePagesButton);
	}

	container.replaceChildren(tips, actions);
}
