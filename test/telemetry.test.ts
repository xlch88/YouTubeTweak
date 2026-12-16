import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import background from "../src/entrypoints/background";
import {
	FALLBACK_CHANGELOG_URL,
	buildChangelogUrl,
	createChangelogFetcher,
	sliceChangelogReleases,
	type ChangelogRelease,
} from "../src/util/versionNotice";
import {
	TELEMETRY_CONFIG_DEBOUNCE_MS,
	TELEMETRY_HEARTBEAT_INTERVAL_MS,
	TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS,
	TELEMETRY_STORAGE_KEY,
	TELEMETRY_SYNC_STORAGE_KEY,
	buildTelemetryPayload,
	createTelemetryService,
	detectTelemetryBrowser,
	detectTelemetryOS,
	getFirefoxTelemetryPermission,
	hashTelemetryConfig,
	requestFirefoxTelemetryPermission,
	sanitizeConfigForTelemetry,
	type TelemetryPayload,
} from "../src/util/telemetry";

test("telemetry intervals use 1h page ping, 12h backend heartbeat, and 25s config debounce", () => {
	assert.equal(TELEMETRY_PAGE_HEARTBEAT_INTERVAL_MS, 60 * 60 * 1000);
	assert.equal(TELEMETRY_HEARTBEAT_INTERVAL_MS, 12 * 60 * 60 * 1000);
	assert.equal(TELEMETRY_CONFIG_DEBOUNCE_MS, 25 * 1000);
});

function mockTelemetry(t: TestContext) {
	const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
	Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: "Firefox/145.0" } });
	const local: Record<string, unknown> = {};
	const sync: Record<string, unknown> = {
		telemetrySync: { level: 2, clientId: "550e8400-e29b-41d4-a716-446655440000" },
		settings: { "player.ui.enableSpeedButtons": false },
	};
	const storage = {
		local: {
			get: async () => structuredClone(local),
			set: async (patch: object) => Object.assign(local, patch),
		},
		sync: {
			get: async (key?: string) => (key ? { [key]: structuredClone(sync[key]) } : structuredClone(sync)),
			set: async (patch: object) => Object.assign(sync, patch),
		},
	};
	const permissions = { getAll: async (): Promise<{ data_collection?: string[] }> => ({ data_collection: ["technicalAndInteraction"] }) };
	const runtime = { getManifest: () => ({ version: "3.1.0" }) };
	Object.assign(globalThis, { browser: { storage, permissions, runtime } });
	t.after(() => {
		Reflect.deleteProperty(globalThis, "browser");
		if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
		else Reflect.deleteProperty(globalThis, "navigator");
	});
	const requests: TelemetryPayload[] = [];
	const fetchImpl: typeof fetch = async (_, init) => {
		requests.push(JSON.parse(String(init?.body)));
		return new Response(null, { status: 204 });
	};
	return { local, sync, storage, permissions, runtime, requests, fetchImpl };
}

for (const change of ["off", "basic", "revoked", "sync"] as const) {
	test(`a consent change during settings loading blocks stale reports (${change})`, async (t) => {
		const { storage, requests, fetchImpl, sync } = mockTelemetry(t);
		const service = createTelemetryService({ fetchImpl });
		t.after(service.dispose);
		const read = storage.sync.get;
		const started = Promise.withResolvers<void>();
		const resume = Promise.withResolvers<void>();
		storage.sync.get = async (key) => {
			if (!key) {
				started.resolve();
				await resume.promise;
			}
			return read(key);
		};
		const pending = service.maybeSendHeartbeat();
		await started.promise;
		if (change === "off") await service.setLevel(0);
		if (change === "basic") await service.setLevel(1);
		if (change === "revoked") service.handlePermissionsRemoved({ data_collection: ["technicalAndInteraction"] });
		if (change === "sync") delete sync.telemetrySync; // The change event may still be in transit.
		resume.resolve();
		assert.equal(await pending, false);
		await setImmediate();
		assert.deepEqual(
			requests.map((body) => body.level),
			change === "basic" ? [1] : [],
		);
	});
}

