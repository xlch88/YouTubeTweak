import { classicGuide, sidebarStorageKey, type GuideData } from "../util/classicGuide";
import { showReloadNotice } from "../util/reloadNotice";
import config from "../config";
import type { Plugin } from "../types";
import { bodyClass } from "../util/helper";

type LayoutElement = Element & {
	polymerController?: {
		[key: string]: unknown;
		setProperties?: (values: Record<string, boolean>, includeReadOnly: boolean) => void;
		maybeHideStructuredDescriptionPanel?: () => void;
	};
};

let restoreLayout: (() => void) | undefined;
let resizeTimer: number | undefined;

function resizePlayer() {
	// YouTube sizes the video separately. Background tabs can suspend animation frames.
	window.clearTimeout(resizeTimer);
	resizeTimer = window.setTimeout(() => window.dispatchEvent(new Event("resize")), 0);
}

const panelObserver = new MutationObserver(resizePlayer);
// YouTube can add or replace the title row after the metadata element is mounted.
const metadataObserver = new ResizeObserver(([{ target }]) => {
	const watch = target.closest<HTMLElement>("ytd-watch-flexy");
	const titleHeight = target.querySelector<HTMLElement>("#title-row")?.offsetHeight;
	if (!watch || !titleHeight) return;
	const height = `${titleHeight}px`;
	if (watch.style.getPropertyValue("--yttweak-watch-title-height") === height) return;
	watch.style.setProperty("--yttweak-watch-title-height", height);
	resizePlayer();
});

function syncPlayerSize(metadata: Element | null) {
	panelObserver.disconnect();
	metadataObserver.disconnect();
	if (!metadata) return;
	const watch = metadata.closest<HTMLElement>("ytd-watch-flexy");
	if (!watch) return;
	const enabled = config.get("rollback.compactList") || config.get("rollback.description");
	if (enabled) panelObserver.observe(watch, { attributeFilter: ["fixed-panel-expanded"] });
	if (enabled && config.get("rollback.playerSpacing") === "fixed") {
		watch.style.setProperty("--yttweak-bottom-gap", `${config.get("rollback.bottomGap")}px`);
	} else {
		watch.style.removeProperty("--yttweak-bottom-gap");
	}
	if (enabled && config.get("rollback.playerSpacing") === "avatar") {
		metadataObserver.observe(metadata);
	} else {
		watch.style.removeProperty("--yttweak-watch-title-height");
	}
	resizePlayer();
}

function syncCompactList(metadata = document.querySelector("ytd-watch-metadata")) {
	const enabled = config.get("rollback.compactList");
	const changed = document.body.classList.contains("yttweak-rollback-compact-recommendations") !== enabled;
	document.body.classList.toggle("yttweak-rollback-compact-recommendations", enabled);
	if (enabled || changed) syncPlayerSize(metadata);
}

