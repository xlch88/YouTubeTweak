<template>
	<div id="general-about" ref="container">
		<div class="identity">
			<div class="art"><img :src="branding.logo" alt="" /></div>
			<h1>{{ branding.displayName }}</h1>
			<div class="version" dir="ltr">
				v{{ APP_INFO.version }} <i />
				<a :href="APP_INFO.commit.url" target="_blank" rel="noopener noreferrer">{{ APP_INFO.commit.id }} ↗</a>
			</div>
			<time dir="ltr" :datetime="APP_INFO.build">Built at {{ APP_INFO.build }}</time>
			<button
				v-if="demo || !waitUpdate"
				class="check"
				type="button"
				:aria-busy="checking"
				:disabled="checking || !!cooldownMessage"
				@click="requestUpdateCheck"
			>
				<svg viewBox="0 0 24 24"><path d="M3 10a9 9 0 0 1 15-5l3 3m0-6v6h-6M21 14a9 9 0 0 1-15 5l-3-3m0 6v-6h6" /></svg>
				{{ $t(cooldownMessage || "general.check") }}
			</button>
			<div v-else class="update">
				<b>{{ $t("general.update.tips.0", { version: waitUpdate }) }}</b><br />{{ $t("general.update.tips.1") }}
				<button @click="showChangelog('pending')">{{ $t("general.update.buttons.log") }}</button>
				<button @click="updateNow">{{ $t("general.update.buttons.update") }}</button>
			</div>
			<footer>
				© {{ new Date().getFullYear() }} <a href="https://yttweak.com/" target="_blank" rel="noopener noreferrer">Dark495</a>
			</footer>
		</div>
		<div class="side">
			<Transition name="panel-slide" mode="out-in" @enter="restoreScroll">
				<div v-if="!page" class="home">
					<div class="news">
						<div class="heading">
							<h2>{{ $t("general.changelog.title") }}</h2>
							<button @click="showChangelog('manual')">{{ $t("general.about.link.changelog") }} ›</button>
						</div>
						<div v-if="summaryLoading" role="status">{{ $t("general.changelog.loading") }}</div>
						<div v-else-if="summaryError" class="load-error" role="alert">
							{{ $t(summaryError) }}
							<button @click="loadSummaryChangelog">{{ $t("other.experiments.retry") }}</button>
						</div>
						<div class="highlights" v-else-if="recent">
							<button
								type="button"
								class="entry"
								v-for="group in recent.groups.slice(0, 3)"
								:key="group.type"
								@click="showChangelog('current')"
							>
								<strong :class="group.badge">{{ $t("general.changelog.groups." + group.badge) }}</strong>
								<span>
									<b v-if="group.items[0].scope">{{ group.items[0].scope }}</b>
									<span class="description" :title="group.items[0].text">{{ group.items[0].text }}</span>
									<span v-if="group.items.length > 1" class="more-count">
										{{ $t("general.changelog.moreItems", { count: group.items.length - 1 }) }}
									</span>
								</span>
							</button>
						</div>
						<button v-else class="history" @click="showChangelog('manual')">{{ $t("general.changelog.buttons.view") }}</button>
					</div>
					<div class="menu">
						<button @click="page = 'preferences'">
							<svg viewBox="0 0 24 24">
								<path
									d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z"
								/></svg
							>{{ $t("general.preferences") }}<i v-if="networkFeatures" :title="$t('general.warning.tips.title')" />
						</button>
						<button v-if="!demo" @click="page = 'manage'">
							<svg viewBox="0 0 24 24"><path d="M3 5h7l2 3h9v12H3zM3 10h18" /></svg>{{ $t("general.manage") }}
						</button>
						<button @click="openTelemetryPage">
							<svg viewBox="0 0 24 24">
								<path d="M4 19h16M7 15v-4m5 4V6m5 9v-6" /></svg
							>{{ $t("general.telemetry.title") }}<i v-if="showTelemetryBadge" class="telemetry-dot" />
						</button>
					</div>
					<div class="links">
						<a href="https://github.com/xlch88/YouTubeTweak" target="_blank" rel="noopener noreferrer"
							><svg viewBox="0 0 24 24"><path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" /></svg
							>{{ $t("general.about.link.github") }}</a
						>
						<a href="https://github.com/xlch88/YouTubeTweak/issues" target="_blank" rel="noopener noreferrer"
							><svg viewBox="0 0 24 24"><path d="M6 18H3V4h18v14h-9l-6 4zM8 9h8m-8 4h5" /></svg
							>{{ $t("general.about.link.issue") }}</a
						>
						<a :href="PRIVACY_POLICY_URL" target="_blank" rel="noopener noreferrer"
							><svg viewBox="0 0 24 24">
								<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" /></svg
							>{{ $t("general.telemetry.privacyPolicy") }}</a
						>
					</div>
				</div>
				<div v-else class="grouped-settings">
					<div class="back">
						<button @click="page = ''" :aria-label="$t('tabs.general.title')">
							<svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
						</button>
						<h2>{{ $t(page === "telemetry" ? "general.telemetry.title" : "general." + page) }}</h2>
					</div>
					<template v-if="page === 'preferences'">
						<div class="card">
							<div id="general-language" class="form-item">
								<span>{{ $t("general.interfaceLanguage") }}</span>
								<a
									:href="'https://github.com/xlch88/YoutubeTweak/blob/main/docs/TRANSLATORS.md#' + locale"
									target="_blank"
									rel="noopener noreferrer"
									>{{ $t("general.language.link.translator") }} ↗</a
								>
								<select
									@change="setLocale(($event.target as HTMLSelectElement).value)"
									:value="locale"
									:aria-label="$t('general.interfaceLanguage')"
								>
									<option v-for="(name, key) in locales" :key="key" :value="key" dir="auto">{{ name }}</option>
								</select>
							</div>
							<SettingSwitch
								id="general-update"
								v-model="config['yttweak.disableUpdateNotice']"
								label-key="general.update.checkbox.disableNotice"
							>
								<DocsHelpLink anchor="general-update-notice-disable" />
							</SettingSwitch>
						</div>
						<div class="notice" v-if="networkFeatures">
							<b>{{ $t("general.warning.tips.title") }}</b><br />{{
								$t("general.warning.tips.fetchHooker", { features: networkFeatures })
							}}
						</div>
					</template>
					<TelemetryCard v-else-if="page === 'telemetry'" />
					<ConfigCard v-else-if="!demo" />
				</div>
			</Transition>
		</div>
		<Modal :open="changelogModalVisible" :title="changelogModalTitle" @close="changelogModalVisible = false">
			<template #heading
				><span class="subtitle">{{ changelogModalSubtitle }}</span
				><a :href="changelogGithubUrl" target="_blank" rel="noopener noreferrer">CHANGELOG.md ↗</a></template
			>
			<div v-if="modalLoading" role="status">{{ $t("general.changelog.loading") }}</div>
			<div v-else-if="modalError" class="load-error" role="alert">
				{{ $t(modalError) }}
				<button @click="loadModalChangelog">{{ $t("other.experiments.retry") }}</button>
			</div>
			<template v-else-if="changelogReleases.length">
				<details
					class="release"
					v-for="(release, i) in changelogReleases"
					:key="release.version"
					:open="!i || changelogMode === 'unread' || release.version === recent?.version"
				>
					<summary>
						v{{ release.version }} <small v-if="release.version === recent?.version">{{ $t("general.current") }}</small><time>{{
							release.date
						}}</time>
					</summary>
					<div class="change" v-for="group in release.groups" :key="group.type">
						<strong :class="group.badge">{{ $t("general.changelog.groups." + group.badge) }}</strong>
						<ul>
							<li v-for="(item, index) in group.items" :key="index">
								<b v-if="item.scope">{{ item.scope }} · </b>{{ item.text }}
							</li>
						</ul>
					</div>
				</details>
				<div v-if="canLoadMore" class="load-more">
					<button type="button" :disabled="modalLoadingMore" @click="loadMoreChangelog">
						{{ $t(modalLoadingMore ? "general.changelog.loading" : "general.changelog.buttons.loadMore") }}
					</button>
				</div>
				<div v-if="modalMoreError" class="load-error" role="alert">
					{{ $t(modalMoreError) }}
				</div>
			</template>
			<div v-else>{{ $t("general.changelog.empty") }}</div>
		</Modal>
	</div>
