import defaultConfig, { type Config } from "./defaultConfig";
import { parseSettings } from "./util/settings";
import { readSettings, separateSettings } from "./util/settingsStorage";

export type MemoryFields = { s: number; c: "0" | "1"; p: "0" | "1"; m: "0"; n: "1"; l: string };
export type MemoryChange = { channelId: string; key: keyof MemoryFields; value?: number | string };
type StorageItems = Record<string, unknown>;
type StorageArea = {
	get: (keys?: string[]) => Promise<StorageItems>;
	set: (items: StorageItems) => Promise<unknown>;
	remove: (keys: string[]) => Promise<unknown>;
};
type Area = "sync" | "local";
export type MemoryRequest =
	| { action: "get"; area: Area; channelId: string; key: keyof MemoryFields }
	| { action: "set"; area: Area; changes: MemoryChange[] }
	| { action: "delete"; area: Area; channelId: string }
	| { action: "clear"; area: Area }
	| { action: "export" }
	| { action: "patchSettings"; settings: Partial<Config>; memoryChunk?: unknown; localMemoryChunk?: unknown }
	| { action: "import"; memoryChunk?: unknown; localMemoryChunk?: unknown; settings?: StorageItems };
export type MemoryReply = { ok: true; value: unknown } | { ok: false; error: string; syncApplied?: boolean };
export class PartialImportError extends Error {}

export function isMemoryReply(reply: unknown): reply is MemoryReply {
	if (!reply || typeof reply !== "object") return false;
	return (
		"ok" in reply &&
		(reply.ok === true ? Object.hasOwn(reply, "value") : reply.ok === false && "error" in reply && typeof reply.error === "string")
	);
}

const encoder = new TextEncoder();
const SYNC_QUOTA = 102400;
const TABLE_LIMIT = 8100;

export function isMemoryStorageKey(key: string) {
	return key === "memoryI" || key.startsWith("memory_");
}

function storageBytes(key: string, value: unknown) {
	return encoder.encode(key).length + encoder.encode(JSON.stringify(value)).length;
}

function writeSettings(items: StorageItems, patch: StorageItems, replace: boolean) {
	const stored = items.settings as StorageItems | undefined;
	const migrateCaptions = stored?.["translate.enable.timedtext"] !== undefined;
	const needsLists = stored?.["player.settings.subtitleTranslation"] === undefined || !Object.hasOwn(items, "player.settings.subtitleSourceLanguages");
	const settings: StorageItems = replace
		? { ...patch }
		: { ...defaultConfig, ...parseSettings(needsLists ? readSettings(items) : stored), ...patch };
	items.settings = settings;
	for (const key of separateSettings) {
		const value = settings[key];
		delete settings[key];
		// Migrate inline values on the next save. Leave unrelated (possibly still syncing) chunks alone.
		if (!replace && !Object.hasOwn(patch, key) && Object.hasOwn(items, key) && !(migrateCaptions && key === "player.settings.subtitleLanguages")) continue;
		for (const name of Object.keys(items)) {
			if (name.startsWith(key + ".")) delete items[name];
		}
		if (value === undefined) {
			delete items[key];
			continue;
		}
		if (storageBytes(key, value) <= 8192) {
			items[key] = value;
			continue;
		}
		const text = typeof value === "string" ? value : JSON.stringify(value);
		if (text.length > SYNC_QUOTA) throw new Error("Sync storage quota exceeded");
		const id = crypto.randomUUID();
		let count = 0;
		for (let start = 0; start < text.length;) {
			const name = key + "." + count++;
			// Find a boundary using the actual escaped JSON size, including the key and the revision.
			let end = start;
			let high = Math.min(start + 8192, text.length);
			while (end < high) {
				const mid = Math.ceil((end + high) / 2);
				if (storageBytes(name, [id, text.slice(start, mid)]) <= TABLE_LIMIT) end = mid;
				else high = mid - 1;
			}
			if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
			items[name] = [id, text.slice(start, end)];
			start = end;
		}
		items[key] = { id, count, json: typeof value !== "string" };
	}
}

function cleanChannelId(channelId: string) {
	if (typeof channelId !== "string") throw new Error("Invalid channel ID");
	channelId = decodeURI(channelId).replace(/^@/, "") || "_DEFAULT_";
	if (/[!@,:;=]/.test(channelId)) throw new Error("Invalid channel ID");
	return channelId;
}

