<template>
	<div class="raw-panel">
		<div class="toolbar">
			<SettingsTabs
				v-if="!playerOnly"
				v-model="kind"
				:items="['playerResponse', 'watchNextResponse'] as const"
				:label="$t('insights.label.lists.rawData')"
				v-slot="{ item }"
				>{{ item }}</SettingsTabs
			>
			<strong v-if="playerOnly">playerResponse</strong>
			<select v-else v-model="source" :aria-label="$t('insights.label.raw.source')">
				<option value="page">{{ $t("insights.label.raw.page") }}</option>
				<option value="anonymous">{{ $t("insights.label.raw.anonymous") }}</option>
			</select>
			<div class="actions">
				<button type="button" :disabled="!preview" :aria-expanded="finding" @click="finding ? closeFind() : openFind()">
					{{ $t("insights.label.raw.find") }}
				</button>
				<button type="button" :disabled="!response" @click="copy">{{ $t("insights.label.raw.copy") }}</button>
				<button type="button" :disabled="!response" @click="downloadText([videoId, source, kind, 'json'].join('.'), exportJson())">
					{{ $t("insights.label.raw.download") }}
				</button>
			</div>
		</div>
		<div v-if="finding && preview" class="find-bar" @keydown.esc.prevent="closeFind">
			<input
				ref="search"
				type="search"
				v-model="query"
				:placeholder="$t('insights.label.raw.find')"
				:aria-label="$t('insights.label.raw.find')"
				@keydown.enter.prevent="moveMatch($event.shiftKey ? -1 : 1)"
			/>
			<span role="status">{{ matches.length ? current + 1 : 0 }} / {{ matches.length }}</span>
			<button type="button" :aria-label="$t('insights.label.raw.previous')" :disabled="!matches.length" @click="moveMatch(-1)">
				↑
			</button>
			<button type="button" :aria-label="$t('insights.label.raw.next')" :disabled="!matches.length" @click="moveMatch(1)">↓</button>
			<button type="button" :aria-label="$t('insights.label.raw.close')" @click="closeFind">×</button>
		</div>
		<textarea
			v-if="preview"
			class="viewer"
			ref="viewer"
			:value="preview"
			:aria-label="kind"
			readonly
			spellcheck="false"
			wrap="off"
			@keydown.esc="closeFind"
			@keydown.enter="finding && moveMatch($event.shiftKey ? -1 : 1)"
		></textarea>
		<div v-else class="placeholder" role="status">
			<svg viewBox="0 0 48 48" aria-hidden="true">
				<path d="M18 6h-3q-5 0-5 6v6q0 6-6 6 6 0 6 6v6q0 6 5 6h3M30 6h3q5 0 5 6v6q0 6 6 6-6 0-6 6v6q0 6-5 6h-3M20 24h.1m7.9 0h.1" />
			</svg>
			<strong>{{ kind }}</strong>
			<span v-if="response">{{ $t("insights.label.raw.tooLarge", { limit: $n(RAW_PREVIEW_LIMIT) }) }}</span>
			<span v-else>{{
				$t(source === "anonymous" && verifying ? "insights.label.raw.loading" : "insights.label.dashboard.empty")
			}}</span>
		</div>
		<div class="bottom">
			<span>{{ $t("insights.label.raw.privacy") }}</span>
			<DocsHelpLink anchor="insights-raw-view" />
			<strong role="status" v-if="feedback">{{ $t("insights.label.dashboard." + feedback) }}</strong>
		</div>
	</div>
</template>
<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, ref, watch } from "vue";
import { previewJson, RAW_PREVIEW_LIMIT } from "./rawJson";
import { copyText, downloadText, useFeedback } from "../../util/feedback";
import SettingsTabs from "../../components/SettingsTabs.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
const props = defineProps<{
	playerOnly?: boolean;
	data: Record<"video" | "videoNext" | "anonymousVideo" | "anonymousVideoNext", object | null> | null;
	videoId: string;
	verifying: boolean;
}>();
const kind = ref<"playerResponse" | "watchNextResponse">("playerResponse");
const source = ref("page");
const response = computed(() => {
	const player = kind.value === "playerResponse";
	return source.value === "page"
		? player
			? props.data?.video
			: props.data?.videoNext
		: player
			? props.data?.anonymousVideo
			: props.data?.anonymousVideoNext;
});
const preview = computed(() => (response.value ? previewJson(response.value) : ""));
function exportJson() {
	return preview.value || JSON.stringify(response.value, null, 2);
}

const viewer = ref<HTMLTextAreaElement>();
const { message: feedback, show } = useFeedback(2000);

