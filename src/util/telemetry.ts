import defaultConfig, { type Config } from "@/defaultConfig";
import { mergeSettings } from "@/util/settings";
import { readSettings, separateSettings } from "@/util/settingsStorage";

export const TELEMETRY_URL =
	typeof __IS_DEV__ !== "undefined" && __IS_DEV__
		? "https://analytics.local.yttweak.com/v1/telemetry"
		: "https://analytics.youtweak.org/v1/telemetry";
export const TELEMETRY_STORAGE_KEY = "telemetryState";
export const TELEMETRY_SYNC_STORAGE_KEY = "telemetrySync";
export const UI_LOCALE_STORAGE_KEY = "uiLocale";
export const TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS = 60 * 60 * 1000;
export const TELEMETRY_HEARTBEAT_INTERVAL_MS = 12 * 60 * 60 * 1000;
export const TELEMETRY_CONFIG_DEBOUNCE_MS = 25 * 1000;

export type TelemetryLevel = 0 | 1 | 2;
export type TelemetryBrowser = "chrome" | "edge" | "firefox" | "safari" | "other";
export type TelemetryOS = "windows" | "macos" | "linux" | "ipados" | "android" | "other";
export type TelemetryTrigger = "consent" | "heartbeat" | "config_change";
export type FirefoxTelemetryPermissionState = "granted" | "denied" | "unsupported" | "unavailable";

export interface TelemetrySyncState {
	level: TelemetryLevel;
	clientId: string | null;
}

export interface TelemetryLocalState {
	decided: boolean;
	menuBadgeSeen: boolean;
	lastSentAt: number;
	retryAfterAt: number;
	lastConfigHash: string;
}

export interface TelemetryState extends TelemetryLocalState {
	level: TelemetryLevel;
	clientId: string | null;
}

export interface TelemetryPayloadBase {
	schemaVersion: 1;
	clientId: string;
	extVersion: string;
	browser: TelemetryBrowser;
	os: TelemetryOS;
	locale: string;
	trigger: TelemetryTrigger;
}

export type TelemetryPayload =
	| (TelemetryPayloadBase & {
			level: 1;
			config?: undefined;
	  })
	| (TelemetryPayloadBase & {
			level: 2;
			config: Record<string, unknown>;
	  });

export interface TelemetryClientSnapshot {
	state: TelemetryState;
	incognito: boolean;
	firefoxPermission: FirefoxTelemetryPermissionState;
}

export interface TelemetrySetLevelResult {
	ok: boolean;
	snapshot?: TelemetryClientSnapshot;
	error?: string;
}

const FIREFOX_DATA_COLLECTION_PERMISSION = {
	data_collection: ["technicalAndInteraction"],
};

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

export function isExtensionIncognito(): boolean {
	return typeof browser !== "undefined" && browser.extension?.inIncognitoContext === true;
}

function parseLevel(value: unknown): TelemetryLevel {
	return value === 1 || value === 2 ? value : 0;
}

function parseClientId(value: unknown): string | null {
	return typeof value === "string" && UUID_PATTERN.test(value) ? value : null;
}

function parseSyncRecord(raw: unknown): { hasLevel: boolean; level: TelemetryLevel; clientId: string | null } {
	if (!raw || typeof raw !== "object") {
		return { hasLevel: false, level: 0, clientId: null };
	}
	const record = raw as Record<string, unknown>;
	const hasLevel = Object.hasOwn(record, "level") && (record.level === 0 || record.level === 1 || record.level === 2);
	return {
		hasLevel,
		level: hasLevel ? parseLevel(record.level) : 0,
		clientId: parseClientId(record.clientId),
	};
}

export function normalizeTelemetryState(rawLocal: unknown, rawSync?: unknown): TelemetryState {
	const local = rawLocal && typeof rawLocal === "object" ? (rawLocal as Partial<TelemetryState>) : {};
	const sync = parseSyncRecord(rawSync);

	const level = sync.hasLevel ? sync.level : 0;
	const clientId = sync.clientId;
	const decided = local.decided === true || sync.hasLevel || level > 0 || clientId !== null;

	return {
		level: decided ? level : 0,
		decided,
		menuBadgeSeen: local.menuBadgeSeen === true,
		clientId,
		lastSentAt:
			typeof local.lastSentAt === "number" && Number.isFinite(local.lastSentAt) && local.lastSentAt > 0 ? local.lastSentAt : 0,
		retryAfterAt:
			typeof local.retryAfterAt === "number" && Number.isFinite(local.retryAfterAt) && local.retryAfterAt > 0
				? local.retryAfterAt
				: 0,
		lastConfigHash: typeof local.lastConfigHash === "string" ? local.lastConfigHash : "",
	};
}

