import type { Config } from "../defaultConfig";

// These values can grow independently of the fixed-size switches in "settings".
export const separateSettings = [
	"other.customCss.value",
	"comment.blockedUsers",
	"other.logoCountryCode",
	"other.filters.items",
	"other.shortcuts.items",
	"player.settings.subtitleSourceLanguages",
	"player.settings.subtitleLanguages",
	"player.settings.secondaryLanguages",
	"comment.neverTranslateLanguages",
] as const satisfies readonly (keyof Config)[];

type Items = Record<string, unknown>;

export function isSettingsKey(key: string) {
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
export function watchSettings(onChange: (settings: Partial<Config>) => void, onError?: (error: unknown) => void) {
	let items: Items = {};
	let revision = 0;
	const snapshot = { refresh, settings: {} as Partial<Config>, missing: false, memory: undefined as unknown };
	let loaded = false;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;

	// Safari may deliver storage changes to the background but skip the isolated world.
	async function refresh() {
		if (!loaded) return;
		const read = ++revision;
		const latest = await browser.storage.sync.get();
		if (read !== revision) return;
		items = Object.fromEntries(Object.entries(latest).filter(([key]) => isSettingsKey(key)));
		snapshot.missing = items.settings === undefined;
		const next = readSettings(items, snapshot.settings);
		if (JSON.stringify(next) === JSON.stringify(snapshot.settings)) return;
		snapshot.settings = next;
		onChange(next);
	}

	async function load() {
		retry = undefined;
		let initial: Items;
		try {
			initial = await browser.storage.sync.get();
		} catch (error) {
			// Storage unavailable is not a fresh install. Wait for a complete read before sending text for translation.
			if (!failures) {
				onError?.(error);
				snapshot.settings = {
					"comment.autoTranslate": false,
					"translate.enable.videoTitle": false,
					"translate.enable.videoListTitle": false,
					"translate.enable.videoDescription": false,
					"translate.enable.videoSummary": false,
					"translate.enable.lyrics": false,
					"player.settings.subtitleTranslation": false,
					"player.settings.secondaryEnabled": false,
				};
			}
			retry = setTimeout(load, Math.min(1000 * 2 ** failures++, 60000));
			return snapshot;
		}

		for (const [key, value] of Object.entries(initial)) {
			if (isSettingsKey(key) && !Object.hasOwn(items, key)) items[key] = value;
		}
		snapshot.settings = readSettings(items);
		snapshot.missing = items.settings === undefined;
		snapshot.memory = initial.memory;
		loaded = true;
		if (failures) onChange(snapshot.settings);
		return snapshot;
	}

	browser.storage.onChanged.addListener((changes, area) => {
		if (area !== "sync") return;
		let changed = false;
		for (const [key, change] of Object.entries(changes)) {
			if (!isSettingsKey(key)) continue;
			items[key] = change.newValue;
			changed = true;
		}
		if (!changed) return;
		revision++;
		if (!loaded) {
			if (retry !== undefined) {
				clearTimeout(retry);
				void load();
			}
			return;
		}
		snapshot.settings = readSettings(items, snapshot.settings);
		onChange(snapshot.settings);
	});
	return load();
}
