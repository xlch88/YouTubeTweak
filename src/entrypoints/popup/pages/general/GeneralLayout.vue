<template>
	<div id="general-about" ref="container">
		<div class="identity">
			<div class="art"><img :src="branding.logo" alt="" /></div>
			<h1>{{ branding.displayName }}</h1>
			<div class="version" dir="ltr">
				v{{ APP_INFO.version }} <i />
				<a :href="APP_INFO.commit.url" target="_blank" rel="noopener noreferrer">{{ APP_INFO.commit.id }} ↗</a>
			</div>
			<time dir="ltr">{{ APP_INFO.build }}</time>
			<button
				v-if="!waitUpdate"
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
				<button @click="showChangelog('manual')">{{ $t("general.update.buttons.log") }}</button>
				<button @click="updateNow">{{ $t("general.update.buttons.update") }}</button>
			</div>
			<footer>
				© {{ new Date().getFullYear() }} <a href="https://dark495.me/" target="_blank" rel="noopener noreferrer">Dark495</a>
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
						<div v-if="loading" role="status">{{ $t("general.changelog.loading") }}</div>
						<div v-else-if="loadError" class="load-error" role="alert">
							{{ $t(loadError) }}
							<button @click="loadChangelog">{{ $t("other.experiments.retry") }}</button>
						</div>
						<div class="highlights" v-else-if="recent">
							<div class="entry" v-for="group in recent.groups.slice(0, 3)" :key="group.type">
								<strong :class="group.type">{{ $t("general.changelog.groups." + group.type) }}</strong>
								<div>
									<b v-if="group.items[0].scope">{{ group.items[0].scope }}</b>
									<p :title="group.items[0].text">{{ group.items[0].text }}</p>
								</div>
							</div>
						</div>
						<button v-else class="history" @click="showChangelog('manual')">{{ $t("general.changelog.buttons.view") }}</button>
					</div>
					<div class="menu">
						<button @click="page = 'preferences'">
							<svg viewBox="0 0 24 24">
								<path
									d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z"
								/></svg
							>{{ $t("general.preferences") }}<i v-if="warningFetchHooker" :title="$t('general.warning.tips.title')" />
						</button>
						<button v-if="!demo" @click="page = 'manage'">
							<svg viewBox="0 0 24 24"><path d="M3 5h7l2 3h9v12H3zM3 10h18" /></svg>{{ $t("general.manage") }}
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
					</div>
				</div>
				<div v-else class="grouped-settings">
					<div class="back">
						<button @click="page = ''" :aria-label="$t('tabs.general.title')">
							<svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
						</button>
						<h2>{{ $t("general." + page) }}</h2>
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
						<div class="notice" v-if="warningFetchHooker">
							<b>{{ $t("general.warning.tips.title") }}</b><br />{{ $t("general.warning.tips.fetchHooker") }}
						</div>
					</template>
					<ConfigCard v-else-if="!demo" />
				</div>
			</Transition>
		</div>
		<Modal :open="changelogModalVisible" :title="changelogModalTitle" @close="changelogModalVisible = false">
			<template #heading
				><span class="subtitle">{{ changelogModalSubtitle }}</span
				><a :href="changelogGithubUrl" target="_blank" rel="noopener noreferrer">CHANGELOG.md ↗</a></template
			>
			<div v-if="loading" role="status">{{ $t("general.changelog.loading") }}</div>
			<div v-else-if="loadError" class="load-error" role="alert">
				{{ $t(loadError) }}
				<button @click="loadChangelog">{{ $t("other.experiments.retry") }}</button>
			</div>
			<template v-else-if="changelogReleases.length">
				<details
					class="release"
					v-for="(release, i) in changelogReleases"
					:key="release.version"
					:open="!i || changelogMode === 'unread' || release === recent"
				>
					<summary>
						v{{ release.version }} <small v-if="release === recent">{{ $t("general.current") }}</small><time>{{
							release.date
						}}</time>
					</summary>
					<div class="change" v-for="group in release.groups" :key="group.type">
						<strong :class="group.type">{{ $t("general.changelog.groups." + group.type) }}</strong>
						<ul>
							<li v-for="(item, index) in group.items" :key="index">
								<b v-if="item.scope">{{ item.scope }} · </b>{{ item.text }}
							</li>
						</ul>
					</div>
				</details>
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
import { inject, computed, defineAsyncComponent, shallowRef, watch } from "vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import { locales, setLocale } from "../../util/i18n";
import { useI18n } from "vue-i18n";
import { branding, params } from "../../util/popup";
import { usePanel, useScrollPosition } from "../../util/navigation";
import Modal from "../../components/Modal.vue";

import { CHANGELOG_URL, READ_CHANGELOG_VERSION_STORAGE_KEY, compareVersions, markChangelogVersionRead } from "@/util/versionNotice";
import useConfigStore from "../../util/config";
const demo = import.meta.env.MODE === "demo";
const ConfigCard = demo ? null : defineAsyncComponent(() => import("./ConfigCard.vue"));
const page = usePanel("general", demo ? (["", "preferences"] as const) : (["", "preferences", "manage"] as const));
const container = ref<HTMLElement>();
const restoreScroll = useScrollPosition(container, () => "general." + page.value);
const config = useConfigStore();
const { t, locale } = useI18n();

const APP_INFO = window.__APP_INFO__;

const warningFetchHooker = computed(() => config["translate.enable.timedtext"] || config["other.premiumLogo.enable"]);

const toast = inject(toastKey)!;