test("revocation aborts a pending POST without applying a failure cooldown to the new choice", async (t) => {
	const { sync, fetchImpl } = mockTelemetry(t);
	const started = Promise.withResolvers<AbortSignal>();
	const service = createTelemetryService({
		fetchImpl: async (url, init) => {
			if (JSON.parse(String(init?.body)).level === 1) return fetchImpl(url, init);
			const signal = init!.signal!;
			started.resolve(signal);
			return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
		},
	});
	t.after(service.dispose);
	const pending = service.maybeSendHeartbeat();
	const signal = await started.promise;
	service.handleConsentChanged(sync.telemetrySync);
	assert.equal(signal.aborted, false);
	await service.setLevel(1);
	assert.equal(signal.aborted, true);
	assert.equal(await pending, false);
	await setImmediate();
	const { state } = await service.getSnapshot();
	assert.equal(state.retryAfterAt, 0);
	assert.ok(state.lastSentAt > 0);
});

test("local badge failures do not undo consent and failed sync reads never look like a disabled preference", async (t) => {
	const { storage, sync, requests, fetchImpl } = mockTelemetry(t);
	delete sync.telemetrySync;
	const service = createTelemetryService({ fetchImpl });
	t.after(service.dispose);
	storage.local.set = async () => {
		throw new Error("local quota");
	};
	assert.equal((await service.setLevel(2)).state.level, 2);
	await setImmediate();
	assert.equal(requests.length, 1);
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 1);
	assert.equal((await service.setLevel(0)).state.level, 0);
	assert.equal((await service.getSnapshot()).state.level, 0);
	storage.sync.get = async () => {
		throw new Error("sync unavailable");
	};
	await assert.rejects(service.getSnapshot(), /sync unavailable/);
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 1);
});

test("missing settings chunks or failed reads cannot produce a default report or a misleading preview", async (t) => {
	const { storage, sync, requests, fetchImpl } = mockTelemetry(t);
	const service = createTelemetryService({ fetchImpl });
	t.after(service.dispose);
	sync["other.filters.items"] = { id: "pending", count: 2, json: true };
	await assert.rejects(service.getPreview(), /Incomplete/);
	assert.equal(await service.maybeSendHeartbeat(), false);
	delete sync["other.filters.items"];
	const read = storage.sync.get;
	storage.sync.get = async (key) => {
		if (!key) throw new Error("settings unavailable");
		return read(key);
	};
	assert.equal(await service.maybeSendHeartbeat(), false);
	await assert.rejects(service.getPreview(), /settings unavailable/);
	assert.equal(requests.length, 0);
	storage.sync.get = read;
	assert.equal(await service.maybeSendHeartbeat(), true);
	assert.equal(requests[0].config?.["player.ui.enableSpeedButtons"], false);
});

test("Firefox distinguishes missing data consent support from denial and query errors", async (t) => {
	const { permissions, requests, fetchImpl } = mockTelemetry(t);
	const service = createTelemetryService({ fetchImpl });
	t.after(service.dispose);
	permissions.getAll = async () => {
		throw new Error("permission service unavailable");
	};
	assert.equal(await getFirefoxTelemetryPermission(), "unavailable");
	assert.equal(await requestFirefoxTelemetryPermission("denied"), false);
	await assert.rejects(service.setLevel(1), /permission/);
	assert.equal(await service.maybeSendHeartbeat(), false);
	permissions.getAll = async () => ({ data_collection: [] });
	assert.equal(await getFirefoxTelemetryPermission(), "denied");
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 0);
	permissions.getAll = async () => ({});
	assert.equal(await getFirefoxTelemetryPermission(), "unsupported");
	assert.equal(await service.maybeSendHeartbeat(), true);
});

test("filter rule counts and mini player coordinates affect deduplication, and sync downgrades cancel queued reports", async (t) => {
	const { sync, requests, fetchImpl } = mockTelemetry(t);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const service = createTelemetryService({ fetchImpl });
	t.after(service.dispose);
	assert.equal(await service.maybeSendHeartbeat(), true);
	for (const next of [
		{ "other.filters.items": [{ type: "title", enabled: true, value: "never send this" }] },
		{ settings: { "player.miniPlayer.offset": { x: 2, y: 4 } } },
		{ settings: { "player.miniPlayer.offset": { x: 8, y: 4 } } },
	]) {
		Object.assign(sync, next);
		service.handleSettingsSaved();
		t.mock.timers.tick(TELEMETRY_CONFIG_DEBOUNCE_MS);
		await setImmediate();
	}
	assert.equal(requests.length, 4);
	assert.ok(!JSON.stringify(requests).includes("never send this"));
	service.handleSettingsSaved();
	sync.telemetrySync = { level: 1, clientId: requests[0].clientId };
	service.handleConsentChanged(sync.telemetrySync);
	t.mock.timers.tick(TELEMETRY_CONFIG_DEBOUNCE_MS);
	await setImmediate();
	assert.equal(requests.length, 4);
});