</template>
<script lang="ts">
import { ref } from "vue";

// Shared across tab switches within this popup document only.
const checking = ref(false);
const cooldownMessage = ref("");
const waitUpdate = ref("");
</script>
<script setup lang="ts">
import { toastKey } from "../../util/feedback";
import { inject, computed, defineAsyncComponent, onBeforeUnmount, shallowRef, watch } from "vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import TelemetryCard from "./TelemetryCard.vue";
import { locales, setLocale } from "../../util/i18n";
import { useI18n } from "vue-i18n";
import { branding, params } from "../../util/popup";
import { usePanel, useScrollPosition } from "../../util/navigation";
import Modal from "../../components/Modal.vue";

import {
	PRIVACY_POLICY_URL,
	READ_CHANGELOG_VERSION_STORAGE_KEY,
	compareVersions,
	createChangelogFetcher,
	markChangelogVersionRead,
	type ChangelogGroupType,
	type ChangelogItem,
	type ChangelogRelease,
} from "@/util/versionNotice";
import { TELEMETRY_STORAGE_KEY, isExtensionIncognito, normalizeTelemetryState } from "@/util/telemetry";
import useConfigStore from "../../util/config";
import { needsCaptionHook } from "@/util/subtitleTracks";
const demo = import.meta.env.MODE === "demo";
const ConfigCard = demo ? null : defineAsyncComponent(() => import("./ConfigCard.vue"));
const page = usePanel(
	"general",
	demo ? (["", "preferences", "telemetry"] as const) : (["", "preferences", "manage", "telemetry"] as const),
);
const container = ref<HTMLElement>();
const restoreScroll = useScrollPosition(container, () => "general." + page.value);
const config = useConfigStore();
const { t, locale } = useI18n();

