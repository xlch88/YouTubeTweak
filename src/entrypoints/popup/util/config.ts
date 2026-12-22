import { defineStore } from "pinia";
import defaultConfig, { type Config } from "@/defaultConfig";
import { isMemoryReply, PartialImportError, type MemoryRequest } from "@/memory";
import { mergeSettings } from "@/util/settings";
import { watchSettings } from "@/util/settingsStorage";
import { isExtensionIncognito } from "@/util/telemetry";

const useConfigStore = defineStore("config", {
	state: () => structuredClone(defaultConfig),
});
export default useConfigStore;

export async function saveSettings(settings: Partial<Config>, memory: { memoryChunk?: unknown; localMemoryChunk?: unknown } = {}) {
	// Editors that save explicitly should behave like the in-memory v-model controls.
	if (import.meta.env?.MODE === "demo") {
		useConfigStore().$patch((state) => Object.assign(state, settings));
		return;
	}
	const request: MemoryRequest = { action: "patchSettings", settings, ...memory };
	const reply: unknown = await browser.runtime.sendMessage({ type: "memoryRequest", request, incognito: isExtensionIncognito() });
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

	try {
		const { settings, missing } = await watchSettings((next) => {
			persisted = mergeSettings(next);
			for (const [key, patch] of pending) {
				if (JSON.stringify(persisted[key]) === JSON.stringify(patch[key])) pending.delete(key);
			}
			applyStorage();
		}, onError);
		persisted = mergeSettings(settings);
		applyStorage();
		if (missing) await saveSettings({});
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