browser.storage.local.get("waitUpdate").then((data) => {
	if (data.waitUpdate) {
		waitUpdate.value = data.waitUpdate as string;
	}
});
async function requestUpdateCheck() {
	if (waitUpdate.value || checking.value || cooldownMessage.value) {
		return;
	}

	checking.value = true;
	try {
		const animation = new Promise<void>((resolve) => window.setTimeout(resolve, 1050));
		if (demo) return await animation;
		const [check] = await Promise.allSettled([
			Promise.resolve().then(() => browser.runtime.requestUpdateCheck()),
			animation,
		]);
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

type ChangelogItem = {
	scope?: string;
	text: string;
};
type ChangelogGroupType = "added" | "updated" | "fixed";
type ChangelogRelease = {
	version: string;
	date?: string;
	changes: Record<string, Partial<Record<ChangelogGroupType, ChangelogItem[]>>>;
};
type ChangelogMode = "unread" | "manual";

const changelogGroupTypes: ChangelogGroupType[] = ["added", "updated", "fixed"];
const changelogModalVisible = ref(false);
const changelogMode = ref<ChangelogMode>("manual");
const changelogFromVersion = ref("");

const changelogModalTitle = computed(() => {
	return changelogMode.value === "unread" ? t("general.changelog.title") : t("general.changelog.manualTitle");
});
const changelogModalSubtitle = computed(() => {
	if (changelogMode.value === "unread" && changelogFromVersion.value) {
		return t("general.changelog.subtitle", { from: changelogFromVersion.value, to: APP_INFO.version });
	}
	return t("general.changelog.currentSubtitle", { version: APP_INFO.version });
});
const changelogGithubUrl = computed(() => {
	if (locale.value.startsWith("zh")) return "https://github.com/xlch88/YouTubeTweak/blob/main/docs/zh-cn/CHANGELOG.md";
	if (locale.value.startsWith("ja")) return "https://github.com/xlch88/YouTubeTweak/blob/main/docs/ja/CHANGELOG.md";
	return "https://github.com/xlch88/YouTubeTweak/blob/main/CHANGELOG.md";
});

function getReleaseChanges(release: ChangelogRelease): Partial<Record<ChangelogGroupType, ChangelogItem[]>> {
	return (
		release.changes[locale.value] ||
		release.changes[locale.value.split("-")[0]] ||
		release.changes.en ||
		Object.values(release.changes)[0] ||
		{}
	);
}

const remoteReleases = shallowRef<ChangelogRelease[]>([]);
const loading = ref(false);
const loadError = ref("");
async function loadChangelog() {
	if (loading.value) return;
	loading.value = true;
	loadError.value = "";
	try {
		const response = await fetch(CHANGELOG_URL, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout?.(15_000) });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const { releases } = await response.json();
		if (
			!Array.isArray(releases) ||
			!releases.length ||
			!releases.every((release: ChangelogRelease) => typeof release?.version === "string" && release.changes)
		)
			throw new Error("Invalid changelog");
		remoteReleases.value = releases;
	} catch {
		loadError.value = "general.changelog.error";
	} finally {
		loading.value = false;
	}
}
const releases = computed(() => {
	return remoteReleases.value
		.filter((release) => compareVersions(release.version, APP_INFO.version) <= 0)
		.sort((left, right) => compareVersions(right.version, left.version))
		.map((release) => {
			const changes = getReleaseChanges(release);
			return {
				version: release.version,
				date: release.date,
				groups: changelogGroupTypes
					.map((type) => ({
						type,
						items: changes[type] || [],
					}))
					.filter((group) => group.items.length > 0),
			};
		})
		.filter((release) => release.groups.length > 0);
});
const recent = computed(() => releases.value.find((release) => compareVersions(release.version, APP_INFO.version) === 0));
const changelogReleases = computed(() =>
	recent.value && changelogFromVersion.value
		? releases.value.filter((release) => compareVersions(release.version, changelogFromVersion.value) > 0)
		: releases.value,
);
let noticePending = false;
async function showChangelog(mode: ChangelogMode) {
	const from =
		mode === "unread"
			? (await browser.storage.local.get(READ_CHANGELOG_VERSION_STORAGE_KEY).catch(() => null))?.[READ_CHANGELOG_VERSION_STORAGE_KEY]
			: "";
	noticePending = mode === "unread";
	changelogFromVersion.value = typeof from === "string" ? from : "";
	changelogMode.value = changelogFromVersion.value ? mode : "manual";
	changelogModalVisible.value = true;
}
watch([changelogModalVisible, loading], ([open, pending]) => {
	if (open) {
		if (pending || loadError.value || !releases.value.length) return;
		if (!recent.value) changelogMode.value = "manual";
	} else if (!noticePending) return;
	// Closing the automatic notice also dismisses it while the request is pending.
	noticePending = false;
	if (!demo) markChangelogVersionRead().catch((error) => console.warn("Failed to dismiss the changelog notice:", error));
});
void loadChangelog();
if (params.get("changelog") === "1") {
	params.delete("changelog");
	history.replaceState(null, "", location.pathname + "?" + params);
	showChangelog("unread");
}
</script>
<style scoped lang="scss">
#general-about {
	display: grid;
	grid-template-columns: 40% minmax(0, 1fr);
	height: calc(100vh - 44px);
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
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding: 28px 16px 20px;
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
		padding: 24px clamp(14px, 4vw, 48px);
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
			padding: 15px 0;
			margin: 0 17px;
			& + .entry {
				border-top: 1px solid var(--settings-divider);
			}
			b {
				font-size: 14px;
			}
			p {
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
}
</style>
