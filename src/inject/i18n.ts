import { injectMessages, type InjectMessages } from "../../build/injectMessages";
import en from "../assets/i18n/en-US.json";

// WXT embeds only the selected English strings. Unbundled tests use the same selection.
export const i18n = typeof __INJECT_MESSAGES__ === "undefined" ? injectMessages(en) : __INJECT_MESSAGES__;

export function applyMessages(messages?: Partial<InjectMessages>) {
	if (!messages) return;
	for (const key of Object.keys(i18n) as (keyof InjectMessages)[]) {
		const value = messages[key];
		if (typeof value === "string" && value) i18n[key] = value;
	}
}
