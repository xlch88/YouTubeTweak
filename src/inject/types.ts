import type { Config } from "../defaultConfig";

type ElementHook = (el: HTMLElement, setUpdateListener: (callback: (mutations: MutationRecord[]) => void) => void) => void;

export type Plugin = {
	setup?: () => void;
	enable?: () => void;
	disable?: () => void;

	initPlayer?: (signal: AbortSignal) => void;
	initComments?: ElementHook;
	initGuide?: ElementHook;
	initWatchMetadata?: ElementHook;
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
