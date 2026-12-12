import type { ConfigEnv } from "wxt";

export function getBranding({ browser, command }: ConfigEnv) {
	const isSafari = browser === "safari" || (browser === "chrome" && command === "serve" && process.env.YTT_BRAND === "safari");
	return {
		isSafari,
		displayName: isSafari ? "YouTweak" : "YouTube Tweak",
		compactName: isSafari ? "YouTweak" : "YouTubeTweak",
	};
}