function toLocalRecord(state: TelemetryLocalState): TelemetryLocalState {
	return {
		decided: state.decided,
		menuBadgeSeen: state.menuBadgeSeen,
		lastSentAt: state.lastSentAt,
		retryAfterAt: state.retryAfterAt,
		lastConfigHash: state.lastConfigHash,
	};
}

export function generateTelemetryClientId(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	const bytes = new Uint8Array(16);
	if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
		crypto.getRandomValues(bytes);
	} else {
		for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
	}
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function sanitizeConfigForTelemetry(raw: Partial<Config> | Record<string, unknown>): Record<string, unknown> {
	const merged = mergeSettings(raw);
	const sanitized: Record<string, unknown> = {};
	for (const key of Object.keys(defaultConfig) as (keyof Config)[]) {
		const value = merged[key];
		sanitized[key] = value && typeof value === "object" ? JSON.parse(JSON.stringify(value)) : value;
	}

	delete sanitized["comment.blockedUsers"];

	const filterCounts = { author: 0, channel: 0, comment: 0, title: 0 };
	for (const rule of merged["other.filters.items"]) {
		if (rule.enabled && Object.hasOwn(filterCounts, rule.type)) {
			filterCounts[rule.type]++;
		}
	}
	sanitized["other.filters.items"] = filterCounts;

	sanitized["other.customCss.value"] = merged["other.customCss.value"].trim().length > 0;

	const countryCode = merged["other.logoCountryCode"].trim();
	sanitized["other.logoCountryCode"] = countryCode === "" ? "" : /^[A-Z]{2}$/i.test(countryCode) ? countryCode.toUpperCase() : "custom";

	sanitized["other.shortcuts.items"] = [
		...new Set(merged["other.shortcuts.items"].filter((item) => item.enabled).map((item) => item.action)),
	].sort();

	return sanitized;
}

