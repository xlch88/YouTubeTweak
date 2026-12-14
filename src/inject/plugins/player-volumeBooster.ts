import { stepVolumeMultiplier, volumeMultiplierLabel, volumeMultipliers } from "../../util/volumeBooster";
import config from "../config";
import { activePlayer, videoPlayer } from "../shared/player";
import { ensureAudioChain, releaseAudioChain } from "../shared/audio";
import { createBox, updateFunctionButtonCollapseAnchor, updateFuncBtnStatus, yttBtnBox } from "./player-function-buttons";
import { touchPlayer } from "../util/helper";

import type { Plugin } from "../types";

const DEFAULT_MULTIPLIER = 2;
const BODY_CONTROL_CLASS = "yttweak-player-enable-volume-booster";

let boosterButton: HTMLSpanElement | null = null;
let boosterControlVisible = false;

function getConfiguredMultiplier() {
	const value = config.get("player.settings.volumeBoosterMultiplier");
	if (!volumeMultipliers.includes(value)) return DEFAULT_MULTIPLIER;
	return value < 1 && !config.get("player.settings.allowVolumeReduction") ? 1.25 : value;
}

export function getBoosterLabel() {
	return volumeMultiplierLabel(
		config.get("player.settings.volumeBooster"),
		getConfiguredMultiplier(),
		config.get("player.settings.allowVolumeReduction"),
	);
}

function setBoosterControlVisible(visible: boolean) {
	document.body.classList.toggle(BODY_CONTROL_CLASS, visible);

	if (boosterControlVisible === visible) {
		return;
	}

	boosterControlVisible = visible;
	updateFuncBtnStatus(visible);
}

function updateButtonState() {
	if (!boosterButton) {
		return;
	}

	const isEnabled = config.get("player.settings.volumeBooster");
	const multiplier = getBoosterLabel();
	const buttonText = `Volume booster ${isEnabled ? "on" : "off"} (${multiplier}x)\n\n🖱Use the mouse wheel to control:\n - Increase by 0.25x upwards\n - Decrease by 0.25x downwards`;

	boosterButton.classList.toggle("yttweak-volume-booster-active", isEnabled);
	boosterButton.setAttribute("text", `${multiplier}x`);
	boosterButton.setAttribute("aria-pressed", String(isEnabled));
	boosterButton.title = buttonText;
}

export async function syncBoosterState() {
	updateButtonState();

	if (!config.get("player.settings.volumeBooster")) {
		releaseAudioChain();
		return;
	}

	const chain = await ensureAudioChain(activePlayer.videoStream);
	if (!chain || chain.video !== activePlayer.videoStream || !config.get("player.settings.volumeBooster")) {
		return;
	}

	const multiplier = getConfiguredMultiplier();
	chain.gain.gain.setValueAtTime(multiplier, chain.context.currentTime);
}

function stepBoosterMultiplier(direction: 1 | -1) {
	const current = config.get("player.settings.volumeBooster") ? getConfiguredMultiplier() : 1;
	const next = stepVolumeMultiplier(current, direction, config.get("player.settings.allowVolumeReduction"));
	if (next === current) return;
	// Keep the last preset for clicking the button back on.
	config.setMany(
		next === 1
			? { "player.settings.volumeBooster": false }
			: {
					"player.settings.volumeBooster": true,
					"player.settings.volumeBoosterMultiplier": next,
				},
	);
	void syncBoosterState();
}

export async function toggleVolumeBooster() {
	const nextState = !config.get("player.settings.volumeBooster");
	config.set("player.settings.volumeBooster", nextState);
	await syncBoosterState();
	return { enabled: nextState, multiplier: getConfiguredMultiplier() };
}

export function adjustVolumeBooster(direction: 1 | -1) {
	stepBoosterMultiplier(direction);
	return {
		enabled: Boolean(config.get("player.settings.volumeBooster")),
		multiplier: getConfiguredMultiplier(),
	};
}

function mountBoosterButton() {
	createBox();

	if (!yttBtnBox) {
		return;
	}

	if (!boosterButton) {
		boosterButton = document.createElement("span");
		boosterButton.className = "yttweak-function-button-volume-booster";
		boosterButton.setAttribute("role", "button");
		boosterButton.setAttribute("aria-label", "Toggle volume booster");
		boosterButton.onclick = (event) => {
			event.preventDefault();
			event.stopPropagation();
			touchPlayer();

			void toggleVolumeBooster();
		};
		boosterButton.onwheel = (event) => {
			event.preventDefault();
			event.stopPropagation();
			touchPlayer();
			if (!event.deltaY) {
				return;
			}
			stepBoosterMultiplier(event.deltaY < 0 ? 1 : -1);
		};
	}

	if (boosterButton.parentElement !== yttBtnBox) {
		yttBtnBox.appendChild(boosterButton);
	}

	updateFunctionButtonCollapseAnchor();
	updateButtonState();
}

function initPlayer(signal: AbortSignal) {
	mountBoosterButton();
	videoPlayer.videoStream?.addEventListener("play", syncBoosterState, { signal });
	videoPlayer.videoStream?.addEventListener("loadedmetadata", syncBoosterState, { signal });
	videoPlayer.videoStream?.addEventListener("ended", syncBoosterState, { signal });
	void syncBoosterState();
}

function refreshVolumeBoosterUi() {
	setBoosterControlVisible(config.get("player.ui.enableVolumeBooster"));
	mountBoosterButton();
	void syncBoosterState();
}

export default {
	"player.ui.enableVolumeBooster": {
		initPlayer,
		enable() {
			setBoosterControlVisible(true);
			mountBoosterButton();
			updateButtonState();
		},
		disable() {
			setBoosterControlVisible(false);
			updateButtonState();
		},
		configUpdate(oldConfig, newConfig) {
			const uiChanged = oldConfig["player.ui.enableVolumeBooster"] !== newConfig["player.ui.enableVolumeBooster"];
			const enabledChanged = oldConfig["player.settings.volumeBooster"] !== newConfig["player.settings.volumeBooster"];
			const multiplierChanged =
				oldConfig["player.settings.volumeBoosterMultiplier"] !== newConfig["player.settings.volumeBoosterMultiplier"];

			if (
				uiChanged ||
				enabledChanged ||
				multiplierChanged ||
				oldConfig["player.settings.allowVolumeReduction"] !== newConfig["player.settings.allowVolumeReduction"]
			) {
				refreshVolumeBoosterUi();
			}

			return false;
		},
		videoSrcChange() {
			refreshVolumeBoosterUi();
		},
	},
	"player.settings.volumeBooster": {
		enable() {
			void syncBoosterState();
		},
		disable() {
			void syncBoosterState();
		},
		configUpdate(oldConfig, newConfig) {
			const multiplierChanged =
				oldConfig["player.settings.volumeBoosterMultiplier"] !== newConfig["player.settings.volumeBoosterMultiplier"];

			if (multiplierChanged) {
				void syncBoosterState();
			}

			return false;
		},
	},
} as Record<string, Plugin>;
