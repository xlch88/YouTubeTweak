import type { CoreMessages, MetronomeMessages, InjectMessages } from "../../build/injectMessages";

declare global {
	const __INJECT_MESSAGES__: CoreMessages;
	const __METRONOME_MESSAGES__: MetronomeMessages;
	const __METRONOME_KEYS__: (keyof MetronomeMessages)[];
	const __PRELOAD_METRONOME__: boolean;
	var browser: Omit<typeof chrome, "i18n"> & {
		i18n: Omit<typeof chrome.i18n, "getMessage"> & {
			getMessage(messageName: keyof InjectMessages, substitutions?: string | string[]): string;
		};
	};
	interface ImportMetaEnv {
		readonly FIREFOX: boolean;
	}
}
