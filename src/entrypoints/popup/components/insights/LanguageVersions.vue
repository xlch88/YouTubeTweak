<template>
	<div class="language-versions">
		<div class="tools">
			<LanguagePicker
				:key="videoId"
				v-model:checked="selectedLanguages"
				:label="$t('insights.label.languageVersions.selectLanguages')"
				:items="languageOptions"
				:disabled="busy || complete"
			>
				<span>{{ $t("insights.label.languageVersions.selectLanguages") }}</span>
				<strong>{{ pendingLanguages.length }}</strong>
				<template #footer>
					<p class="language-hint">{{ $t("insights.label.languageVersions.selectionHint") }}</p>
				</template>
				<template #actions>
					<button type="button" class="action" :disabled="!selectedLanguages.length" @click="selectedLanguages = []">
						{{ $t("insights.label.languageVersions.clearSelection") }}
					</button>
					<button
						type="button"
						class="action primary"
						:disabled="selectedLanguages.length === remainingLanguages.length"
						@click="selectedLanguages = [...remainingLanguages]"
					>
						{{ $t("insights.label.languageVersions.selectAll") }}
					</button>
				</template>
			</LanguagePicker>
			<div class="language-controls">
				<button
					class="btn"
					:title="$t('insights.label.languageVersions.warning')"
					:disabled="busy || cooldownSeconds > 0 || videoChanged || !videoId || !tabId || !pendingLanguages.length"
					@click="loadBatch"
				>
					{{
						$t(started ? "insights.label.languageVersions.next" : "insights.label.languageVersions.start", {
							count: Math.min(started ? batchSize : 10, pendingLanguages.length),
						})
					}}
				</button>
				<label>
					<span>{{ $t("insights.label.languageVersions.batchSize") }}</span>
					<select
						v-model.number="batchSize"
						:disabled="busy"
						@change="selectedLanguages = remainingLanguages.slice(0, batchSize)"
					>
						<option v-for="size in [5, 10, 20, 50]" :key="size" :value="size">{{ size }}</option>
					</select>
				</label>
				<button v-if="busy" class="btn stop-button" :disabled="stopRequested" @click="stopRequested = true">
					{{ $t(stopRequested ? "insights.label.languageVersions.stopping" : "insights.label.languageVersions.stop") }}
				</button>
			</div>
		</div>
		<div v-if="started" class="language-status" role="status" aria-live="polite">
			<span>{{
				$t("insights.label.languageVersions.progress", {
					loaded: results.length,
					total: INSIGHTS_LANGUAGES.length,
					versions: versions.length,
				})
			}}</span>
			<span v-if="busy && currentLanguage && !stopRequested">{{
				$t("insights.label.languageVersions.loading", { language: languageNames.get(currentLanguage) || currentLanguage })
			}}</span>
			<span v-else-if="complete">{{ $t("insights.label.languageVersions.complete") }}</span>
			<span v-if="cooldownSeconds > 0">{{ $t("insights.label.languageVersions.cooldown", { seconds: cooldownSeconds }) }}</span>
		</div>
		<p v-if="errorKey" class="language-error" role="alert">
			{{ $t(`insights.label.languageVersions.${errorKey}`, { language: languageNames.get(currentLanguage) || currentLanguage }) }}
		</p>

		<div v-if="versions.length" class="results">
			<template v-for="(version, index) in versions" :key="version.key">
				<button
					type="button"
					class="version-card"
					:aria-expanded="current === version"
					:aria-controls="current === version ? descriptionId : undefined"
					@click="toggleVersion(version.language, $event)"
				>
					<span class="summary">
						<img v-if="version.thumbnail" :src="version.thumbnail" alt="" loading="lazy" />
						<span
							class="language"
							:title="
								version.languages.length === 1
									? languageNames.get(version.language) || version.language
									: $t('insights.label.languageVersions.detection') +
										'\n' +
										version.languages.map((code) => languageNames.get(code) || code).join(' · ')
							"
						>
							<template v-if="version.languages.length === 1">
								<span>{{ languageNames.get(version.language) || version.language }}</span>
								<small dir="ltr">{{ version.language }}</small>
							</template>
							<template v-else>
								<span>{{ detected.get(version.key) ? names.of(detected.get(version.key)!) : "#" + (index + 1) }}</span>
								<small>×{{ version.languages.length }}</small>
							</template>
						</span>
						<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" /></svg>
					</span>
					<span class="version-title" dir="auto">{{ version.title }}</span>
				</button>
				<article v-if="current === version" :id="descriptionId">
					<div class="heading">
						<h3 dir="auto">{{ current.title }}</h3>
						<a v-if="current.thumbnail" :href="current.thumbnail" target="_blank" rel="noopener noreferrer">
							{{ $t("insights.label.languageVersions.thumbnails") }}
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H4v12h12v-4M10 10l7-7m-6 0h6v6" /></svg>
						</a>
						<button
							type="button"
							:aria-expanded="showLanguages"
							:aria-controls="descriptionId + '-matches'"
							@click="showLanguages = !showLanguages"
						>
							<svg viewBox="0 0 20 20" aria-hidden="true">
								<circle cx="10" cy="10" r="8" />
								<ellipse cx="10" cy="10" rx="3.5" ry="8" />
								<path d="M2 10h16" />
							</svg>
							{{ $t("insights.label.languageVersions.languages") }}
							<strong>{{ current.languages.length }}</strong>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" /></svg>
						</button>
					</div>
					<Transition name="disclosure"
						><div class="matches" v-show="showLanguages" :id="descriptionId + '-matches'">
							<div>
								<span v-for="code in current.languages" :key="code" :title="code">{{
									languageNames.get(code) || code
								}}</span>
							</div>
							<div v-for="group in related" :key="group.label">
								<b>{{ $t("insights.label.languageVersions." + group.label) }}</b>
								<span v-for="code in group.languages" :key="code" :title="code">{{ languageNames.get(code) || code }}</span>
							</div>
						</div></Transition
					>
					<p dir="auto">{{ current.description || $t("insights.label.languageVersions.noDescription") }}</p>
				</article>
			</template>
		</div>
		<div v-else class="introduction">
			<svg viewBox="0 0 48 48" aria-hidden="true">
				<circle cx="24" cy="24" r="20" />
				<ellipse cx="24" cy="24" rx="9" ry="20" />
				<path d="M4 24h40M8 12q16 7 32 0M8 36q16-7 32 0" />
			</svg>
			<p>{{ $t("insights.label.languageVersions.orderHint") }}</p>
		</div>
	</div>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import LanguagePicker from "../LanguagePicker.vue";