const APP_INFO = window.__APP_INFO__;

const networkFeatures = computed(() => {
	const features: string[] = [];
	if (needsCaptionHook(config)) features.push(t("tabs.subtitle.title"));
	if (config["player.settings.volumeBalance"]) features.push(t("player.other.checkbox.volumeBalance"));
	if (config["other.premiumLogo.enable"]) features.push(t("other.appearance.checkbox.premiumLogo"));
	if (config["other.logoCountryCode"]) features.push(t("other.appearance.logoCountryCode"));
	return features.join(" · ");
});
const showTelemetryBadge = ref(true);

function syncTelemetryBadge(raw: unknown) {
	showTelemetryBadge.value = !normalizeTelemetryState(raw).menuBadgeSeen;
}

browser.storage.local
	.get(TELEMETRY_STORAGE_KEY)
	.then((data) => {
		syncTelemetryBadge(data[TELEMETRY_STORAGE_KEY]);
	})
	.catch(() => {});

const onTelemetryStorageChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
	if (area === "local" && TELEMETRY_STORAGE_KEY in changes) {
		syncTelemetryBadge(changes[TELEMETRY_STORAGE_KEY]?.newValue);
	}
};
browser.storage.onChanged.addListener(onTelemetryStorageChanged);
onBeforeUnmount(() => {
	browser.storage.onChanged.removeListener(onTelemetryStorageChanged);
});

function openTelemetryPage() {
	page.value = "telemetry";
	if (showTelemetryBadge.value && !isExtensionIncognito()) {
		showTelemetryBadge.value = false;
		void browser.runtime.sendMessage({ type: "telemetry:markMenuSeen", incognito: false }).catch(() => {});
	}
}

const toast = inject(toastKey)!;

if (!demo) {
	browser.storage.local.get("waitUpdate").then((data) => {
		if (data.waitUpdate) {
			waitUpdate.value = data.waitUpdate as string;
		}
	});
}
async function requestUpdateCheck() {
	if (waitUpdate.value || checking.value || cooldownMessage.value) {
		return;
	}

	checking.value = true;
	try {
		const animation = new Promise<void>((resolve) => window.setTimeout(resolve, 1050));
		if (demo) return await animation;
		const [check] = await Promise.allSettled([Promise.resolve().then(() => browser.runtime.requestUpdateCheck()), animation]);
		if (check.status === "rejected") throw check.reason;
		const result = check.value as {
			status: "throttled" | "no_update" | "update_available";
			version?: string;
		};
		if (result.status === "update_available") {
			waitUpdate.value = result.version || "";
		} else if (result.status === "no_update" || result.status === "throttled") {
			cooldownMessage.value = result.status === "no_update" ? "general.update.alert.noUpdate" : "general.update.alert.busy";
			window.setTimeout(() => (cooldownMessage.value = ""), 60_000);
		}
	} catch {
		toast(t("general.update.alert.unsupportedUpdate"));
	} finally {
		checking.value = false;
	}
}
function updateNow() {
	browser.storage.local.set({ needReloadTabs: true }).then(() => {
		browser.runtime.reload();
	});
}

