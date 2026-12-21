import { defineContentScript } from "wxt/utils/define-content-script";
import mainWorld from "../inject/mainWorld";

export default defineContentScript({
	world: "MAIN",
	allFrames: true,
	runAt: "document_start",
	matches: ["*://*.youtube.com/*"],
	excludeMatches: ["*://*.youtube.com/live_chat*"],
	registration: "manifest",
	main: mainWorld,
});