import { languages } from "../../util/languages";
import { INSIGHTS_LANGUAGES } from "../../util/insightsLanguages";
import { cacheLanguageVersion, readLanguageVersionsCache, type LanguageVersion } from "../../util/insightsLanguageCache";

const props = defineProps<{ videoId: string; tabId: number | null }>();
const emit = defineEmits<{ "update:count": [count: number] }>();
const { locale } = useI18n();
const descriptionId = useId();
const selected = ref("");
const showLanguages = ref(false);
const batchSize = ref(10);
const selectedLanguages = ref<string[]>([]);
const results = ref<LanguageVersion[]>([]);
const started = ref(false);
const busy = ref(false);
const stopRequested = ref(false);
const currentLanguage = ref("");
const errorKey = ref<"failed" | "blocked" | "videoChanged" | "">("");
const videoChanged = ref(false);
const cooldownSeconds = ref(0);
const complete = computed(() => results.value.length === INSIGHTS_LANGUAGES.length);
const loadedLanguages = computed(() => new Set(results.value.map((result) => result.language)));
const remainingLanguages = computed(() => INSIGHTS_LANGUAGES.filter((language) => !loadedLanguages.value.has(language)));
const pendingLanguages = computed(() => remainingLanguages.value.filter((language) => selectedLanguages.value.includes(language)));
const names = computed(() => new Intl.DisplayNames([locale.value, "en"], { type: "language" }));
const languageNames = computed(() => new Map<string, string>(INSIGHTS_LANGUAGES.map((code) => [code, names.value.of(code) || code])));
const languageOptions = computed(() =>
	remainingLanguages.value.map((code) => ({ code, name: languageNames.value.get(code) || code, native: languages[code] })),
);
const versions = computed(() => {
	const thumbnailHashes = new Map(
		results.value.filter((result) => result.thumbnailHash).map((result) => [result.thumbnail, result.thumbnailHash]),
	);
	const grouped = new Map<string, LanguageVersion & { key: string; thumbnailKey: string; languages: string[] }>();
	for (const result of results.value) {
		const thumbnailHash = result.thumbnailHash || thumbnailHashes.get(result.thumbnail);
		const thumbnailKey = thumbnailHash ? `sha256:${thumbnailHash}` : result.thumbnail;
		const key = JSON.stringify([result.title, result.description, thumbnailKey]);
		const group = grouped.get(key) || { ...result, key, thumbnailKey, languages: [] };
		group.languages.push(result.language);
		grouped.set(key, group);
	}
	return [...grouped.values()];
});
// YouTube may return the same untranslated text for many requested interface languages.
const detected = ref(new Map<string, string>());
watch(
	versions,
	(groups) => {
		if (!browser.i18n.detectLanguage) return;
		for (const group of groups) {
			if (group.languages.length === 1 || detected.value.has(group.key)) continue;
			detected.value.set(group.key, "");
			const text = group.title + "\n" + group.description.slice(0, 1000);
			browser.i18n
				.detectLanguage(text)
				.then(({ isReliable, languages }) => {
					const top = languages[0];
					if (isReliable && top && top.language !== "und" && top.percentage >= 60) detected.value.set(group.key, top.language);
				})
				.catch(() => {});
		}
	},
	{ immediate: true },
);
const current = computed(() => versions.value.find((v) => v.languages.includes(selected.value)));
async function toggleVersion(language: string, event: MouseEvent) {
	const card = event.currentTarget as HTMLButtonElement;
	selected.value = selected.value === language ? "" : language;
	showLanguages.value = false;
	await nextTick();
	card.scrollIntoView({ block: selected.value ? "start" : "nearest" });
}