type ChangelogBadgeType = "added" | "updated" | "fixed";
type ChangelogMode = "unread" | "manual" | "current" | "pending";

const CHANGELOG_PAGE_LIMIT = 5;
const fetchChangelogPage = createChangelogFetcher();
const changelogGroupTypes: ChangelogGroupType[] = ["added", "updated", "changed", "fixed", "removed", "deprecated", "security"];
const changelogModalVisible = ref(false);
const changelogMode = ref<ChangelogMode>("manual");
const changelogFromVersion = ref("");
const changelogRange = computed(() => {
	if (changelogMode.value === "pending") return { oldVersion: APP_INFO.version, newVersion: waitUpdate.value };
	if (changelogMode.value === "unread") return { oldVersion: changelogFromVersion.value, newVersion: APP_INFO.version };
	return null;
});

const changelogModalTitle = computed(() => {
	return changelogMode.value === "unread" ? t("general.changelog.title") : t("general.changelog.manualTitle");
});
const changelogModalSubtitle = computed(() => {
	if (changelogRange.value) {
		return t("general.changelog.subtitle", { from: changelogRange.value.oldVersion, to: changelogRange.value.newVersion });
	}
	return t("general.changelog.currentSubtitle", { version: APP_INFO.version });
});
const changelogGithubUrl = computed(() => {
	if (locale.value.startsWith("zh")) return "https://github.com/xlch88/YouTubeTweak/blob/main/docs/zh-cn/CHANGELOG.md";
	if (locale.value.startsWith("ja")) return "https://github.com/xlch88/YouTubeTweak/blob/main/docs/ja/CHANGELOG.md";
	return "https://github.com/xlch88/YouTubeTweak/blob/main/CHANGELOG.md";
});

function toBadgeType(type: ChangelogGroupType): ChangelogBadgeType {
	if (type === "added") return "added";
	if (type === "fixed" || type === "security") return "fixed";
	return "updated";
}

function getReleaseChanges(release: ChangelogRelease): Partial<Record<ChangelogGroupType, ChangelogItem[]>> {
	return (
		release.changes[locale.value] ||
		release.changes[locale.value.split("-")[0]] ||
		release.changes.en ||
		Object.values(release.changes)[0] ||
		{}
	);
}

function formatReleases(list: ChangelogRelease[]) {
	const deduped = new Map<string, ChangelogRelease>();
	for (const release of list) {
		if (!deduped.has(release.version)) deduped.set(release.version, release);
	}
	return [...deduped.values()]
		.sort((left, right) => compareVersions(right.version, left.version))
		.map((release) => {
			const changes = getReleaseChanges(release);
			return {
				version: release.version,
				date: release.date,
				groups: changelogGroupTypes
					.map((type) => ({
						type,
						badge: toBadgeType(type),
						items: changes[type] || [],
					}))
					.filter((group) => group.items.length > 0),
			};
		})
		.filter((release) => release.groups.length > 0);
}

const summaryReleases = shallowRef<ChangelogRelease[]>([]);
const summaryLoading = ref(false);
const summaryError = ref("");
let summaryRequestId = 0;

async function loadSummaryChangelog() {
	const requestId = ++summaryRequestId;
	summaryLoading.value = true;
	summaryError.value = "";
	try {
		const data = await fetchChangelogPage({ newVersion: APP_INFO.version, limit: 1 });
		if (requestId !== summaryRequestId) return;
		summaryReleases.value = data.releases;
	} catch {
		if (requestId !== summaryRequestId) return;
		summaryError.value = "general.changelog.error";
	} finally {
		if (requestId === summaryRequestId) summaryLoading.value = false;
	}
}

const recent = computed(() =>
	formatReleases(summaryReleases.value).find((release) => compareVersions(release.version, APP_INFO.version) === 0),
);

const modalRawReleases = shallowRef<ChangelogRelease[]>([]);
const modalLoading = ref(false);
const modalLoadingMore = ref(false);
const modalError = ref("");
const modalMoreError = ref("");
const modalHasMore = ref(false);
const modalNextStart = ref<string | null>(null);
let modalRequestId = 0;