function validateField(key: string, value: unknown) {
	if (!["s", "c", "p", "m", "n", "l"].includes(key)) throw new Error("Invalid memory field");
	if (value === undefined) return;
	if (key === "s") {
		if (
			!["number", "string"].includes(typeof value) ||
			!/^\d+(?:\.\d+)?$/.test(String(value)) ||
			!(Number(value) > 0 && Number(value) <= 16)
		)
			throw new Error("Invalid playback speed");
	} else if (key === "m" || key === "n") {
		if (value !== (key === "m" ? "0" : "1")) throw new Error("Invalid pitch exception");
	} else if (key === "p") {
		if (value !== "0" && value !== "1") throw new Error("Invalid pitch status");
	} else if (key === "c") {
		if (value !== "0" && value !== "1") throw new Error("Invalid subtitle status");
	} else {
		if (typeof value !== "string" || !value || /[,@:;=]/.test(value)) throw new Error("Invalid subtitle language");
		const caption = JSON.parse(decodeURIComponent(value));
		if (!caption || typeof caption.languageCode !== "string" || !caption.languageCode) throw new Error("Invalid subtitle language");
		for (const field of ["kind", "vss_id", "translationLanguage"]) {
			if (caption[field] !== undefined && typeof caption[field] !== "string") throw new Error("Invalid subtitle language");
		}
	}
}

type MemoryEntry = { table: string; raw: string; index: number; fields: Record<string, string> };

function encodeEntry(id: string, index: number, fields: Record<string, string>) {
	return `@${id}!${index}:${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join(",")};`;
}

function packMemory(base: StorageItems, entries: Map<string, MemoryEntry>, nextIndex: number) {
	const items: StorageItems = Object.fromEntries(Object.entries(base).filter(([key]) => !isMemoryStorageKey(key)));
	const packedEntries = new Map<string, MemoryEntry>();
	let tableIndex = 1;
	let table = "memory_1";
	let content = "";
	for (const [id, entry] of entries) {
		if (!Object.keys(entry.fields).length) continue;
		const raw = encodeEntry(id, entry.index, entry.fields);
		if (content && storageBytes(table, content + raw) >= TABLE_LIMIT) {
			items[table] = content;
			table = `memory_${++tableIndex}`;
			content = "";
		}
		if (storageBytes(table, content + raw) >= TABLE_LIMIT) throw new Error("Memory entry quota exceeded");
		content += raw;
		packedEntries.set(id, { table, raw, index: entry.index, fields: entry.fields });
	}
	if (content) items[table] = content;
	if (nextIndex > 0) items.memoryI = nextIndex;
	return { items, entries: packedEntries };
}

