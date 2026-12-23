import type { Config } from "@/defaultConfig";

export const READ_CHANGELOG_VERSION_STORAGE_KEY = "readChangelogVersion";
export const PRIVACY_POLICY_URL = "https://yttweak.com/privacy";
export const CHANGELOG_URL = "https://raw.githubusercontent.com/xlch88/YouTubeTweak/refs/heads/main/changelog.json";

export interface ChangelogItem {
	scope?: string;
	text: string;
}

export type ChangelogGroupType = "added" | "updated" | "changed" | "fixed" | "removed" | "deprecated" | "security";

export interface ChangelogRelease {
	version: string;
	date?: string;
	changes: Record<string, Partial<Record<ChangelogGroupType, ChangelogItem[]>>>;
}

export interface ChangelogResponse {
	schemaVersion?: number;
	releases: ChangelogRelease[];
	hasMore?: boolean;
	nextStart?: string | null;
}

export interface ChangelogQuery {
	newVersion?: string;
	oldVersion?: string;
	start?: string;
	limit?: number;
}

export function isValidChangelogResponse(data: unknown): data is ChangelogResponse {
	if (!data || typeof data !== "object") return false;
	const releases = (data as Partial<ChangelogResponse>).releases;
	return (
		Array.isArray(releases) &&
		releases.every((release) => typeof release?.version === "string" && !!release.changes && typeof release.changes === "object")
	);
}

export function sliceChangelogReleases(releases: ChangelogRelease[], query: ChangelogQuery = {}): ChangelogResponse {
	const deduped = new Map<string, ChangelogRelease>();
	for (const release of releases) {
		if (!deduped.has(release.version)) deduped.set(release.version, release);
	}
	let filtered = [...deduped.values()].sort((left, right) => compareVersions(right.version, left.version));
	if (query.newVersion) {
		filtered = filtered.filter((release) => compareVersions(release.version, query.newVersion!) <= 0);
	}
	if (query.oldVersion) {
		filtered = filtered.filter((release) => compareVersions(release.version, query.oldVersion!) > 0);
	}
	if (query.start) {
		filtered = filtered.filter((release) => compareVersions(release.version, query.start!) < 0);
	}
	if (typeof query.limit === "number" && Number.isInteger(query.limit) && query.limit > 0) {
		const page = filtered.slice(0, query.limit);
		const hasMore = filtered.length > query.limit;
		return {
			releases: page,
			hasMore,
			nextStart: hasMore ? (page.at(-1)?.version ?? null) : null,
		};
	}
	return {
		releases: filtered,
		hasMore: false,
		nextStart: null,
	};
}

export function createChangelogFetcher(fetchImpl = fetch) {
	let releasesPromise: Promise<ChangelogRelease[]> | undefined;

	async function loadReleases() {
		if (import.meta.env?.MODE === "demo") return (await import("../../changelog.json")).default.releases;

		const response = await fetchImpl(CHANGELOG_URL, {
			cache: "no-store",
			credentials: "omit",
			signal: AbortSignal.timeout?.(15_000),
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const data: unknown = await response.json();
		if (!isValidChangelogResponse(data)) throw new Error("Invalid changelog");
		return data.releases;
	}

	return async function fetchChangelog(query: ChangelogQuery = {}) {
		releasesPromise ??= loadReleases().catch((error) => {
			releasesPromise = undefined;
			throw error;
		});
		return sliceChangelogReleases(await releasesPromise, query);
	};
}

const VERSION_NOTICE_POPUP_URL = "popup.html?action=popup&tab=general&changelog=1";
// Explicit X.Y.Z releases only. A fourth build number shares the same read state.
export const MAJOR_UPDATE_VERSIONS = new Set<string>();
const BADGE_TEXT = "new";
const BADGE_BACKGROUND_COLOR = "#ff9800";
const BADGE_TEXT_COLOR = "#ffffff";

function getActionApi() {
	return browser.action || browser.browserAction;
}

function getFeatureVersion(version: string) {
	return version.split(/[.-]/).slice(0, 3).join(".");
}

export function compareVersions(left: string, right: string) {
	const leftParts = left.split(/[.-]/);
	const rightParts = right.split(/[.-]/);
	for (let i = 0; i < Math.max(leftParts.length, rightParts.length); i++) {
		const leftValue = Number(leftParts[i] || 0);
		const rightValue = Number(rightParts[i] || 0);
		if ((Number.isFinite(leftValue) ? leftValue : 0) > (Number.isFinite(rightValue) ? rightValue : 0)) return 1;
		if ((Number.isFinite(leftValue) ? leftValue : 0) < (Number.isFinite(rightValue) ? rightValue : 0)) return -1;
	}
	return 0;
}

export async function syncVersionNoticeBadge() {
	const actionApi = getActionApi();
	const [changelogData, settingsData] = await Promise.all([
		browser.storage.local.get(READ_CHANGELOG_VERSION_STORAGE_KEY),
		browser.storage.sync.get("settings"),
	]);
	const appVersion = browser.runtime.getManifest().version;
	const readChangelogVersion = changelogData[READ_CHANGELOG_VERSION_STORAGE_KEY];
	const disabled = (settingsData.settings as Partial<Config> | undefined)?.["yttweak.disableUpdateNotice"] === true;
	const version = getFeatureVersion(appVersion);
	const unread = typeof readChangelogVersion !== "string" || getFeatureVersion(readChangelogVersion) !== version;
	const showBadge = unread && (!disabled || MAJOR_UPDATE_VERSIONS.has(version));

	await actionApi.setBadgeText({ text: showBadge ? BADGE_TEXT : "" }).catch(() => {});
	if (!showBadge) return "popup.html";

	await actionApi.setBadgeBackgroundColor({ color: BADGE_BACKGROUND_COLOR }).catch(() => {});
	if ("setBadgeTextColor" in actionApi) {
		await actionApi.setBadgeTextColor({ color: BADGE_TEXT_COLOR }).catch(() => {});
	}
	return VERSION_NOTICE_POPUP_URL;
}

export async function markChangelogVersionRead() {
	await browser.storage.local.set({ [READ_CHANGELOG_VERSION_STORAGE_KEY]: browser.runtime.getManifest().version });
}
