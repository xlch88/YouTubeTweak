import type { Config } from "../defaultConfig";

export type MetronomeLabels = Record<
	"name" | "auto" | "meter" | "division" | "first" | "volume" | "preview" | "mute" | "disable" | "listening" | "waiting" | "speed",
	string
>;

export type Plugin = {
	setup?: () => void;
	enable?: () => void;
	disable?: () => void;

	initPlayer?: (signal: AbortSignal) => void;
	initComments?: (el: HTMLElement, setUpdateListener: (callback: (mutations: MutationRecord[]) => void) => void) => void;
	initWatchMetadata?: (el: HTMLElement, setUpdateListener: (callback: (mutations: MutationRecord[]) => void) => void) => void;
	configUpdate?: (oldConfig: Config, newConfig: Config) => boolean;
	videoSrcChange?: (oldValue: string | null, newValue: string | null) => void;

	options?: {
		reloadOnToggle?: boolean;
	};
};

// Extend the Window interface to include the yt property
declare global {
	interface Window {
		yt?: any;
		ytplayer?: any;
	}
}
