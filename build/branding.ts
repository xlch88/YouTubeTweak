export type Target = "chrome" | "edge" | "firefox" | "safari";

export function getBranding({ browser, command }: { browser: Target; command: "serve" | "build" }) {
	const isSafari = browser === "safari" || (browser === "chrome" && command === "serve" && process.env.YTT_BRAND === "safari");
	return {
		isSafari,
		displayName: "YouTweak",
	};
}