const related = computed(() => {
	const active = current.value;
	if (!active) return [];
	const others = versions.value.filter((v) => v.key !== active.key);
	return [
		{
			label: "sameThumbnail",
			languages: others.filter((v) => active.thumbnail && v.thumbnailKey === active.thumbnailKey).flatMap((v) => v.languages),
		},
		{
			label: "sameText",
			languages: others.filter((v) => v.title === active.title && v.description === active.description).flatMap((v) => v.languages),
		},
	].filter((group) => group.languages.length);
});
let disposed = false;
let cooldownUntil = 0;
let cooldownTimer: ReturnType<typeof setTimeout> | undefined;

function updateCooldown() {
	cooldownSeconds.value = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
	cooldownTimer = cooldownSeconds.value ? setTimeout(updateCooldown, 500) : undefined;
}

async function loadBatch() {
	if (busy.value || cooldownSeconds.value || videoChanged.value || !props.tabId || !props.videoId || !pendingLanguages.value.length)
		return;
	const tabId = props.tabId;
	const videoId = props.videoId;
	const batch = pendingLanguages.value.slice(0, started.value ? batchSize.value : 10);
	started.value = true;
	busy.value = true;
	stopRequested.value = false;
	errorKey.value = "";
	try {
		for (const language of batch) {
			if (stopRequested.value || disposed) break;
			currentLanguage.value = language;
			const response = await browser.tabs.sendMessage(tabId, {
				action: "getInsightsLanguageVersion",
				payload: { videoId, language: currentLanguage.value },
			});
			if (disposed || props.videoId !== videoId || props.tabId !== tabId) return;
			if (response?.error) {
				videoChanged.value = response.error === "video-changed" || response.error === "not-watch-page";
				errorKey.value = videoChanged.value
					? "videoChanged"
					: ["youtube-blocked", "rate-limited"].includes(response.error)
						? "blocked"
						: "failed";
				if (Number.isFinite(response.retryAfterMs) && response.retryAfterMs > 0) {
					cooldownUntil = Date.now() + response.retryAfterMs;
					clearTimeout(cooldownTimer);
					updateCooldown();
				}
				break;
			}
			if (
				response?.videoId !== videoId ||
				response?.language !== currentLanguage.value ||
				typeof response?.title !== "string" ||
				typeof response?.description !== "string" ||
				typeof response?.thumbnail !== "string"
			)
				throw new Error("invalid-language-version");
			const version: LanguageVersion = {
				videoId,
				language: response.language,
				title: response.title.replace(/\r\n?/g, "\n").trim(),
				description: response.description.replace(/\r\n?/g, "\n").trim(),
				thumbnail: response.thumbnail,
				thumbnailHash: response.thumbnailHash,
			};
			results.value.push(version);
			selectedLanguages.value = selectedLanguages.value.filter((language) => language !== version.language);
			cacheLanguageVersion(version);
			emit("update:count", versions.value.length);
		}
		if (!stopRequested.value && !errorKey.value && !pendingLanguages.value.length) {
			selectedLanguages.value = remainingLanguages.value.slice(0, batchSize.value);
		}
	} catch (error) {
		if (!disposed && props.videoId === videoId && props.tabId === tabId) {
			errorKey.value = "failed";
			console.warn("Unable to load a language version:", error);
		}
	} finally {
		if (!disposed) busy.value = false;
	}
}

