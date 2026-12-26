import config from "../config";
import { appBannerKey, supportsAppBanner } from "../plugins_before/app-banner";
import type { Plugin } from "../types";
import { showReloadNotice } from "../util/reloadNotice";

function syncAppBanner(enabled: boolean) {
	if ((localStorage.getItem(appBannerKey) === "1") === enabled) return false;
	if (enabled) localStorage.setItem(appBannerKey, "1");
	else localStorage.removeItem(appBannerKey);
	return true;
}

const plugins: Record<string, Plugin> = {};
if (supportsAppBanner) {
	plugins["other.antiAD.hideAppBanner"] = {
		options: { reloadOnToggle: true },
		setup() {
			if (syncAppBanner(config.get("other.antiAD.hideAppBanner"))) showReloadNotice("reloadOnToggle");
		},
		configUpdate(previous, next) {
			if (previous["other.antiAD.hideAppBanner"] !== next["other.antiAD.hideAppBanner"])
				syncAppBanner(next["other.antiAD.hideAppBanner"]);
			return false;
		},
	};
}
export default plugins;