const changelogReleases = computed(() => formatReleases(modalRawReleases.value));
const canLoadMore = computed(() => {
	if (modalHasMore.value && modalNextStart.value) return true;
	return changelogMode.value === "unread" && changelogReleases.value.length > 0;
});

async function loadModalChangelog() {
	const requestId = ++modalRequestId;
	modalLoading.value = true;
	modalLoadingMore.value = false;
	modalError.value = "";
	modalMoreError.value = "";
	modalHasMore.value = false;
	modalNextStart.value = null;
	try {
		if (changelogMode.value === "current") {
			modalRawReleases.value = summaryReleases.value.filter((release) => release.version === recent.value?.version);
			return;
		}
		let data = await fetchChangelogPage(changelogRange.value ?? { newVersion: APP_INFO.version, limit: CHANGELOG_PAGE_LIMIT });
		if (requestId !== modalRequestId) return;
		if (changelogMode.value === "unread" && !data.releases.length) {
			changelogMode.value = "manual";
			data = await fetchChangelogPage({ newVersion: APP_INFO.version, limit: CHANGELOG_PAGE_LIMIT });
			if (requestId !== modalRequestId) return;
		}
		modalRawReleases.value = data.releases;
		modalHasMore.value = Boolean(data.hasMore);
		modalNextStart.value = typeof data.nextStart === "string" ? data.nextStart : null;
	} catch {
		if (requestId !== modalRequestId) return;
		modalError.value = "general.changelog.error";
	} finally {
		if (requestId === modalRequestId) modalLoading.value = false;
	}
}

async function loadMoreChangelog() {
	if (modalLoading.value || modalLoadingMore.value) return;
	const cursor = modalNextStart.value || changelogReleases.value.at(-1)?.version || "";
	if (!cursor) return;
	const requestId = ++modalRequestId;
	modalLoadingMore.value = true;
	modalMoreError.value = "";
	try {
		const data = await fetchChangelogPage({ start: cursor, limit: CHANGELOG_PAGE_LIMIT });
		if (requestId !== modalRequestId) return;
		changelogMode.value = "manual";
		modalRawReleases.value = [...modalRawReleases.value, ...data.releases];
		modalHasMore.value = Boolean(data.hasMore);
		modalNextStart.value = typeof data.nextStart === "string" ? data.nextStart : null;
	} catch {
		if (requestId !== modalRequestId) return;
		modalMoreError.value = "general.changelog.error";
	} finally {
		if (requestId === modalRequestId) modalLoadingMore.value = false;
	}
}