export function hashTelemetryConfig(config: Record<string, unknown>): string {
	// Sanitization already emits keys in defaultConfig order. A replacer array would also filter nested keys.
	const serialized = JSON.stringify(config);
	let hash = 0x811c9dc5;
	for (let i = 0; i < serialized.length; i++) {
		hash ^= serialized.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0") + ":" + serialized.length;
}

export function detectTelemetryBrowser(
	userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "",
	isSafariBranding = typeof __APP_BRANDING__ !== "undefined" && __APP_BRANDING__.isSafari,
): TelemetryBrowser {
	if (isSafariBranding) return "safari";
	if (/Firefox\//i.test(userAgent)) return "firefox";
	if (/Edg(?:A|iOS)?\//i.test(userAgent)) return "edge";
	if (/(?:Chrome|CriOS|Chromium)\//i.test(userAgent) && !/(?:OPR|Opera|SamsungBrowser)\//i.test(userAgent)) return "chrome";
	if (/Safari\//i.test(userAgent) && !/(?:Chrome|CriOS|Chromium|Edg|OPR|Firefox)\//i.test(userAgent)) return "safari";
	return "other";
}

export function detectTelemetryOS(
	userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "",
	maxTouchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0,
): TelemetryOS {
	if (/iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "ipados";
	if (/Android/i.test(userAgent)) return "android";
	if (/Windows/i.test(userAgent)) return "windows";
	if (/Macintosh|Mac OS X/i.test(userAgent)) return "macos";
	if (/Linux|CrOS/i.test(userAgent)) return "linux";
	return "other";
}

export function resolveTelemetryLocale(savedLocale?: unknown): string {
	if (typeof savedLocale === "string" && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(savedLocale.trim())) {
		return savedLocale.trim();
	}
	const browserLocale = typeof browser !== "undefined" ? browser.i18n?.getUILanguage?.() : undefined;
	if (typeof browserLocale === "string" && browserLocale.trim()) {
		return browserLocale.trim().replaceAll("_", "-");
	}
	return "en-US";
}

export function buildTelemetryPayload(options: {
	level: 1 | 2;
	clientId: string;
	extVersion: string;
	locale: string;
	trigger: TelemetryTrigger;
	browser?: TelemetryBrowser;
	os?: TelemetryOS;
	settings?: Partial<Config> | Record<string, unknown>;
}): TelemetryPayload {
	const base: TelemetryPayloadBase = {
		schemaVersion: 1,
		clientId: options.clientId,
		extVersion: options.extVersion,
		browser: options.browser ?? detectTelemetryBrowser(),
		os: options.os ?? detectTelemetryOS(),
		locale: options.locale,
		trigger: options.trigger,
	};
	if (options.level === 2) {
		return {
			...base,
			level: 2,
			config: sanitizeConfigForTelemetry(options.settings ?? {}),
		};
	}
	return {
		...base,
		level: 1,
	};
}

export async function getFirefoxTelemetryPermission(): Promise<FirefoxTelemetryPermissionState> {
	if (detectTelemetryBrowser() !== "firefox") return "unsupported";
	try {
		const permissions = (await browser.permissions.getAll()) as { data_collection?: string[] };
		// Only a successful query without this field identifies older Firefox versions.
		if (!Object.hasOwn(permissions, "data_collection")) return "unsupported";
		if (!Array.isArray(permissions.data_collection)) return "unavailable";
		return permissions.data_collection.includes("technicalAndInteraction") ? "granted" : "denied";
	} catch {
		return "unavailable";
	}
}

// Call synchronously inside a user-click handler without awaiting before permissions.request so Firefox preserves the user gesture.
export async function requestFirefoxTelemetryPermission(knownStatus?: FirefoxTelemetryPermissionState): Promise<boolean> {
	if (knownStatus === "granted" || knownStatus === "unsupported" || detectTelemetryBrowser() !== "firefox") return true;
	try {
		return await browser.permissions.request(FIREFOX_DATA_COLLECTION_PERMISSION as never);
	} catch {
		return false;
	}
}

export function createTelemetryService(
	options: {
		isIncognito?: () => Promise<boolean>;
		fetchImpl?: typeof fetch;
		now?: () => number;
		heartbeatIntervalMs?: number;
		configDebounceMs?: number;
		url?: string;
	} = {},
) {
	const fetchImpl = options.fetchImpl ?? fetch;
	const now = options.now ?? (() => Date.now());
	const heartbeatIntervalMs = options.heartbeatIntervalMs ?? TELEMETRY_HEARTBEAT_INTERVAL_MS;
	const configDebounceMs = options.configDebounceMs ?? TELEMETRY_CONFIG_DEBOUNCE_MS;
	const endpoint = options.url ?? TELEMETRY_URL;

	let configTimer: ReturnType<typeof setTimeout> | undefined;
	let activeReport: { controller: AbortController; consent?: TelemetrySyncState } | undefined;
	let unsavedLocal: TelemetryLocalState | undefined;
	let pendingSaves = 0;
	let stateQueue: Promise<unknown> = Promise.resolve();

	function runSerialized<T>(task: () => Promise<T>): Promise<T> {
		const run = stateQueue.then(task);
		stateQueue = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	}

	async function checkIncognito() {
		try {
			return (await options.isIncognito?.()) === true;
		} catch {
			return true;
		}
	}

	async function readCurrentSettings(): Promise<Partial<Config>> {
		const items = await browser.storage.sync.get();
		const settings = readSettings(items);
		if (separateSettings.some((key) => items[key] !== undefined && settings[key] === undefined)) {
			throw new Error("Incomplete settings in sync storage");
		}
		return settings;
	}

	async function writeLocalState(state: TelemetryLocalState) {
		const record = toLocalRecord(state);
		try {
			const result = await browser.storage.local.set({ [TELEMETRY_STORAGE_KEY]: record });
			if ((result as unknown) === false) throw new Error("Local storage write failed");
			unsavedLocal = undefined;
		} catch {
			// Keep the cooldown and hash for this worker even when local storage is full. Consent always comes from sync.
			unsavedLocal = record;
		}
	}

	async function readState(): Promise<{ state: TelemetryState; uiLocale?: unknown }> {
		const [localData, syncData] = await Promise.all([
			browser.storage.local.get([TELEMETRY_STORAGE_KEY, UI_LOCALE_STORAGE_KEY]),
			browser.storage.sync.get(TELEMETRY_SYNC_STORAGE_KEY),
		]);
		return {
			state: normalizeTelemetryState(unsavedLocal ?? localData[TELEMETRY_STORAGE_KEY], syncData[TELEMETRY_SYNC_STORAGE_KEY]),
			uiLocale: localData[UI_LOCALE_STORAGE_KEY],
		};
	}

	function cancelReports() {
		clearTimeout(configTimer);
		configTimer = undefined;
		activeReport?.controller.abort();
		activeReport = undefined;
	}

	function handleConsentChanged(raw: unknown) {
		const { level, clientId } = parseSyncRecord(raw);
		const consent = activeReport?.consent;
		// Our own sync write can arrive after the new consent report has started.
		if (!level || !clientId || (consent && (level !== consent.level || clientId !== consent.clientId))) {
			cancelReports();
		} else if (level !== 2) {
			clearTimeout(configTimer);
			configTimer = undefined;
		}
	}

	async function sendReport(trigger: TelemetryTrigger): Promise<boolean> {
		if (pendingSaves || activeReport) return false;
		const controller = new AbortController();
		activeReport = { controller };
		try {
			if (await checkIncognito()) return false;
			const { state, uiLocale } = await readState();
			if (controller.signal.aborted || !state.level || !state.clientId) return false;
			activeReport.consent = state;
			if (trigger === "config_change" && state.level !== 2) return false;
			const remaining = state.retryAfterAt - now();
			if (trigger !== "consent" && remaining > 0 && remaining <= heartbeatIntervalMs) return false;
			if (trigger === "heartbeat" && state.lastSentAt > 0 && now() - state.lastSentAt < heartbeatIntervalMs) return false;

			const payload = buildTelemetryPayload({
				level: state.level,
				clientId: state.clientId,
				extVersion: browser.runtime.getManifest().version,
				locale: resolveTelemetryLocale(uiLocale),
				trigger,
				settings: state.level === 2 ? await readCurrentSettings() : undefined,
			});
			const configHash = payload.level === 2 ? hashTelemetryConfig(payload.config) : "";
			if (trigger === "config_change" && configHash === state.lastConfigHash) return false;

			// Settings and permission reads can outlive the consent they started with.
			const [sync, permission] = await Promise.all([
				browser.storage.sync.get(TELEMETRY_SYNC_STORAGE_KEY),
				getFirefoxTelemetryPermission(),
			]);
			const latest = parseSyncRecord(sync[TELEMETRY_SYNC_STORAGE_KEY]);
			if (controller.signal.aborted || latest.level !== state.level || latest.clientId !== state.clientId) return false;
			if (permission !== "granted" && permission !== "unsupported") return false;

			let ok = false;
			const timeout = setTimeout(() => controller.abort(), 15_000);
			try {
				const response = await fetchImpl(endpoint, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					credentials: "omit",
					body: JSON.stringify(payload),
					signal: controller.signal,
				});
				ok = response.ok;
			} catch {
				ok = false;
			} finally {
				clearTimeout(timeout);
			}

			// A cancelled request must never update the replacement request's cooldown or hash.
			if (activeReport?.controller !== controller) return false;
			return await runSerialized(async () => {
				const current = (await readState()).state;
				if (activeReport?.controller !== controller || current.level !== state.level || current.clientId !== state.clientId) {
					return false;
				}
				await writeLocalState({
					...current,
					...(ok
						? { lastSentAt: now(), retryAfterAt: 0, lastConfigHash: configHash }
						: { retryAfterAt: now() + heartbeatIntervalMs }),
				});
				return ok;
			});
		} catch {
			// A storage failure is not a default configuration. Wait for the next eligible event.
			return false;
		} finally {
			if (activeReport?.controller === controller) activeReport = undefined;
		}
	}

	async function getSnapshot(): Promise<TelemetryClientSnapshot> {
		const [incognito, { state }, firefoxPermission] = await Promise.all([
			checkIncognito(),
			readState(),
			getFirefoxTelemetryPermission(),
		]);
		return { state, incognito, firefoxPermission };
	}

	async function setLevel(choice: TelemetryLevel | "resetId" | "deleteId"): Promise<TelemetryClientSnapshot> {
		// Revoke immediately, even if a previous storage operation is still queued.
		pendingSaves++;
		cancelReports();
		const saved = await runSerialized(async () => {
			const { state, incognito, firefoxPermission } = await getSnapshot();
			if (incognito) throw new Error("Incognito mode does not allow saving usage statistics preference");
			const level = choice === "deleteId" ? 0 : choice === "resetId" ? state.level : choice;
			if (choice !== "resetId" && level && firefoxPermission !== "granted" && firefoxPermission !== "unsupported") {
				throw new Error("Usage statistics permission unavailable");
			}
			if (choice === "resetId" && !state.clientId) throw new Error("No telemetry ID to reset");
			const clientId =
				choice === "deleteId"
					? null
					: choice === "resetId" || (level && !state.clientId)
						? generateTelemetryClientId()
						: state.clientId;
			const result = await browser.storage.sync.set({ [TELEMETRY_SYNC_STORAGE_KEY]: { level, clientId } });
			if ((result as unknown) === false) throw new Error("Sync storage write failed");

			// Keep the successful write authoritative if readback is temporarily unavailable.
			const readback = await browser.storage.sync.get(TELEMETRY_SYNC_STORAGE_KEY).catch(() => null);
			if (readback) {
				const stored = parseSyncRecord(readback[TELEMETRY_SYNC_STORAGE_KEY]);
				if (!stored.hasLevel || stored.level !== level || stored.clientId !== clientId) {
					throw new Error("Saved usage statistics preference could not be verified");
				}
			}

			const next = {
				...state,
				level,
				clientId,
				decided: true,
				menuBadgeSeen: true,
				lastSentAt: clientId === state.clientId ? state.lastSentAt : 0,
				retryAfterAt: level && clientId === state.clientId ? state.retryAfterAt : 0,
				lastConfigHash: level === 2 && clientId === state.clientId ? state.lastConfigHash : "",
			};
			await writeLocalState(next);
			return { state: next, incognito, firefoxPermission };
		}).finally(() => {
			pendingSaves--;
		});

		if (choice === 1 || choice === 2) void sendReport("consent");
		return saved;
	}

	async function markMenuSeen(): Promise<TelemetryClientSnapshot> {
		return runSerialized(async () => {
			const { state } = await readState();
			if (!state.menuBadgeSeen) {
				await writeLocalState({ ...state, menuBadgeSeen: true });
			}
			return getSnapshot();
		});
	}

	async function getPreview(trigger: TelemetryTrigger = "consent", requestedLevel?: TelemetryLevel): Promise<TelemetryPayload | null> {
		const { state, uiLocale } = await readState();
		const level = requestedLevel ?? state.level;
		if (level !== 1 && level !== 2) return null;
		return buildTelemetryPayload({
			level,
			clientId: state.clientId ?? "",
			extVersion: browser.runtime.getManifest().version,
			locale: resolveTelemetryLocale(uiLocale),
			trigger: trigger === "heartbeat" || (trigger === "config_change" && level === 2) ? trigger : "consent",
			settings: level === 2 ? await readCurrentSettings() : undefined,
		});
	}

	function handleSettingsSaved() {
		clearTimeout(configTimer);
		configTimer = setTimeout(() => {
			configTimer = undefined;
			void sendReport("config_change");
		}, configDebounceMs);
	}

	function handlePermissionsRemoved(permissions: { data_collection?: string[] }) {
		if (permissions?.data_collection?.includes("technicalAndInteraction")) cancelReports();
	}

	return {
		getSnapshot,
		setLevel,
		markMenuSeen,
		getPreview,
		maybeSendHeartbeat: () => sendReport("heartbeat"),
		handleSettingsSaved,
		handleConsentChanged,
		handlePermissionsRemoved,
		dispose: cancelReports,
	};
}
