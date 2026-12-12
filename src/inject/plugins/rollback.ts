import config from "../config";
import type { Plugin } from "../types";

let restoreLayout: (() => void) | undefined;
let resizeTimer: number | undefined;

function resizePlayer() {
	// YouTube sizes the video separately. Background tabs can suspend animation frames.
	window.clearTimeout(resizeTimer);
	resizeTimer = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 0);
}

const panelObserver = new MutationObserver(resizePlayer);
function syncCompactList(metadata = document.querySelector("ytd-watch-metadata")) {
	const enabled = config.get("rollback.compactList");
	const changed = document.body.classList.contains("yttweak-rollback-compact-recommendations") !== enabled;
	document.body.classList.toggle("yttweak-rollback-compact-recommendations", enabled);
	panelObserver.disconnect();
	const watch = metadata?.closest("ytd-watch-flexy");
	if (enabled && watch) panelObserver.observe(watch, { attributeFilter: ["fixed-panel-expanded"] });
	if (watch && (enabled || changed)) resizePlayer();
}

function syncDescription(metadata = document.querySelector("ytd-watch-metadata")) {
	const enabled = config.get("rollback.description");
	document.body.classList.toggle("yttweak-rollback-description", enabled);
	if (metadata && (enabled || restoreLayout)) resizePlayer();
	restoreLayout?.();
	restoreLayout = undefined;
	const watch = metadata?.closest("ytd-watch-flexy");
	if (!enabled || !watch || !metadata) return;

	// Return to recommendations first so YouTube releases the inline comments.
	if (watch.hasAttribute("fixed-panel-expanded")) watch.querySelector<HTMLButtonElement>("#fixed-side-menu button")?.click();

	const controller = (watch as Element & { polymerController?: Record<string, boolean> }).polymerController;
	const panelProperties = ["fixedDefaultPanels", "showFixedSideMenu"];
	const metadataAttributes = [
		"enable-top-right-watch-metadata",
		"enable-single-line-title-metadata",
		"enable-sd-ep-open-on-title-click",
		"larger-item-wrap",
	];
	const changed = new Set<string>();
	const apply = () => {
		for (const key of panelProperties) {
			if (controller?.[key] === true) {
				changed.add(key);
				controller[key] = false;
			}
		}
		for (const name of metadataAttributes) {
			if (metadata.hasAttribute(name)) {
				changed.add(name);
				metadata.removeAttribute(name);
			}
		}
	};
	const observer = new MutationObserver(apply);
	observer.observe(watch, { attributeFilter: ["fixed-default-panels", "show-fixed-side-menu"] });
	observer.observe(metadata, { attributeFilter: metadataAttributes });
	apply();

	restoreLayout = () => {
		observer.disconnect();
		for (const key of changed) {
			if (controller && panelProperties.includes(key)) controller[key] = true;
			else metadata.setAttribute(key, "");
		}
	};
}

export default {
	"rollback.description": {
		initWatchMetadata: syncDescription,
		enable: syncDescription,
		disable: syncDescription,
	},
	"rollback.compactList": {
		initWatchMetadata: syncCompactList,
		enable: syncCompactList,
		disable: syncCompactList,
	},
} as Record<string, Plugin>;