const finding = ref(false);
const search = ref<HTMLInputElement>();
const query = ref("");
const current = ref(-1);
const matches = computed(() => {
	const hits: number[] = [];
	if (!query.value || !preview.value) return hits;
	const pattern = new RegExp(query.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
	let hit;
	while ((hit = pattern.exec(preview.value))) hits.push(hit.index);
	return hits;
});
watch(matches, () => (current.value = -1));
function moveMatch(step: number) {
	const el = viewer.value;
	if (!el || !matches.value.length) return;
	current.value =
		current.value < 0 && step < 0 ? matches.value.length - 1 : (current.value + step + matches.value.length) % matches.value.length;
	const offset = matches.value[current.value];
	el.focus();
	el.setSelectionRange(offset, offset + query.value.length);
	// A programmatic textarea selection doesn't always scroll into view.
	const before = preview.value.slice(0, offset);
	const line = before.split("\n").length - 1;
	const style = getComputedStyle(el);
	el.scrollTop = line * parseFloat(style.lineHeight) - el.clientHeight / 2;
	const context = document.createElement("canvas").getContext("2d");
	if (context) {
		context.font = style.fontSize + " " + style.fontFamily;
		el.scrollLeft = context.measureText(before.slice(before.lastIndexOf("\n") + 1)).width - el.clientWidth / 2;
	}
}
async function openFind() {
	finding.value = true;
	await nextTick();
	search.value?.focus();
	search.value?.select();
}
function closeFind() {
	finding.value = false;
	query.value = "";
	viewer.value?.focus();
}
function handleShortcut(event: KeyboardEvent) {
	if (!viewer.value || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing || event.defaultPrevented)
		return;
	const key = event.key.toLowerCase();
	if (key === "f") {
		event.preventDefault();
		openFind();
	} else if (key === "a" && event.target !== search.value) {
		event.preventDefault();
		viewer.value.focus();
		viewer.value.select();
	}
}
onActivated(() => window.addEventListener("keydown", handleShortcut));
onDeactivated(() => window.removeEventListener("keydown", handleShortcut));
watch(response, () => {
	feedback.value = "";
	if (finding.value && !preview.value) closeFind();
	viewer.value?.scrollTo(0, 0);
});
async function copy() {
	const target = response.value;
	if (!target) return;
	const ok = await copyText(exportJson());
	if (response.value === target) show(ok ? "copied" : "failed");
}
</script>
<style scoped lang="scss">
.raw-panel {
	height: 100%;
	display: flex;
	flex-direction: column;
	.toolbar,
	.actions,
	.find-bar,
	.bottom {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.find-bar {
		padding: 6px 14px;
		background: var(--settings-subtle);
		input {
			flex: 1;
			min-width: 0;
			height: 28px;
		}
		span {
			font-variant-numeric: tabular-nums;
			font-size: 12px;
		}
		button {
			font-size: 16px;
			min-width: 30px;
		}
	}
	.toolbar {
		padding: 10px 14px;
		border-bottom: 1px solid var(--settings-divider);
		.settings-tabs {
			margin: 0;
			grid-auto-columns: auto;
			:deep(button) {
				font:
					12px Consolas,
					monospace;
				min-height: 26px;
				padding: 0 9px;
			}
		}
		select {
			width: auto;
			max-width: 165px;
			font-size: 12px;
		}
		.actions {
			margin-inline-start: auto;
		}
	}
	.actions,
	.find-bar {
		button {
			min-height: 30px;
			border: none;
			border-radius: 7px;
			padding: 4px 10px;
			background: var(--settings-bg);
			color: var(--settings-text);
			font-size: 12px;
			cursor: pointer;
			&[aria-expanded="true"] {
				background: var(--settings-accent-ink);
				color: var(--settings-surface);
			}
			&:hover:not(:disabled) {
				filter: brightness(0.95);
			}
			&:disabled {
				opacity: 0.45;
				cursor: default;
			}
		}
	}
	.placeholder {
		flex: 1;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 10px;
		font-size: 12px;
		color: var(--settings-muted);
		padding: 16px;
		text-align: center;
		strong {
			color: var(--settings-text);
			font:
				600 15px Consolas,
				monospace;
		}
		svg {
			width: 42px;
			fill: none;
			stroke: var(--settings-accent);
			stroke-width: 2.5;
			stroke-linecap: round;
		}
	}
	.viewer {
		flex: 1;
		min-height: 0;
		resize: none;
		border: 0;
		border-radius: 0;
		padding: 10px 16px;
		font:
			12px/20px Consolas,
			monospace;
		direction: ltr;
		text-align: left;
		user-select: text;
		&:not(select):focus {
			box-shadow: none !important;
		}
	}
	.bottom {
		padding: 10px 16px;
		border-top: 1px solid var(--settings-divider);
		color: var(--settings-muted);
		font-size: 12px;
		&:hover .docs-help-link {
			opacity: 1;
			pointer-events: auto;
		}
		strong {
			margin-inline-start: auto;
			color: var(--settings-accent-ink);
		}
	}
}
</style>