test("a shared background reports only confirmed normal settings edits, never private or unattributed storage events", async (t) => {
	const { storage, runtime, requests, fetchImpl } = mockTelemetry(t);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	t.mock.method(globalThis, "fetch", fetchImpl);
	t.mock.method(console, "warn", () => {}); // The toolbar APIs aren't installed in this background.
	let receive!: (message: object, sender: object, reply: (result: unknown) => void) => void;
	let changed!: (changes: object, area: string) => void;
	Object.assign(runtime, {
		onInstalled: { addListener() {} },
		onMessage: { addListener: (listener: typeof receive) => (receive = listener) },
	});
	Object.assign(storage, { onChanged: { addListener: (listener: typeof changed) => (changed = listener) } });
	const save = storage.sync.set;
	storage.sync.set = async (patch) => {
		const result = await save(patch);
		changed(Object.fromEntries(Object.entries(patch).map(([key, newValue]) => [key, { newValue }])), "sync");
		return result;
	};
	background.main();
	const edit = async (enabled: boolean, message: object, sender: object) => {
		const request = { action: "patchSettings", settings: { "player.ui.enableSpeedButtons": enabled } };
		const result = await new Promise((reply) => receive({ type: "memoryRequest", request, ...message }, sender, reply));
		assert.deepEqual(result, { ok: true, value: true });
		t.mock.timers.tick(TELEMETRY_CONFIG_DEBOUNCE_MS);
		await setImmediate();
	};
	await edit(true, { incognito: false }, { tab: { incognito: true } });
	await edit(false, { incognito: true }, {});
	await edit(true, {}, {});
	assert.equal(requests.length, 0);
	await edit(false, { incognito: false }, {});
	assert.equal(requests.length, 1);
	assert.equal(requests[0].trigger, "config_change");
	assert.equal(requests[0].config?.["player.ui.enableSpeedButtons"], false);
});

test("buildChangelogUrl builds incremental and paginated queries without clientId", () => {
	assert.equal(
		buildChangelogUrl({ newVersion: "3.2.0", oldVersion: "3.0.0", lang: "zh-CN" }, "https://api.yttweak.com/v1/changelog"),
		"https://api.yttweak.com/v1/changelog?newVersion=3.2.0&oldVersion=3.0.0&lang=zh-CN",
	);
	assert.equal(
		buildChangelogUrl({ start: "3.0.0", limit: 5, lang: "en-US" }, "https://api.yttweak.com/v1/changelog"),
		"https://api.yttweak.com/v1/changelog?start=3.0.0&limit=5&lang=en-US",
	);
	assert.equal(buildChangelogUrl({ limit: 0 }, "https://api.yttweak.com/v1/changelog"), "https://api.yttweak.com/v1/changelog");
});

