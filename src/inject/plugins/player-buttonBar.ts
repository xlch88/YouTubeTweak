import config from "../config";
import { videoPlayer } from "../shared/player";
import type { Plugin } from "../types";
import { createBox, refreshFunctionButtonLayout } from "./player-function-buttons";
import { mountInPageFullscreenButton } from "./player-inPageFullscreen";
import { applySpeedButtonCollapseState, mountSpeedButtonStrip } from "./player-speedButton";

let layout: MutationObserver | undefined;

function syncButtonBar() {
	const { buttonBar } = videoPlayer;
	const below =
		videoPlayer.controls &&
		config.get("player.ui.buttonsBelowPlayer") &&
		location.pathname === "/watch" &&
		!document.fullscreenElement &&
		!document.body.classList.contains("yttweak-player-in-page-fullscreen") &&
		document.querySelector(
			"ytd-watch-flexy:not([hidden]):not([fullscreen])[full-bleed-player] > #columns, " +
				"ytd-watch-flexy:not([hidden]):not([fullscreen]) #primary-inner > #below",
		);

	if (below) {
		if (buttonBar?.nextElementSibling === below) return;
		videoPlayer.buttonBar ??= document.createElement("div");
		videoPlayer.buttonBar.id = "yttweak-button-bar";
		below.before(videoPlayer.buttonBar);
	} else {
		if (!buttonBar) return;
		buttonBar.remove();
		videoPlayer.buttonBar = null;
	}

	// Move the existing controls so their event handlers and playback state stay intact.
	createBox();
	mountSpeedButtonStrip();
	mountInPageFullscreenButton();
	refreshFunctionButtonLayout();
	applySpeedButtonCollapseState(true);
}

function watchLayout() {
	layout?.disconnect();
	if (config.get("player.ui.buttonsBelowPlayer") && videoPlayer.controls) {
		layout = new MutationObserver(syncButtonBar);
		layout.observe(document.body, { attributeFilter: ["class"] });
		const watch = document.querySelector("ytd-watch-flexy:not([hidden])");
		if (watch) layout.observe(watch, { attributeFilter: ["fullscreen", "hidden", "full-bleed-player"] });
	}
	syncButtonBar();
}

export default {
	"player.ui.buttonsBelowPlayer": {
		initPlayer(signal) {
			document.addEventListener("fullscreenchange", syncButtonBar, { signal });
			document.addEventListener("yt-navigate-finish", syncButtonBar, { signal });
			signal.addEventListener(
				"abort",
				() => {
					layout?.disconnect();
					layout = undefined;
					videoPlayer.buttonBar?.remove();
					videoPlayer.buttonBar = null;
				},
				{ once: true },
			);
			watchLayout();
		},
		initWatchMetadata: watchLayout,
		videoSrcChange: syncButtonBar,
		enable: watchLayout,
		disable: watchLayout,
	},
} satisfies Record<string, Plugin>;