// Preserve the existing @channel!order:key=value; format and all explicit preferences.
function parseMemory(items: StorageItems, area: Area, strict = false) {
	const entries = new Map<string, MemoryEntry>();
	const fieldIndexes = new Map<string, Record<string, number>>();
	let nextIndex = 0;
	let repaired = false;
	if (items.memoryI !== undefined) {
		if (!Number.isSafeInteger(items.memoryI) || Number(items.memoryI) < 0) {
			if (strict) throw new Error("Invalid memory index");
			repaired = true;
			console.warn(`Ignored invalid memoryI in ${area}:`, items.memoryI);
		} else {
			nextIndex = Number(items.memoryI);
		}
	}
	const memoryTables = Object.entries(items)
		.filter(([table]) => table.startsWith("memory_"))
		.sort(([a], [b]) => {
			const numA = /^memory_[1-9]\d*$/.test(a) ? Number(a.slice(7)) : Number.MAX_SAFE_INTEGER;
			const numB = /^memory_[1-9]\d*$/.test(b) ? Number(b.slice(7)) : Number.MAX_SAFE_INTEGER;
			return numA - numB || a.localeCompare(b);
		});
	for (const [table, content] of memoryTables) {
		if (!/^memory_[1-9]\d*$/.test(table) || typeof content !== "string") {
			if (strict) throw new Error("Invalid memory table");
			repaired = true;
			console.warn(`Skipped invalid memory table in ${area}:`, table);
			continue;
		}
		if (area === "sync" && storageBytes(table, content) > 8192) {
			if (strict) throw new Error("Memory item quota exceeded");
			repaired = true;
			console.warn(`Memory table ${table} in ${area} exceeded 8192 bytes and will be repacked`);
		}
		let offset = 0;
		for (const match of content.matchAll(/@([^!@,:;=]+)!(\d+):([^;]*);/g)) {
			if (match.index !== offset) {
				if (strict) throw new Error("Invalid memory entry");
				repaired = true;
				console.warn(`Skipped malformed memory fragment in ${area}.${table}:`, content.slice(offset, match.index));
			}
			offset = match.index + match[0].length;
			const index = Number(match[2]);
			if (!Number.isSafeInteger(index) || index >= Number.MAX_SAFE_INTEGER) {
				if (strict) throw new Error("Invalid memory index");
				repaired = true;
				console.warn(`Skipped memory entry with invalid index in ${area}.${table}:`, match[0]);
				continue;
			}
			nextIndex = Math.max(nextIndex, index + 1);
			const fields: Record<string, string> = {};
			for (const field of match[3] ? match[3].split(",") : []) {
				const pair = field.split("=");
				try {
					if (pair.length !== 2 || Object.hasOwn(fields, pair[0])) throw new Error("Invalid memory field");
					validateField(pair[0], pair[1]);
					if (area === "sync" ? pair[0] === "l" : pair[0] !== "l") throw new Error("Invalid memory storage area");
					fields[pair[0]] = pair[1];
				} catch (error) {
					if (strict) throw error;
					repaired = true;
					console.warn(`Skipped invalid memory field "${field}" for "${match[1]}" in ${area}.${table}:`, error);
				}
			}
			if (!strict && !Object.keys(fields).length) {
				repaired = true;
				continue;
			}
			const existing = entries.get(match[1]);
			if (existing) {
				repaired = true;
				console.warn(`Merged duplicate memory entry for "${match[1]}" (${existing.index} & ${index}) in ${area}`);
				let indexes = fieldIndexes.get(match[1]);
				if (!indexes) {
					indexes = Object.fromEntries(Object.keys(existing.fields).map((key) => [key, existing.index]));
					fieldIndexes.set(match[1], indexes);
				}
				const mergedFields = { ...existing.fields };
				for (const [key, value] of Object.entries(fields)) {
					if (index >= (indexes[key] ?? -1)) {
						mergedFields[key] = value;
						indexes[key] = index;
					}
				}
				entries.set(match[1], {
					table: index >= existing.index ? table : existing.table,
					raw: index >= existing.index ? match[0] : existing.raw,
					index: Math.max(existing.index, index),
					fields: mergedFields,
				});
			} else {
				entries.set(match[1], { table, raw: match[0], index, fields });
			}
		}
		if (offset !== content.length) {
			if (strict) throw new Error("Invalid memory table content");
			repaired = true;
			console.warn(`Skipped trailing malformed memory fragment in ${area}.${table}:`, content.slice(offset));
		}
	}
	return { entries, nextIndex, repaired };
}

function validateCapacity(items: StorageItems, area: Area) {
	if (area !== "sync") return;
	let bytes = 0;
	for (const [key, value] of Object.entries(items)) {
		const size = storageBytes(key, value);
		if (size > 8192) throw new Error("Sync item quota exceeded");
		bytes += size;
	}
	if (bytes > SYNC_QUOTA || Object.keys(items).length > 512) throw new Error("Sync storage quota exceeded");
}

