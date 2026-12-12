import config from "../config";
import type { Plugin } from "../types";

let restoreLayout: (() => void) | undefined;

function syncLayout(metadata = document.querySelector("ytd-watch-metadata")) {
	const layout = config.get("rollback.playerUI");
	document.body.classList.toggle("yttweak-rollback-player-ui-2026-06-12", layout === "2026-06-12");
	document.body.classList.toggle("yttweak-rollback-player-ui-2026-12-12", layout !== "off");

	// YouTube sizes the video element separately from its CSS container.
	if (metadata && (layout !== "off" || restoreLayout)) {
		requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
	}
	restoreLayout?.();
	restoreLayout = undefined;
	const watch = metadata?.closest("ytd-watch-flexy");
	if (layout === "off" || !watch || !metadata) return;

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
	"rollback.playerUI": {
		initWatchMetadata: syncLayout,
		configUpdate(oldConfig, newConfig) {
			if (oldConfig["rollback.playerUI"] !== newConfig["rollback.playerUI"]) syncLayout();
			return false;
		},
	},
} as Record<string, Plugin>;