watch(
	() => [props.videoId, props.tabId],
	() => {
		stopRequested.value = true;
		results.value = readLanguageVersionsCache(props.videoId);
		selected.value = "";
		selectedLanguages.value = remainingLanguages.value.slice(0, 10);
		started.value = results.value.length > 0;
		errorKey.value = "";
		videoChanged.value = false;
		currentLanguage.value = "";
		emit("update:count", versions.value.length);
	},
	{ immediate: true },
);

onBeforeUnmount(() => {
	disposed = true;
	stopRequested.value = true;
	clearTimeout(cooldownTimer);
});
</script>

<style lang="scss" scoped>
.language-versions {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 340px;
	color: var(--settings-text);
	font-size: 12px;
	.tools,
	.language-controls,
	.language-controls label,
	.language-status {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.tools {
		padding: 10px 14px;
		border-bottom: 1px solid var(--settings-divider);
		justify-content: space-between;
	}
	.btn,
	.tools > :deep(.language-picker) {
		padding: 6px 10px;
		min-height: 30px;
		border: none;
		font: inherit;
		border-radius: 7px;
		cursor: pointer;
		background: var(--settings-language-button-bg);
		color: var(--settings-language-button);
		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
		&:hover:not(:disabled) {
			filter: brightness(0.96);
		}
	}
	.language-controls {
		.stop-button {
			background: var(--settings-danger-soft);
			color: var(--settings-danger);
		}
		select {
			width: 64px;
			min-height: 30px;
			font: inherit;
		}
	}
	.language-hint {
		margin: 0;
		line-height: 1.5;
		color: var(--settings-muted);
		font-size: 12px;
	}
	.language-error,
	.language-status {
		padding: 7px 16px;
		margin: 0;
		color: var(--settings-muted);
		line-height: 1.5;
		background: var(--settings-subtle);
	}
	.language-error {
		color: var(--settings-danger);
		background: var(--settings-danger-soft);
	}
	.introduction {
		flex: 1;
		display: grid;
		place-content: center;
		justify-items: center;
		text-align: center;
		padding: 12px;
		color: var(--settings-muted);
		line-height: 1.6;
		svg {
			width: 42px;
			stroke: var(--settings-accent);
			stroke-width: 2;
			fill: none;
		}
		p {
			max-width: 390px;
		}
	}
	.results {
		flex: 1;
		min-height: 0;
		overflow: auto;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 224px), 1fr));
		// Fill the remaining cells above the full-width description with the next cards.
		grid-auto-flow: row dense;
		align-content: start;
		gap: 10px;
		padding: 12px 14px;
		scroll-padding-block: 12px;
		background: var(--settings-bg);
		overflow-wrap: anywhere;
		svg {
			width: 16px;
			height: 16px;
			flex: none;
			stroke: currentColor;
			stroke-width: 1.7;
			fill: none;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		.version-card {
			display: flex;
			flex-direction: column;
			gap: 9px;
			min-width: 0;
			padding: 11px;
			text-align: start;
			background: var(--settings-surface);
			color: inherit;
			font: inherit;
			border: 1px solid var(--settings-divider);
			border-radius: 12px;
			cursor: pointer;
			box-shadow: 0 2px 5px var(--settings-shadow-soft);
			.summary {
				display: flex;
				width: 100%;
				align-items: center;
				gap: 10px;
				img {
					width: 80px;
					aspect-ratio: 16/9;
					object-fit: cover;
					border-radius: 6px;
				}
				.language {
					flex: 1;
					display: grid;
					gap: 3px;
					font-size: 14px;
					font-weight: 600;
					small {
						justify-self: start;
						font-size: 11px;
						font-weight: 500;
						color: var(--settings-muted);
					}
				}
				svg {
					color: var(--settings-muted);
				}
			}
			.version-title {
				line-height: 1.5;
				display: -webkit-box;
				-webkit-box-orient: vertical;
				-webkit-line-clamp: 2;
				overflow: hidden;
			}
			&:hover,
			&:focus-visible {
				border-color: var(--settings-accent);
			}
			&[aria-expanded="true"] {
				border-color: var(--settings-accent);
				background: var(--settings-accent-soft);
				.summary svg {
					color: var(--settings-accent-ink);
					transform: rotate(180deg);
				}
			}
		}
		article {
			grid-column: 1 / -1;
			min-width: 0;
			padding: 14px 16px;
			background: var(--settings-surface);
			border-radius: 12px;
			.heading {
				display: flex;
				align-items: center;
				flex-wrap: wrap;
				gap: 8px;
				h3 {
					flex: 1 1 200px;
					margin: 0;
					font-size: 14px;
					line-height: 1.45;
					user-select: text;
				}
				a,
				button {
					display: inline-flex;
					align-items: center;
					gap: 5px;
					padding: 6px 8px;
					border: 0;
					border-radius: 7px;
					color: var(--settings-badge);
					background: var(--settings-badge-bg);
					font: inherit;
					cursor: pointer;
					text-decoration: none;
					&:hover {
						background: var(--settings-accent-hover);
					}
					&[aria-expanded="true"] svg:last-child {
						transform: rotate(180deg);
					}
				}
			}
			.matches {
				margin-top: 12px;
				font-size: 11px;
				> div {
					display: flex;
					align-items: center;
					flex-wrap: wrap;
					gap: 5px;
					& + div {
						margin-top: 7px;
					}
				}
				span {
					background: var(--settings-bg);
					color: var(--settings-text);
					border-radius: 5px;
					padding: 3px 7px;
					user-select: text;
				}
				b {
					color: var(--settings-muted);
					font-weight: 500;
					margin-inline-end: 3px;
				}
			}
			p {
				margin: 12px 0 0;
				padding-top: 12px;
				border-top: 1px solid var(--settings-divider);
				white-space: pre-wrap;
				line-height: 1.65;
				user-select: text;
			}
		}
	}
}
</style>
