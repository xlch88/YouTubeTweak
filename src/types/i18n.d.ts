import "wxt/browser";
import type { CoreMessages, MetronomeMessages, InjectMessages } from "../../build/injectMessages";

declare global {
	const __INJECT_MESSAGES__: CoreMessages;
	const __METRONOME_MESSAGES__: MetronomeMessages;
	const __METRONOME_KEYS__: (keyof MetronomeMessages)[];
}

declare module "wxt/browser" {
	interface WxtI18n {
		getMessage(messageName: keyof InjectMessages, substitutions?: string | string[]): string;
	}
}