function syncDescription(metadata = document.querySelector<LayoutElement>("ytd-watch-metadata")) {
	const enabled = config.get("rollback.description");
	document.body.classList.toggle("yttweak-rollback-description", enabled);
	if (enabled || restoreLayout) syncPlayerSize(metadata);
	restoreLayout?.();
	restoreLayout = undefined;
	const watch = metadata?.closest<LayoutElement>("ytd-watch-flexy");
	if (!enabled || !watch || !metadata) return;

	// Return to recommendations first so YouTube releases the inline comments.
	if (watch.hasAttribute("fixed-panel-expanded")) watch.querySelector<HTMLButtonElement>("#fixed-side-menu button")?.click();

	const panelProperties = ["fixedDefaultPanels", "showFixedSideMenu"];
	const metadataProperties = {
		"enable-top-right-watch-metadata": "enableTopRightWatchMetadata",
		"enable-single-line-title-metadata": "enableSingleLineTitleMetadata",
		"enable-sd-ep-open-on-title-click": "enableSdEpOpenOnTitleClick",
		"larger-item-wrap": null, // Styling only.
	};
	const originalMetadata: Record<string, boolean> = {};
	const changed = new Set<string>();
	const apply = () => {
		const controller = watch.polymerController;
		for (const key of panelProperties) {
			if (controller?.[key] === true) {
				changed.add(key);
				controller[key] = false;
			}
		}

		// Polymer uses these computed properties to create the info row and handle title clicks.
		const details = metadata.polymerController;
		const overrides: Record<string, boolean> = {};
		for (const [name, key] of Object.entries(metadataProperties)) {
			if (key && details?.setProperties && details[key] === true) {
				originalMetadata[key] = true;
				overrides[key] = false;
			} else if (metadata.hasAttribute(name)) {
				changed.add(name);
				metadata.removeAttribute(name);
			}
		}
		if (Object.keys(overrides).length) details?.setProperties?.(overrides, true);

		// Let YouTube release an already open description, including its reserved sidebar space.
		if (details?.isTwoColumns && details.hasInlineStructuredDescription && watch.hasAttribute("engagement-panel-expanded")) {
			const panel = watch.querySelector<LayoutElement>(
				'#secondary [target-id="engagement-panel-structured-description"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]',
			);
			panel?.polymerController?.maybeHideStructuredDescriptionPanel?.();
		}
	};
	const observer = new MutationObserver(apply);
	observer.observe(watch, { attributeFilter: ["fixed-default-panels", "show-fixed-side-menu", "engagement-panel-expanded"] });
	observer.observe(metadata, { attributeFilter: Object.keys(metadataProperties) });
	apply();

	restoreLayout = () => {
		observer.disconnect();
		const controller = watch.polymerController;
		const details = metadata.polymerController;
		if (details?.isTwoColumns && Object.keys(originalMetadata).length) details.setProperties?.(originalMetadata, true);
		// Another video can reuse this element with a different owner layout.
		if (details?.largerItemWrap === false) changed.delete("larger-item-wrap");
		for (const key of changed) {
			if (controller && panelProperties.includes(key)) controller[key] = true;
			else metadata.setAttribute(key, "");
		}
	};
}

// The synchronous bootstrap runs before extension storage is available.
function syncSidebarSetting(enabled: boolean) {
	if (location.hostname !== "www.youtube.com" || window !== window.top) return false;
	if ((localStorage.getItem(sidebarStorageKey) === "1") === enabled) return false;
	if (enabled) localStorage.setItem(sidebarStorageKey, "1");
	else localStorage.removeItem(sidebarStorageKey);
	return true;
}

export default {
	"rollback.sidebar": {
		options: { reloadOnToggle: true },
		setup() {
			if (syncSidebarSetting(config.get("rollback.sidebar"))) showReloadNotice("reloadOnToggle");
		},
		configUpdate(previous, next) {
			if (previous["rollback.sidebar"] !== next["rollback.sidebar"]) syncSidebarSetting(next["rollback.sidebar"]);
			return false;
		},
		initGuide(element, onUpdate) {
			const guide = element as HTMLElement & { data?: GuideData };
			const apply = () => {
				if (!guide.data || guide.matches("[fox-layout], [rail]") || !config.get("rollback.sidebar")) return;
				const next = classicGuide(guide.data);
				if (next !== guide.data) guide.data = next;
			};
			onUpdate(apply);
			apply();
		},
	},
	"rollback.description": {
		initWatchMetadata: syncDescription,
		enable: syncDescription,
		disable: syncDescription,
	},
	"rollback.compactList": {
		initWatchMetadata: syncCompactList,
		enable: syncCompactList,
		disable: syncCompactList,
		configUpdate(previous, next) {
			if (
				(next["rollback.compactList"] || next["rollback.description"]) &&
				(previous["rollback.playerSpacing"] !== next["rollback.playerSpacing"] ||
					previous["rollback.bottomGap"] !== next["rollback.bottomGap"])
			) {
				syncPlayerSize(document.querySelector("ytd-watch-metadata"));
			}
			return false;
		},
	},
	"rollback.titleFont": bodyClass("yttweak-rollback-title-font"),
} as Record<string, Plugin>;
