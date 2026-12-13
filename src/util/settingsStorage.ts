import type { Config } from "../defaultConfig";

// These values can grow independently of the fixed-size switches in "settings".
export const separateSettings = [
	"other.customCss.value",
	"comment.blockedUsers",
	"other.logoCountryCode",
	"other.filters.items",
	"other.shortcuts.items",
	"player.settings.subtitleLanguages",
	"comment.neverTranslateLanguages",
] as const satisfies readonly (keyof Config)[];

type Items = Record<string, unknown>;

function isSettingsKey(key: string) {
	return key === "settings" || separateSettings.some((field) => key === field || key.startsWith(field + "."));
}

export function readSettings(items: Items, previous?: Partial<Config>): Partial<Config> {
	const settings: Items = { ...(items.settings as Items) };
	for (const key of separateSettings) {
		const value = items[key];
		if (value === undefined) continue; // Legacy inline setting
		if (typeof value === "string" || Array.isArray(value)) {
			settings[key] = value;
			continue;
		}
		// Sync can deliver chunks in any order. Never expose half a stylesheet or mix two saves.
		const { id, count, json } = (value ?? {}) as { id?: string; count?: number; json?: boolean };
		const parts: string[] = [];
		if (typeof id === "string" && count && Number.isInteger(count) && count <= 512) {
			for (let i = 0; i < count; i++) {
				const part = items[key + "." + i];
				if (!Array.isArray(part) || part[0] !== id || typeof part[1] !== "string") break;
				parts.push(part[1]);
			}
			if (parts.length === count) {
				const text = parts.join("");
				try {
					settings[key] = json ? JSON.parse(text) : text;
					continue;
				} catch {
					// Keep the last complete list.
				}
			}
		}
		if (previous?.[key] !== undefined) settings[key] = previous[key];
	}
	return settings;
}

// Subscribe before the first read. A change received during get() supersedes that key in its snapshot.
export function watchSettings(onChange: (settings: Partial<Config>) => void) {
	const items: Items = {};
	let snapshot: { settings: Partial<Config>; missing: boolean; memory: unknown } | undefined;
	browser.storage.onChanged.addListener((changes, area) => {
		if (area !== "sync") return;
		let changed = false;
		for (const [key, change] of Object.entries(changes)) {
			if (!isSettingsKey(key)) continue;
			items[key] = change.newValue;
			changed = true;
		}
		if (!changed || !snapshot) return;
		snapshot.settings = readSettings(items, snapshot.settings);
		onChange(snapshot.settings);
	});
	return browser.storage.sync.get().then((initial) => {
		for (const [key, value] of Object.entries(initial)) {
			if (isSettingsKey(key) && !Object.hasOwn(items, key)) items[key] = value;
		}
		snapshot = { settings: readSettings(items), missing: items.settings === undefined, memory: initial.memory };
		return snapshot;
	});
}
