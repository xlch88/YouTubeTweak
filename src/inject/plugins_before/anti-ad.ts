import { createLogger } from "../../logger";

import { metadata } from "../shared/player";
const logger = createLogger("anti-ad");

export default () => {
	try {
		localStorage.removeItem("YTTweak-plugin-AntiVideoAD");
	} catch {
		// Blocked site storage must not interrupt player metadata capture.
	}

	Object.defineProperty(window, "ytplayer", {
		configurable: true,
		enumerable: true,
		set(v) {
			logger.debug("window.ytplayer set:", v);

			// hook window.ytplayer.bootstrapPlayerResponse
			Object.defineProperty(v, "bootstrapPlayerResponse", {
				configurable: true,
				enumerable: true,
				set(rsp) {
					if (rsp?.videoDetails?.videoId) {
						metadata.video = rsp;
						logger.debug("Get video metadata:", rsp);
					}

					delete window.ytplayer.bootstrapPlayerResponse;
					window.ytplayer.bootstrapPlayerResponse = rsp;
				},
				get() {
					return undefined;
				},
			});

			delete window.ytplayer;
			window.ytplayer = v;
		},
		get() {
			return undefined;
		},
	});

	Object.defineProperty(window, "ytInitialData", {
		configurable: true,
		enumerable: true,
		set(v) {
			const desktopTopbarRenderer = v?.topbar?.desktopTopbarRenderer;
			const iconImage = desktopTopbarRenderer?.logo?.topbarLogoRenderer?.iconImage;

			const enablePremiumLogo = localStorage.getItem("YTTweak-plugin-PremiumLogo");
			if (enablePremiumLogo && iconImage) {
				logger.debug(enablePremiumLogo ? "PremiumLogo plugin enabled" : "PremiumLogo plugin disabled");
				iconImage.iconType = "YOUTUBE_PREMIUM_LOGO";
			}

			const logoCountryCode = localStorage.getItem("YTTweak-plugin-LogoCountryCode");
			if (logoCountryCode && desktopTopbarRenderer) {
				logger.debug("LogoCountryCode plugin enabled");
				desktopTopbarRenderer.countryCode = logoCountryCode;
			}

			this._ytInitialData = v;

			if (v?.currentVideoEndpoint?.watchEndpoint?.videoId) {
				metadata.videoNext = v;
				logger.debug("Get video next metadata:", v);
			}
		},
		get() {
			return this._ytInitialData;
		},
	});
};