test("sliceChangelogReleases and createChangelogFetcher fall back to GitHub and cache per session", async () => {
	const sampleReleases: ChangelogRelease[] = [
		{ version: "2.0.4", date: "2026-01-01", changes: { en: { fixed: [{ text: "old fix" }] } } },
		{ version: "3.1.0", date: "2026-12-14", changes: { en: { added: [{ text: "new feature" }] } } },
		{ version: "3.0.0", date: "2026-12-13", changes: { en: { updated: [{ text: "ui refresh" }] } } },
		{ version: "2.1.0", date: "2026-05-01", changes: { en: { added: [{ text: "mid feature" }] } } },
		{ version: "3.0.0", date: "2026-12-13", changes: { en: { updated: [{ text: "duplicate" }] } } },
	];

	const unread = sliceChangelogReleases(sampleReleases, { newVersion: "3.1.0", oldVersion: "2.1.0" });
	assert.deepEqual(
		unread.releases.map((r) => r.version),
		["3.1.0", "3.0.0"],
	);
	assert.equal(unread.hasMore, false);
	assert.equal(unread.nextStart, null);

	const page1 = sliceChangelogReleases(sampleReleases, { newVersion: "3.1.0", limit: 2 });
	assert.deepEqual(
		page1.releases.map((r) => r.version),
		["3.1.0", "3.0.0"],
	);
	assert.equal(page1.hasMore, true);
	assert.equal(page1.nextStart, "3.0.0");

	const page2 = sliceChangelogReleases(sampleReleases, { start: page1.nextStart!, limit: 2 });
	assert.deepEqual(
		page2.releases.map((r) => r.version),
		["2.1.0", "2.0.4"],
	);
	assert.equal(page2.hasMore, false);
	assert.equal(page2.nextStart, null);

	// 1. Primary succeeds -> GitHub fallback is never called.
	const calledUrls: string[] = [];
	const primaryOkFetcher = createChangelogFetcher({
		primaryUrl: "https://api.yttweak.com/v1/changelog",
		fallbackUrl: FALLBACK_CHANGELOG_URL,
		primaryTimeoutMs: 500,
		fallbackTimeoutMs: 500,
		fetchImpl: (async (url: string | URL | Request) => {
			calledUrls.push(String(url));
			return new Response(JSON.stringify({ releases: [sampleReleases[1]], hasMore: true, nextStart: "3.1.0" }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch,
	});
	const okRes = await primaryOkFetcher({ newVersion: "3.1.0", limit: 1, lang: "zh-CN" });
	assert.deepEqual(
		okRes.releases.map((r) => r.version),
		["3.1.0"],
	);
	assert.equal(calledUrls.length, 1);
	assert.ok(calledUrls[0].startsWith("https://api.yttweak.com/v1/changelog"));

	// 2. Primary fails on concurrent calls -> falls back to GitHub once, caches for subsequent pages.
	const fallbackCalls: string[] = [];
	const fallbackFetcher = createChangelogFetcher({
		primaryUrl: "https://api.yttweak.com/v1/changelog",
		fallbackUrl: FALLBACK_CHANGELOG_URL,
		primaryTimeoutMs: 500,
		fallbackTimeoutMs: 500,
		fetchImpl: (async (url: string | URL | Request) => {
			const target = String(url);
			fallbackCalls.push(target);
			if (target.startsWith("https://api.yttweak.com/")) {
				return new Response("Bad Gateway", { status: 502 });
			}
			return new Response(JSON.stringify({ schemaVersion: 1, releases: sampleReleases }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch,
	});
	const [summaryRes, modalRes] = await Promise.all([
		fallbackFetcher({ newVersion: "3.1.0", limit: 1, lang: "zh-CN" }),
		fallbackFetcher({ newVersion: "3.1.0", oldVersion: "2.1.0", lang: "zh-CN" }),
	]);
	assert.deepEqual(
		summaryRes.releases.map((r) => r.version),
		["3.1.0"],
	);
	assert.deepEqual(
		modalRes.releases.map((r) => r.version),
		["3.1.0", "3.0.0"],
	);
	assert.equal(fallbackCalls.filter((u) => u === FALLBACK_CHANGELOG_URL).length, 1);

	const cachedMore = await fallbackFetcher({ start: "3.0.0", limit: 2, lang: "en" });
	assert.deepEqual(
		cachedMore.releases.map((r) => r.version),
		["2.1.0", "2.0.4"],
	);
	assert.equal(fallbackCalls.filter((u) => u === FALLBACK_CHANGELOG_URL).length, 1);

	// 3. Both primary and fallback fail -> rejects without caching; later retry tries primary first again.
	let primaryFail = true;
	let fallbackFail = true;
	const retryCalls: string[] = [];
	const retryFetcher = createChangelogFetcher({
		primaryUrl: "https://api.yttweak.com/v1/changelog",
		fallbackUrl: FALLBACK_CHANGELOG_URL,
		primaryTimeoutMs: 500,
		fallbackTimeoutMs: 500,
		fetchImpl: (async (url: string | URL | Request) => {
			const target = String(url);
			retryCalls.push(target);
			if (target.startsWith("https://api.yttweak.com/")) {
				if (primaryFail) throw new TypeError("Failed to fetch");
				return new Response(JSON.stringify({ releases: [sampleReleases[1]], hasMore: false, nextStart: null }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}
			if (fallbackFail) return new Response("Unavailable", { status: 503 });
			return new Response(JSON.stringify({ releases: sampleReleases }), { status: 200 });
		}) as typeof fetch,
	});
	await assert.rejects(() => retryFetcher({ newVersion: "3.1.0", limit: 1 }));
	primaryFail = false;
	const recovered = await retryFetcher({ newVersion: "3.1.0", limit: 1 });
	assert.deepEqual(
		recovered.releases.map((r) => r.version),
		["3.1.0"],
	);
	assert.equal(retryCalls.filter((u) => u.startsWith("https://api.yttweak.com/")).length, 2);
});

test("sanitizeConfigForTelemetry removes blockedUsers and sanitizes sensitive fields in place", (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => Reflect.deleteProperty(globalThis, "__IS_DEV__"));

	const sanitized = sanitizeConfigForTelemetry({
		"player.ui.enableSpeedButtons": false,
		"comment.blockedUsers": "@secret_user\n@another_user",
		"other.filters.items": [
			{ type: "author", value: "@bad_actor", enabled: true },
			{ type: "author", value: "@disabled_actor", enabled: false },
			{ type: "channel", value: "Secret Channel", enabled: true },
			{ type: "comment", value: "private-keyword", enabled: true },
			{ type: "title", value: "hidden-title", enabled: true },
		],
		"other.customCss.value": "body { /* my-secret-css */ background: red; }",
		"other.logoCountryCode": "MySecretNickname",
		"other.shortcuts.items": [
			{ id: "1", enabled: true, key: "KeyA", action: "speed.up" },
			{ id: "2", enabled: false, key: "KeyB", action: "view.mirror" as never },
			{ id: "3", enabled: true, key: "KeyC", action: "view.screenshot" },
			{ id: "4", enabled: true, key: "KeyD", action: "speed.up" },
		],
		memory: { channels: { UC123: { speed: 2 } } },
	} as Record<string, unknown>);

	assert.equal("comment.blockedUsers" in sanitized, false);
	assert.equal("memory" in sanitized, false);
	assert.equal(sanitized["player.ui.enableSpeedButtons"], false);
	assert.deepEqual(sanitized["other.filters.items"], { author: 1, channel: 1, comment: 1, title: 1 });
	assert.equal(sanitized["other.customCss.value"], true);
	assert.equal(sanitized["other.logoCountryCode"], "custom");
	assert.deepEqual(sanitized["other.shortcuts.items"], ["speed.up", "view.screenshot"]);

	const raw = JSON.stringify(sanitized);
	for (const leak of [
		"@secret_user",
		"@bad_actor",
		"Secret Channel",
		"private-keyword",
		"hidden-title",
		"my-secret-css",
		"MySecretNickname",
		"UC123",
	]) {
		assert.equal(raw.includes(leak), false, `unexpected sensitive value leaked: ${leak}`);
	}

	assert.equal(sanitizeConfigForTelemetry({ "other.logoCountryCode": "jp" })["other.logoCountryCode"], "JP");
	assert.equal(sanitizeConfigForTelemetry({ "other.logoCountryCode": "   " })["other.logoCountryCode"], "");
	assert.equal(sanitizeConfigForTelemetry({ "other.customCss.value": "   " })["other.customCss.value"], false);
});

test("buildTelemetryPayload omits config for level 1 and includes sanitized config for level 2", (t) => {
	Object.assign(globalThis, { __IS_DEV__: false });
	t.after(() => Reflect.deleteProperty(globalThis, "__IS_DEV__"));

	const level1 = buildTelemetryPayload({
		level: 1,
		clientId: "550e8400-e29b-41d4-a716-446655440000",
		extVersion: "3.2.0",
		browser: "chrome",
		os: "windows",
		locale: "zh-CN",
		trigger: "consent",
	});
	assert.equal(level1.level, 1);
	assert.equal("config" in level1, false);

	const level2 = buildTelemetryPayload({
		level: 2,
		clientId: "550e8400-e29b-41d4-a716-446655440000",
		extVersion: "3.2.0",
		browser: "firefox",
		os: "macos",
		locale: "ja-JP",
		trigger: "config_change",
		settings: { "comment.blockedUsers": "@hidden", "other.logoCountryCode": "US" },
	});
	assert.equal(level2.level, 2);
	assert.equal("comment.blockedUsers" in level2.config, false);
	assert.equal(level2.config["other.logoCountryCode"], "US");
	assert.equal(hashTelemetryConfig(level2.config), hashTelemetryConfig({ ...level2.config }));

	assert.equal(detectTelemetryBrowser("Mozilla/5.0 Firefox/145.0", false), "firefox");
	assert.equal(detectTelemetryBrowser("Mozilla/5.0 Chrome/140.0 Edg/140.0", false), "edge");
	assert.equal(detectTelemetryBrowser("Mozilla/5.0 Chrome/140.0 Safari/537.36", false), "chrome");
	assert.equal(detectTelemetryBrowser("Mozilla/5.0 Safari/605.1.15", true), "safari");
	assert.equal(detectTelemetryOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ipados");
	assert.equal(detectTelemetryOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), "macos");
	assert.equal(detectTelemetryOS("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0), "windows");
});

test("telemetry service stores level & clientId only in sync key, never resurrects cleared ID, throttles 12h heartbeats, and surfaces save failures", async (t) => {
	const localStore: Record<string, unknown> = { uiLocale: "zh-CN" };
	const syncStore: Record<string, unknown> = {
		settings: { "player.ui.enableSpeedButtons": true },
	};
	const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
	const HOUR = 60 * 60 * 1000;
	let currentTime = 1_000_000;
	let incognito = false;
	let firefoxGranted = true;
	let failNextSyncWrite = false;
	let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0 Safari/537.36";

	const fakeNavigator = {
		get userAgent() {
			return ua;
		},
		maxTouchPoints: 0,
	};
	Object.defineProperty(globalThis, "navigator", { value: fakeNavigator, configurable: true });
	Object.assign(globalThis, {
		__IS_DEV__: false,
		__APP_BRANDING__: { isSafari: false, displayName: "YouTube Tweak", compactName: "YouTubeTweak" },
		browser: {
			runtime: { getManifest: () => ({ version: "3.2.0" }) },
			i18n: { getUILanguage: () => "en-US" },
			permissions: {
				getAll: async () => ({ data_collection: firefoxGranted ? ["technicalAndInteraction"] : [] }),
			},
			storage: {
				local: {
					get: async (keys?: string | string[]) => {
						if (!keys) return { ...localStore };
						const list = Array.isArray(keys) ? keys : [keys];
						return Object.fromEntries(list.filter((k) => k in localStore).map((k) => [k, localStore[k]]));
					},
					set: async (patch: Record<string, unknown>) => Object.assign(localStore, patch),
				},
				sync: {
					get: async (keys?: string | string[]) => {
						if (!keys) return { ...syncStore };
						const list = Array.isArray(keys) ? keys : [keys];
						return Object.fromEntries(list.filter((k) => k in syncStore).map((k) => [k, syncStore[k]]));
					},
					set: async (patch: Record<string, unknown>) => {
						if (failNextSyncWrite) {
							failNextSyncWrite = false;
							throw new Error("QUOTA_BYTES quota exceeded");
						}
						Object.assign(syncStore, patch);
					},
				},
			},
		},
	});

	t.after(() => {
		for (const key of ["__IS_DEV__", "__APP_BRANDING__", "browser"]) Reflect.deleteProperty(globalThis, key);
	});

	const service = createTelemetryService({
		isIncognito: async () => incognito,
		now: () => currentTime,
		heartbeatIntervalMs: 12 * HOUR,
		configDebounceMs: 10,
		url: "https://analytics.local.yttweak.com/v1/telemetry",
		fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
			requests.push({ url: String(url), body: JSON.parse(String(init?.body)) });
			return new Response(null, { status: 204 });
		}) as typeof fetch,
	});
	t.after(() => service.dispose());

	// Default state keeps level 0, menuBadgeSeen false, and zero requests.
	let snap = await service.getSnapshot();
	assert.equal(snap.state.level, 0);
	assert.equal(snap.state.decided, false);
	assert.equal(snap.state.menuBadgeSeen, false);
	assert.equal(snap.state.clientId, null);
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 0);

	// Failed sync write rejects setLevel without marking decided or sending any request.
	failNextSyncWrite = true;
	await assert.rejects(() => service.setLevel(1), /QUOTA_BYTES/);
	snap = await service.getSnapshot();
	assert.equal(snap.state.decided, false);
	assert.equal(snap.state.level, 0);
	assert.equal(requests.length, 0);

	// Opting into level 1 saves level + clientId only in standalone sync key (never in settings or local) and sends consent once.
	snap = await service.setLevel(1);
	await new Promise((r) => setTimeout(r, 0));
	assert.equal(snap.state.level, 1);
	assert.equal(snap.state.decided, true);
	assert.equal(snap.state.menuBadgeSeen, true);
	assert.ok(snap.state.clientId);
	assert.deepEqual(syncStore[TELEMETRY_SYNC_STORAGE_KEY], { level: 1, clientId: snap.state.clientId });
	assert.equal("clientId" in (localStore[TELEMETRY_STORAGE_KEY] as Record<string, unknown>), false);
	assert.equal("yttweak.telemetryLevel" in (syncStore.settings as Record<string, unknown>), false);
	assert.equal("yttweak.telemetryClientId" in (syncStore.settings as Record<string, unknown>), false);
	assert.equal(requests.length, 1);
	assert.equal(requests[0].body.level, 1);
	assert.equal("config" in requests[0].body, false);
	assert.equal(requests[0].body.trigger, "consent");

	// Hourly page pings over the next 11 hours never emit extra heartbeats; once 12h passes, only one heartbeat is sent.
	for (let h = 1; h <= 11; h++) {
		currentTime += HOUR;
		assert.equal(await service.maybeSendHeartbeat(), false);
	}
	assert.equal(requests.length, 1);
	currentTime += HOUR;
	const concurrent = await Promise.all([service.maybeSendHeartbeat(), service.maybeSendHeartbeat(), service.maybeSendHeartbeat()]);
	assert.equal(concurrent.some(Boolean), true);
	assert.equal(requests.length, 2);
	assert.equal(requests[1].body.trigger, "heartbeat");

	// Incognito blocks sending and rejects saving.
	incognito = true;
	currentTime += 13 * HOUR;
	assert.equal(await service.maybeSendHeartbeat(), false);
	await assert.rejects(() => service.setLevel(2), /Incognito/);
	assert.equal(requests.length, 2);
	incognito = false;

	// Firefox system data_collection_permissions denial blocks sending.
	ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0";
	firefoxGranted = false;
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 2);
	firefoxGranted = true;

	// Opting into level 2 sends sanitized config and keeps the same clientId.
	const initialId = snap.state.clientId;
	await service.setLevel(2);
	await new Promise((r) => setTimeout(r, 0));
	assert.equal(requests.length, 3);
	assert.equal(requests[2].body.level, 2);
	assert.equal(typeof requests[2].body.config, "object");
	assert.equal(requests[2].body.clientId, initialId);

	// Changing telemetrySync alone does not trigger a config_change report; changing settings does.
	service.handleConsentChanged(syncStore[TELEMETRY_SYNC_STORAGE_KEY]);
	await new Promise((r) => setTimeout(r, 30));
	assert.equal(requests.length, 3);
	(syncStore.settings as Record<string, unknown>)["player.ui.enableSpeedButtons"] = false;
	service.handleSettingsSaved();
	await new Promise((r) => setTimeout(r, 30));
	assert.equal(requests.length, 4);
	assert.equal(requests[3].body.trigger, "config_change");

	// Switching back to level 0 keeps clientId in sync storage and sends nothing.
	snap = await service.setLevel(0);
	assert.equal(snap.state.level, 0);
	assert.equal(snap.state.clientId, initialId);
	assert.deepEqual(syncStore[TELEMETRY_SYNC_STORAGE_KEY], { level: 0, clientId: initialId });
	assert.equal(requests.length, 4);
	currentTime += 13 * HOUR;
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(requests.length, 4);

	// Re-enabling level 1 reuses the preserved clientId.
	snap = await service.setLevel(1);
	await new Promise((r) => setTimeout(r, 0));
	assert.equal(snap.state.clientId, initialId);
	assert.equal(requests.length, 5);
	assert.equal(requests[4].body.clientId, initialId);

	// Clearing sync storage never resurrects an old clientId from local storage.
	delete syncStore[TELEMETRY_SYNC_STORAGE_KEY];
	snap = await service.getSnapshot();
	assert.equal(snap.state.clientId, null);
	assert.equal(syncStore[TELEMETRY_SYNC_STORAGE_KEY], undefined);
});

test("Firefox requests permission inside the click handler without a preceding async query", async (t) => {
	const { permissions } = mockTelemetry(t);
	let requestCalledSync = false;
	const query = t.mock.method(permissions, "getAll");
	Object.assign(permissions, {
		request: async () => {
			requestCalledSync = true;
			return true;
		},
	});

	const permPromise = requestFirefoxTelemetryPermission("denied");
	assert.equal(requestCalledSync, true);
	assert.equal(query.mock.callCount(), 0);
	assert.equal(await permPromise, true);
});

test("telemetry backs off for 12 hours after failed reports across heartbeats and config changes", async (t) => {
	const localStore: Record<string, unknown> = { uiLocale: "zh-CN" };
	const syncStore: Record<string, unknown> = {
		settings: { "player.ui.enableSpeedButtons": true },
	};
	const HOUR = 60 * 60 * 1000;
	let currentTime = 5_000_000;
	let mode: "network_error" | "http_500" | "ok" = "network_error";
	const attempts: Array<{ trigger: unknown }> = [];

	Object.defineProperty(globalThis, "navigator", {
		value: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0 Safari/537.36", maxTouchPoints: 0 },
		configurable: true,
	});
	Object.assign(globalThis, {
		__IS_DEV__: false,
		__APP_BRANDING__: { isSafari: false, displayName: "YouTube Tweak", compactName: "YouTubeTweak" },
		browser: {
			runtime: { getManifest: () => ({ version: "3.2.0" }) },
			i18n: { getUILanguage: () => "en-US" },
			permissions: { contains: async () => true },
			storage: {
				local: {
					get: async (keys?: string | string[]) => {
						if (!keys) return { ...localStore };
						const list = Array.isArray(keys) ? keys : [keys];
						return Object.fromEntries(list.filter((k) => k in localStore).map((k) => [k, localStore[k]]));
					},
					set: async (patch: Record<string, unknown>) => Object.assign(localStore, patch),
				},
				sync: {
					get: async (keys?: string | string[]) => {
						if (!keys) return { ...syncStore };
						const list = Array.isArray(keys) ? keys : [keys];
						return Object.fromEntries(list.filter((k) => k in syncStore).map((k) => [k, syncStore[k]]));
					},
					set: async (patch: Record<string, unknown>) => Object.assign(syncStore, patch),
				},
			},
		},
	});
	t.after(() => {
		for (const key of ["__IS_DEV__", "__APP_BRANDING__", "browser"]) Reflect.deleteProperty(globalThis, key);
	});

	const service = createTelemetryService({
		isIncognito: async () => false,
		now: () => currentTime,
		heartbeatIntervalMs: 12 * HOUR,
		configDebounceMs: 10,
		url: "https://analytics.local.yttweak.com/v1/telemetry",
		fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
			const body = JSON.parse(String(init?.body)) as { trigger?: unknown };
			attempts.push({ trigger: body.trigger });
			if (mode === "network_error") throw new TypeError("Failed to fetch");
			if (mode === "http_500") return new Response("Server Error", { status: 500 });
			return new Response(null, { status: 204 });
		}) as typeof fetch,
	});
	t.after(() => service.dispose());

	// Initial consent attempt fails with network error -> schedules 12h retry cooldown.
	await service.setLevel(2);
	await new Promise((r) => setTimeout(r, 10));
	assert.equal(attempts.length, 1);
	assert.equal(attempts[0].trigger, "consent");
	let snap = await service.getSnapshot();
	assert.equal(snap.state.lastSentAt, 0);
	assert.equal(snap.state.retryAfterAt, currentTime + 12 * HOUR);

	// During the next 11 hours, hourly heartbeats and config edits must not retry.
	for (let h = 1; h <= 11; h++) {
		currentTime += HOUR;
		assert.equal(await service.maybeSendHeartbeat(), false);
	}
	(syncStore.settings as Record<string, unknown>)["player.ui.enableSpeedButtons"] = false;
	service.handleSettingsSaved();
	await new Promise((r) => setTimeout(r, 30));
	assert.equal(attempts.length, 1);

	// After 12 hours, retry once -> HTTP 500 extends cooldown for another 12 hours.
	currentTime += HOUR;
	mode = "http_500";
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(attempts.length, 2);
	assert.equal(attempts[1].trigger, "heartbeat");
	snap = await service.getSnapshot();
	assert.equal(snap.state.retryAfterAt, currentTime + 12 * HOUR);

	currentTime += 6 * HOUR;
	assert.equal(await service.maybeSendHeartbeat(), false);
	assert.equal(attempts.length, 2);

	// After another 6 hours (12h since HTTP 500), backend recovers -> succeeds and clears retryAfterAt.
	currentTime += 6 * HOUR;
	mode = "ok";
	assert.equal(await service.maybeSendHeartbeat(), true);
	assert.equal(attempts.length, 3);
	snap = await service.getSnapshot();
	assert.equal(snap.state.lastSentAt, currentTime);
	assert.equal(snap.state.retryAfterAt, 0);

	// Subsequent config changes report normally again.
	(syncStore.settings as Record<string, unknown>)["player.ui.enableSpeedButtons"] = true;
	service.handleSettingsSaved();
	await new Promise((r) => setTimeout(r, 30));
	assert.equal(attempts.length, 4);
	assert.equal(attempts[3].trigger, "config_change");
});