/** One queue per background. In Chromium split mode the two backgrounds share local and sync storage. */
export function createMemoryService(storage: Record<Area, StorageArea>, splitContext?: boolean | Promise<boolean | undefined>) {
	let queue: Promise<unknown> = Promise.resolve();
	const cache: Partial<Record<Area, { items: StorageItems; entries: Map<string, MemoryEntry>; nextIndex: number; repaired: boolean }>> =
		{};
	const revisions = { sync: 0, local: 0 };
	let writeDeadline = Infinity;

	async function run(request: MemoryRequest) {
		if (request.action === "get" || request.action === "export" || splitContext === undefined) return execute(request);
		const incognito = await splitContext;
		if (incognito === undefined) return execute(request);

		// Peterson's two-writer lock. One atomic set announces intent and yields priority to the other worker.
		// Only store deadlines, never a tab, channel or setting. An abandoned claim expires after a worker crash.
		const own = incognito ? "writerPrivate" : "writerRegular";
		const other = incognito ? "writerRegular" : "writerPrivate";
		writeDeadline = Date.now() + 30_000;
		await storage.local.set({ [own]: writeDeadline, writerLast: own });
		try {
			for (;;) {
				const state = await storage.local.get([other, "writerLast"]);
				if (!(Number(state[other]) > Date.now()) || state.writerLast !== own) break;
				if (Date.now() >= writeDeadline) throw new Error("Storage write timed out");
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			// The other worker's storage events may still be in flight.
			if ("area" in request) delete cache[request.area];
			return await execute(request);
		} finally {
			writeDeadline = Infinity;
			await storage.local.remove([own, "writerLast"]).catch((error) => console.warn("Storage lock cleanup failed:", error));
		}
	}

	// A storage change during get() must not install or overwrite a stale snapshot.
	async function readSnapshot(area: Area) {
		let revision: number;
		let items: StorageItems;
		do {
			revision = revisions[area];
			items = await storage[area].get();
		} while (revision !== revisions[area]);
		return items;
	}

	async function load(area: Area) {
		if (cache[area]) return cache[area];
		const items = await readSnapshot(area);
		return (cache[area] = { items, ...parseMemory(items, area) });
	}

	async function commit(area: Area, before: StorageItems, after: StorageItems, importing = false) {
		const updated = Object.fromEntries(
			Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])),
		);
		const removed = Object.keys(before).filter((key) => !(key in after));
		if (!Object.keys(updated).length && !removed.length) return false;
		validateCapacity(after, area);
		// Replace obsolete chunks with empty values in the SAME set as the new data.
		// This avoids both temporarily doubling the quota and deleting old data before a failed set.
		const write = { ...Object.fromEntries(removed.map((key) => [key, key === "memoryI" ? 0 : ""])), ...updated };
		validateCapacity({ ...before, ...write }, area);
		const revision = revisions[area];
		try {
			for (let attempt = 0; ; attempt++) {
				try {
					if (Date.now() >= writeDeadline) throw new Error("Storage write timed out");
					if ((await storage[area].set(write)) === false) throw new Error("Memory storage write failed");
					break;
				} catch (error) {
					if (attempt === 2 || /quota/i.test(String(error))) throw error;
					await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
					if (revision !== revisions[area]) throw error;
				}
			}
			// Empty chunks remain readable if key cleanup fails; never restore old data over a committed write.
			if (removed.length) {
				try {
					await storage[area].remove(removed);
				} catch (error) {
					if (!importing) throw error;
					console.warn("Imported data was saved, but empty memory keys remain:", error);
				}
			}
			return true;
		} finally {
			delete cache[area];
		}
	}

	async function execute(request: MemoryRequest): Promise<unknown> {
		if (request.action === "export") {
			return {
				memoryChunk: Object.fromEntries(Object.entries(await storage.sync.get()).filter(([key]) => isMemoryStorageKey(key))),
				localMemoryChunk: Object.fromEntries(Object.entries(await storage.local.get()).filter(([key]) => isMemoryStorageKey(key))),
			};
		}
		if (request.action === "import" || request.action === "patchSettings") {
			const patch = request.action === "patchSettings" ? parseSettings(request.settings, true) : undefined;
			const updates: { area: Area; before: StorageItems; after: StorageItems }[] = [];
			// Read sync last so no local I/O separates a settings snapshot from its write.
			for (const area of ["local", "sync"] as const) {
				const chunk = area === "sync" ? request.memoryChunk : request.localMemoryChunk;
				if (chunk === undefined && !(area === "sync" && request.settings !== undefined)) continue;
				if (area === "sync" && chunk === undefined && request.localMemoryChunk !== undefined && patch && !Object.keys(patch).length)
					continue;
				// Read raw storage here so a valid import can repair malformed existing memory.
				const before = await readSnapshot(area);
				let after = { ...before };
				if (chunk !== undefined) {
					if (!chunk || typeof chunk !== "object" || Array.isArray(chunk)) throw new Error("Invalid memory chunk");
					if (Object.keys(chunk).some((key) => !isMemoryStorageKey(key))) throw new Error("Invalid memory storage key");
					const parsed = parseMemory(chunk as StorageItems, area, true);
					const nonMemoryBefore = Object.fromEntries(Object.entries(before).filter(([key]) => !isMemoryStorageKey(key)));
					after = parsed.repaired
						? packMemory(nonMemoryBefore, parsed.entries, parsed.nextIndex).items
						: { ...nonMemoryBefore, ...chunk };
				}
				if (area === "sync" && patch) {
					// Merge in the background queue so two popup windows cannot replace each other's changes.
					if (before.settings === undefined || Object.keys(patch).length) {
						writeSettings(after, patch, false);
					}
				} else if (area === "sync" && request.settings !== undefined) {
					if (!request.settings || typeof request.settings !== "object" || Array.isArray(request.settings))
						throw new Error("Invalid settings");
					writeSettings(after, request.settings, true);
				}
				validateCapacity(after, area);
				updates.unshift({ area, before, after });
			}
			// Validate BOTH areas before the first write. Storage areas themselves are not transactional.
			let syncApplied = false;
			for (const { area, before, after } of updates) {
				try {
					const written = await commit(area, before, after, true);
					if (area === "sync") syncApplied = written;
				} catch (error) {
					if (syncApplied) throw new PartialImportError(error instanceof Error ? error.message : String(error));
					throw error;
				}
			}
			return true;
		}
		if (request.area !== "sync" && request.area !== "local") throw new Error("Invalid memory storage area");
		if (request.action === "clear") {
			const before = await readSnapshot(request.area);
			await commit(request.area, before, Object.fromEntries(Object.entries(before).filter(([key]) => !isMemoryStorageKey(key))));
			return true;
		}
		const state = await load(request.area);
		if (request.action === "get") {
			validateField(request.key, undefined);
			const value = state.entries.get(cleanChannelId(request.channelId))?.fields[request.key];
			return value === undefined ? null : request.key === "s" ? Number(value) : value;
		}
		const packed = state.repaired ? packMemory(state.items, state.entries, state.nextIndex) : null;
		const after = packed ? packed.items : { ...state.items };
		const entries = packed ? packed.entries : new Map(state.entries);
		let nextIndex = state.nextIndex;
		if (request.action === "delete") {
			const entry = entries.get(cleanChannelId(request.channelId));
			if (!entry) return false;
			after[entry.table] = String(after[entry.table]).replace(entry.raw, "");
		} else if (request.action === "set") {
			if (!Array.isArray(request.changes) || request.changes.length > 100) throw new Error("Invalid memory changes");
			for (const { channelId, key, value } of request.changes) {
				validateField(key, value);
				if (request.area === "sync" ? key === "l" : key !== "l") throw new Error("Invalid memory storage area");
				const id = cleanChannelId(channelId);
				const old = entries.get(id);
				if (old?.fields[key] === (value === undefined ? undefined : String(value))) continue;
				const fields = { ...old?.fields };
				if (value === undefined) delete fields[key];
				else fields[key] = String(value);
				if (old) after[old.table] = String(after[old.table]).replace(old.raw, "");
				entries.delete(id);
				if (!Object.keys(fields).length) continue;
				if (!Number.isSafeInteger(nextIndex) || nextIndex >= Number.MAX_SAFE_INTEGER) throw new Error("Memory index exhausted");
				const raw = encodeEntry(id, nextIndex, fields);
				if (storageBytes("memory_1", raw) >= TABLE_LIMIT) throw new Error("Memory entry quota exceeded");
				let table = old?.table;
				if (!table || storageBytes(table, String(after[table]) + raw) >= TABLE_LIMIT) {
					table = Object.keys(after).find(
						(key) => key.startsWith("memory_") && storageBytes(key, String(after[key]) + raw) < TABLE_LIMIT,
					);
				}
				if (!table) {
					let index = 1;
					while (Object.hasOwn(after, `memory_${index}`)) index++;
					table = `memory_${index}`;
				}
				after[table] = String(after[table] ?? "") + raw;
				entries.set(id, { table, raw, index: nextIndex, fields });
				nextIndex++;
			}
			if (nextIndex !== state.nextIndex) after.memoryI = nextIndex;
		} else throw new Error("Invalid memory operation");
		await commit(request.area, state.items, after);
		return true;
	}

	return {
		invalidate(area: string) {
			if (area !== "sync" && area !== "local") return;
			revisions[area]++;
			delete cache[area];
		},
		handle(request: MemoryRequest): Promise<unknown> {
			const result = queue.then(() => run(request));
			queue = result.catch(() => undefined);
			return result;
		},
	};
}
