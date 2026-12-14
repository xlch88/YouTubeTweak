import { createLogger } from "../../logger";
import config from "../config";
import { activePlayer } from "../shared/player";

import type { Plugin } from "../types";

const logger = createLogger("player-lockQuality");

const qualityList = ["highres", "hd2160", "hd1440", "hd1080", "hd720", "large", "medium", "small", "tiny"];
let pageUrl = window.location.href;

export function setQuality() {
	if (!config.get("player.settings.lockQuality")) return true;

	const qualityLevels = activePlayer.player?.getAvailableQualityLevels?.() || [];
	logger.info("available quality levels:", qualityLevels);

	let toQuality: string | null = config.get("player.settings.lockQuality.value");
	toQuality = qualityList.slice(qualityList.indexOf(toQuality)).find((q) => qualityLevels.includes(q)) || null;

	if (toQuality) {
		activePlayer.player?.setPlaybackQuality(toQuality);
		activePlayer.player?.setPlaybackQualityRange(toQuality);
	}
	logger.info("set playback quality", toQuality);
	return Boolean(toQuality);
}

export default {
	"player.settings.lockQuality": {
		enable() {
			if (!activePlayer.player) return;
			setQuality();
		},
		initPlayer() {
			if (!config.get("player.settings.lockQuality")) return;
			setQuality();
		},
		videoSrcChange(oldValue, newValue) {
			if (newValue && pageUrl !== window.location.href) {
				pageUrl = window.location.href;
				setQuality();
			}
		},
		configUpdate(oldConfig, newConfig) {
			return oldConfig["player.settings.lockQuality.value"] !== newConfig["player.settings.lockQuality.value"];
		},
	},
} as Record<string, Plugin>;