let noticePending = false;
async function showChangelog(mode: ChangelogMode) {
	const from =
		mode === "unread"
			? (await browser.storage.local.get(READ_CHANGELOG_VERSION_STORAGE_KEY).catch(() => null))?.[READ_CHANGELOG_VERSION_STORAGE_KEY]
			: "";
	noticePending = mode === "unread";
	changelogFromVersion.value = typeof from === "string" ? from : "";
	changelogMode.value =
		mode === "unread" && (!changelogFromVersion.value || compareVersions(APP_INFO.version, changelogFromVersion.value) <= 0)
			? "manual"
			: mode;
	changelogModalVisible.value = true;
	void loadModalChangelog();
}
watch([changelogModalVisible, modalLoading], ([open, pending]) => {
	if (changelogMode.value === "pending") return;
	if (open) {
		if (pending || modalError.value || !changelogReleases.value.length) return;
		if (!changelogReleases.value.some((release) => compareVersions(release.version, APP_INFO.version) === 0)) {
			changelogMode.value = "manual";
		}
	} else if (!noticePending) return;
	// Closing the automatic notice also dismisses it while the request is pending.
	noticePending = false;
	if (!demo) markChangelogVersionRead().catch((error) => console.warn("Failed to dismiss the changelog notice:", error));
});
void loadSummaryChangelog();
if (params.get("changelog") === "1") {
	params.delete("changelog");
	history.replaceState(null, "", location.pathname + "?" + params);
	showChangelog("unread");
}
</script>
<style scoped lang="scss">
#general-about {
	--side-padding: clamp(14px, 4vw, 48px);
	display: grid;
	grid-template-columns: 40% minmax(0, 1fr);
	height: calc(var(--settings-height) - 44px);
	margin-top: 44px;
	overflow: auto;
	background:
		radial-gradient(ellipse at 10% 0%, #ffeaf2, transparent 61%), radial-gradient(ellipse at 78% 32%, #eee8ff, transparent 72%), #faf9fd;
	.load-error {
		color: var(--settings-warning);
		button {
			color: var(--settings-accent-ink);
			font-weight: 600;
		}
	}
	svg {
		width: 18px;
		height: 18px;
		stroke: currentColor;
		fill: none;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
		flex: none;
	}
	a {
		color: var(--settings-accent-ink);
		text-decoration: none;
		&:hover {
			text-decoration: underline;
		}
	}
	button {
		font: inherit;
		cursor: pointer;
		border: 0;
		background: transparent;
		color: inherit;
	}
	.identity {
		position: sticky;
		top: 0;
		align-self: start;
		height: calc(var(--settings-height) - 44px);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding: 28px 16px 20px;
		padding-inline-start: calc(16px + var(--side-padding));
		.art {
			width: 174px;
			aspect-ratio: 1;
			margin: auto 0 0;
			display: grid;
			place-items: center;
			background: radial-gradient(
				circle,
				#ffffffa3 0 48%,
				transparent 49% 59%,
				#ffffffc9 59.5% 60%,
				transparent 60.5% 69%,
				#ffffffa1 69.5% 70%,
				transparent 70.5%
			);
			img {
				width: 92px;
				filter: drop-shadow(0 9px 10px #dd2a6130);
			}
		}
		h1 {
			font-size: 25px;
			letter-spacing: -0.8px;
			margin: 10px 0 8px;
			color: var(--settings-text);
		}
		.version {
			display: flex;
			align-items: center;
			gap: 8px;
			font-weight: 600;
			i {
				height: 3px;
				width: 3px;
				background: var(--settings-disabled);
				border-radius: 50%;
			}
			a {
				font:
					13px Consolas,
					monospace;
			}
		}
		time,
		footer {
			font-size: 12px;
			color: var(--settings-muted);
			margin-top: 8px;
		}
		.check {
			display: flex;
			align-items: center;
			gap: 7px;
			margin: 24px 0;
			padding: 10px 20px;
			background: var(--settings-accent);
			color: var(--settings-surface);
			border-radius: 11px;
			font-weight: 600;
			&[aria-busy="true"] {
				cursor: progress;
				svg {
					animation: check-spin 1s linear infinite;
				}
				@keyframes check-spin {
					to {
						transform: rotate(1turn);
					}
				}
			}
			&:hover:not(:disabled) {
				filter: brightness(1.1);
			}
			&:disabled:not([aria-busy="true"]) {
				cursor: default;
				opacity: 0.55;
			}
		}
		.update {
			margin: 12px 0;
			padding: 10px;
			background: var(--settings-success-soft);
			color: var(--settings-success);
			border-radius: 10px;
			font-size: 12px;
			button {
				background: var(--settings-surface);
				border-radius: 6px;
				padding: 6px;
				margin: 6px 3px 0;
			}
		}
		footer {
			margin-top: auto;
			a {
				color: inherit;
			}
		}
	}
	.side {
		display: grid;
		align-items: center;
		padding: 24px var(--side-padding);
		min-width: 0;
		> div {
			width: 100%;
			max-width: 620px;
			margin: auto;
			display: flex;
			flex-direction: column;
			gap: 20px;
			padding: 0;
		}
		h2 {
			font-size: 17px;
			font-weight: 650;
			margin: 0;
		}
		.heading,
		.back {
			display: flex;
			align-items: center;
			gap: 12px;
			button {
				color: var(--settings-accent-ink);
				font-weight: 600;
				padding: 6px 0;
				&:hover {
					text-decoration: underline;
				}
			}
		}
		.back button {
			display: grid;
			place-items: center;
			border-radius: 50%;
			background: var(--settings-surface);
			width: 32px;
			height: 32px;
			&:dir(rtl) svg {
				transform: scaleX(-1);
			}
		}
		.heading {
			justify-content: space-between;
			margin: 0 4px 12px;
		}
		.highlights,
		.menu {
			background: var(--settings-surface);
			border-radius: 15px;
			overflow: hidden;
		}
		.entry {
			display: flex;
			align-items: flex-start;
			gap: 12px;
			width: 100%;
			padding: 15px 17px;
			text-align: start;
			&:hover {
				background: rgba(#000, 0.05);
			}
			.more-count {
				display: block;
				width: fit-content;
				margin-top: 4px;
				font-size: 12px;
				font-weight: 600;
				color: var(--settings-accent-ink);
			}
			& + .entry {
				border-top: 1px solid var(--settings-divider);
			}
			b {
				font-size: 14px;
			}
			.description {
				color: var(--settings-muted);
				line-height: 1.6;
				font-size: 12px;
				margin: 4px 0 0;
				display: -webkit-box;
				-webkit-line-clamp: 2;
				-webkit-box-orient: vertical;
				overflow: hidden;
				overflow-wrap: anywhere;
			}
		}
		.menu button {
			display: flex;
			align-items: center;
			gap: 12px;
			padding: 13px 17px;
			width: 100%;
			font-size: 14px;
			font-weight: 500;
			text-align: start;
			& + button {
				border-top: 1px solid var(--settings-divider);
			}
			svg {
				color: var(--settings-highlight);
				width: 20px;
			}
			i {
				width: 6px;
				height: 6px;
				background: var(--settings-warning);
				border-radius: 50%;

				&.telemetry-dot {
					width: 8px;
					height: 8px;
					background: #f59e0b;
					box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.22);
				}
			}
			&:after {
				content: "";
				width: 7px;
				height: 7px;
				border-top: 1.7px solid var(--settings-disabled);
				border-right: 1.7px solid var(--settings-disabled);
				transform: rotate(45deg);
				margin-inline-start: auto;
			}
			&:dir(rtl):after {
				transform: rotate(-135deg);
			}
			&:hover {
				background: var(--settings-accent-soft);
			}
		}
		.links {
			display: flex;
			justify-content: space-between;
			gap: 4px;
			flex-wrap: wrap;
			> * {
				display: flex;
				align-items: center;
				gap: 6px;
				font-size: 12px;
				color: var(--settings-text);
				padding: 8px;
				border-radius: 9px;
				&:hover {
					background: var(--settings-control);
					text-decoration: none;
				}
			}
		}
		#general-language {
			flex-wrap: wrap;
			cursor: default;
			a {
				font-size: 12px;
			}
			select {
				width: 100%;
			}
		}
		.notice {
			font-size: 12px;
			line-height: 1.65;
			color: var(--settings-warning);
			background: var(--settings-warning-soft);
			padding: 14px 16px;
			border-radius: 12px;
		}
	}
	@media (max-width: 580px) {
		grid-template-columns: 1fr;
		.identity {
			position: static;
			align-self: stretch;
			height: auto;
			padding: 14px;
			.art {
				width: 92px;
				img {
					width: 50px;
				}
			}
			.check {
				margin: 10px 0;
			}
		}
	}
	small,
	.entry strong,
	.change strong {
		display: inline-block;
		flex: none;
		padding: 2px 7px;
		border-radius: 6px;
		background: var(--settings-badge-bg);
		color: var(--settings-badge);
		font: 600 12px/1.4 system-ui;
		&.added {
			background: var(--settings-success-soft);
			color: var(--settings-success);
		}
		&.fixed {
			background: var(--settings-warning-soft);
			color: var(--settings-warning);
		}
	}
	.subtitle {
		font-size: 12px;
		color: var(--settings-muted);
	}
	.release {
		background: var(--settings-subtle);
		border-radius: 10px;
		summary {
			padding: 12px 14px;
			cursor: pointer;
			font-weight: 650;
			font-size: 14px;
			time {
				float: inline-end;
				font-weight: 400;
				font-size: 12px;
				color: var(--settings-muted);
			}
			small {
				margin-inline-start: 6px;
			}
		}
		.change {
			display: flex;
			gap: 12px;
			align-items: flex-start;
			padding: 0 14px 12px;
			ul {
				flex: 1;
				min-width: 0;
				margin: 0;
				padding: 0;
				list-style: none;
				line-height: 1.65;
				overflow-wrap: anywhere;
				li {
					user-select: text;
					& + li {
						margin-top: 5px;
					}
				}
			}
		}
	}
	.load-more {
		display: flex;
		justify-content: center;
		margin-top: 8px;
		button {
			padding: 8px 18px;
			border-radius: 9px;
			background: var(--settings-subtle);
			color: var(--settings-accent-ink);
			font-weight: 600;
			&:hover:not(:disabled) {
				background: var(--settings-accent-soft);
			}
			&:disabled {
				opacity: 0.6;
				cursor: progress;
			}
		}
	}
}
</style>
