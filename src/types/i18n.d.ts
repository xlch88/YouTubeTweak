import "wxt/browser";
import type { InjectMessages } from "../../build/injectMessages";

declare global {
	const __INJECT_MESSAGES__: InjectMessages;
}

declare module "wxt/browser" {
	interface WxtI18n {
		getMessage(messageName: keyof InjectMessages, substitutions?: string | string[]): string;
	}
}
