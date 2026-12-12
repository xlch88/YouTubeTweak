import { defineStore } from "pinia";
import defaultConfig, { type Config } from "@/defaultConfig";
import { isMemoryReply, PartialImportError, type MemoryRequest } from "@/memory";
import { parseSettings } from "@/util/settings";

const useConfigStore = defineStore("config", {
	state: () => structuredClone(defaultConfig),
});
export default useConfigStore;

export async function saveSettings(settings: Partial<Config>, memory: { memoryChunk?: unknown; localMemoryChunk?: unknown } = {}) {
	const request: MemoryRequest = { action: "patchSettings", settings, ...memory };
	const reply: unknown = await browser.runtime.sendMessage({ type: "memoryRequest", request });
	if (!isMemoryReply(reply)) throw new Error("Missing or invalid settings response from background");
	if (!reply.ok) throw reply.syncApplied ? new PartialImportError(reply.error) : new Error(reply.error);
	if (reply.value !== true) throw new Error("Settings save not confirmed");
}

export function saveErrorKey(error: unknown) {
	return /quota/i.test(String(error)) ? "memoryNotice.quota" : "memoryNotice.saveFailed";
}

export async function initConfig(store: ReturnType<typeof useConfigStore>, onError: (error: unknown) => void) {
	const keys = Object.keys(defaultConfig) as (keyof Config)[];
	const pending = new Map<keyof Config, Partial<Config>>();
	let persisted = structuredClone(defaultConfig);
	let snapshot = structuredClone(defaultConfig);
	let applying = false;
	let receivedChange = false;

	function applyStorage() {
		const changes = keys.filter((key) => !pending.has(key) && JSON.stringify(snapshot[key]) !== JSON.stringify(persisted[key]));
		if (!changes.length) return;
		applying = true;
		try {
			const patch = Object.fromEntries(changes.map((key) => [key, persisted[key]]));
			Object.assign(snapshot, patch);
			store.$patch((state) => Object.assign(state, structuredClone(patch)));
		} finally {
			applying = false;
		}
	}

	browser.storage.onChanged.addListener((changes, area) => {
		if (area !== "sync" || !changes.settings) return;
		receivedChange = true;
		persisted = { ...defaultConfig, ...parseSettings(changes.settings.newValue) };
		for (const [key, patch] of pending) {
			if (JSON.stringify(persisted[key]) === JSON.stringify(patch[key])) pending.delete(key);
		}
		applyStorage();
	});
	try {
		const { settings } = await browser.storage.sync.get("settings");
		// An onChanged event while get() was in flight already supplied a newer snapshot.
		if (!receivedChange) {
			persisted = { ...defaultConfig, ...parseSettings(settings) };
			applyStorage();
			if (settings === undefined) await saveSettings({});
		}
	} catch (error) {
		onError(error);
	}

	store.$subscribe(
		async (_, state) => {
			if (applying) return;
			const next: Config = JSON.parse(JSON.stringify(state));
			const changed = keys.filter((key) => JSON.stringify(next[key]) !== JSON.stringify(snapshot[key]));
			if (!changed.length) return;
			snapshot = next;
			const patch = Object.fromEntries(changed.map((key) => [key, next[key]]));
			for (const key of changed) pending.set(key, patch);
			try {
				await saveSettings(patch);
				// The reply may arrive before onChanged. Never restore an older value in that gap.
				for (const key of changed) {
					if (pending.get(key) === patch) Object.assign(persisted, { [key]: next[key] });
				}
			} catch (error) {
				onError(error);
			} finally {
				for (const key of changed) {
					if (pending.get(key) === patch) pending.delete(key);
				}
				applyStorage();
			}
		},
		{ flush: "sync", detached: true },
	);
}
