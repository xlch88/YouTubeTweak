import { bodyClass } from "../util/helper";
import fetchHooker, { UNCHANGED } from "../fetchHooker";
import config from "../config";
import type { Plugin } from "../types";

export default {
	"other.antiAD.enable": bodyClass("yttweak-anti-ad"),
	"other.antiAD.enableMerch": bodyClass("yttweak-anti-ad-merch"),
	"other.antiAD.enableSurvey": bodyClass("yttweak-anti-ad-survey"),
	"other.premiumLogo.enable": {
		options: {
			reloadOnToggle: true,
		},
		setup() {
			const premiumLogoEnabled = config.get("other.premiumLogo.enable");
			const logoCountryCode = config.get("other.logoCountryCode");
			let needsReload = false;

			if (
				(!premiumLogoEnabled && localStorage.getItem("YTTweak-plugin-PremiumLogo")) ||
				(premiumLogoEnabled && !localStorage.getItem("YTTweak-plugin-PremiumLogo"))
			) {
				premiumLogoEnabled
					? localStorage.setItem("YTTweak-plugin-PremiumLogo", "1")
					: localStorage.removeItem("YTTweak-plugin-PremiumLogo");
				needsReload = true;
			}
			if ((localStorage.getItem("YTTweak-plugin-LogoCountryCode") ?? "") !== logoCountryCode) {
				logoCountryCode
					? localStorage.setItem("YTTweak-plugin-LogoCountryCode", logoCountryCode)
					: localStorage.removeItem("YTTweak-plugin-LogoCountryCode");
				needsReload = true;
			}
			if (needsReload) location.reload();

			if (!premiumLogoEnabled && !logoCountryCode) return;

			for (const endpoint of ["get_watch", "next", "browse"]) {
				fetchHooker.addHook("antiAD-" + endpoint, {
					match: "/youtubei/v1/" + endpoint,
					mutator: true,
					handler(data: any) {
						const topbar = (endpoint === "get_watch" ? data?.[1]?.watchNextResponse : data)?.topbar?.desktopTopbarRenderer;
						if (!topbar) return UNCHANGED;
						const icon = topbar.logo?.topbarLogoRenderer?.iconImage;
						let changed = false;
						if (premiumLogoEnabled && icon && icon.iconType !== "YOUTUBE_PREMIUM_LOGO") {
							icon.iconType = "YOUTUBE_PREMIUM_LOGO";
							changed = true;
						}
						if (logoCountryCode && topbar.countryCode !== logoCountryCode) {
							topbar.countryCode = logoCountryCode;
							changed = true;
						}
						return changed ? data : UNCHANGED;
					},
				});
			}
		},
		enable() {
			localStorage.setItem("YTTweak-plugin-PremiumLogo", "1");
		},
		disable() {
			localStorage.removeItem("YTTweak-plugin-PremiumLogo");
		},
	},
	"other.logoCountryCode": {
		options: {
			reloadOnToggle: true,
		},
		enable() {
			localStorage.setItem("YTTweak-plugin-LogoCountryCode", config.get("other.logoCountryCode"));
		},
		disable() {
			localStorage.removeItem("YTTweak-plugin-LogoCountryCode");
		},
	},
} as Record<string, Plugin>;
