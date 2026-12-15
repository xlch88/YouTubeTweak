<template>
	<div id="other-experiments" class="workspace experiments" :aria-busy="busy || comparing">
		<progress v-if="busy || comparing" :aria-label="$t('other.experiments.title')"></progress>
		<div v-if="error" class="notice" role="alert">
			{{ $t("other.experiments.error") }}
			<button type="button" :disabled="busy" @click="load()">{{ $t("other.experiments.retry") }}</button>
		</div>
		<template v-if="loaded">
			<div class="toolbar">
				<div class="filters">
					<label class="search">
						<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
							<circle cx="8.5" cy="8.5" r="6" />
							<path d="m13 13 5 5" />
						</svg>
						<input
							v-model.trim="query"
							type="search"
							:placeholder="$t('other.experiments.search')"
							:aria-label="$t('other.experiments.search')"
						/>
					</label>
					<select v-model="source" :aria-label="$t('other.experiments.all')">
						<option value="">{{ $t("other.experiments.all") }}</option>
						<option v-for="group in sources" :key="group" :value="group">{{ $t("other.experiments." + group) }}</option>
					</select>
					<select v-model="mode" :aria-label="$t('other.experiments.title')">
						<option
							v-for="item in ['suspected', 'anonymousOnly', 'differences', 'everything', 'modified']"
							:key="item"
							:value="item"
						>
							{{ $t("other.experiments." + item) }}
						</option>
					</select>
				</div>
				<div class="status">
					<span v-if="compareError" role="alert">{{ $t("other.experiments.compareError") }}</span>
					<span v-else-if="updated">{{ $t("other.experiments.updated", { time: updatedTime }) }}</span>
					<button type="button" class="refresh" :disabled="comparing || busy" @click="load(true)">
						<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M17 8a7 7 0 1 0-.6 5M17 3v5h-5" /></svg>
						{{ $t("other.experiments.refresh") }}
					</button>
					<button
						type="button"
						class="info"
						:aria-label="$t('common.getHelp')"
						:aria-expanded="showInfo"
						@click="showInfo = !showInfo"
					>
						<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
							<circle cx="10" cy="10" r="8" />
							<path d="M10 9v5m0-8v.3" />
						</svg>
					</button>
				</div>
				<Transition name="disclosure"
					><div class="details" v-if="showInfo">
						<p>{{ $t("other.experiments.hint") }}</p>
						<p v-if="updated">{{ $t("other.experiments.compared", { time: updatedTime }) }}</p>
					</div></Transition
				>
			</div>
			<div v-if="missing" class="notice">{{ $t("other.experiments.missing", { count: missing }) }}</div>
			<div class="list" ref="list" @scroll="scrollTop = list?.scrollTop ?? 0">
				<table
					class="data-table"
					:aria-label="$t('other.experiments.title')"
					:aria-rowcount="filtered.length + 1"
					:style="{ '--row-height': rowHeight + 'px' }"
				>
					<thead ref="header">
						<tr>
							<th v-for="column in ['name', 'original', 'guest', 'override']" :key="column" scope="col">
								{{ $t("other.experiments." + column) }}
							</th>
						</tr>
					</thead>
					<tbody>
						<tr v-if="start" aria-hidden="true">
							<td class="spacer" colspan="4" :style="{ height: start * rowHeight + 'px' }"></td>
						</tr>
						<tr
							v-for="(row, index) in rows"
							:key="row.key"
							:aria-rowindex="start + index + 2"
							:class="{ changed: row.key in draft }"
						>
							<th scope="row">
								<span
									v-if="row.key in flags && saved[row.key] !== draft[row.key]"
									class="pending"
									:title="$t('other.experiments.pending')"
									:aria-label="$t('other.experiments.pending')"
									role="img"
								></span>
								<button
									type="button"
									class="name"
									dir="ltr"
									:title="row.name + '\n' + $t('other.experiments.copy')"
									@click="copyName(row.name)"
								>
									<template v-for="(part, index) of row.parts" :key="index"
										><mark v-if="index % 2">{{ part }}</mark
										><template v-else>{{ part }}</template></template
									>
								</button>
								<small :class="row.source">{{ $t("other.experiments." + row.source) }}</small>
							</th>
							<td v-for="(value, index) in [flags[row.key], guest[row.key]]" :key="index">
								<span class="value" :class="{ on: value === true, absent: value === undefined }">{{
									value === undefined ? "—" : value ? "ON" : "OFF"
								}}</span>
							</td>
							<td>
								<SettingsTabs
									v-if="row.key in flags"
									:items="['auto', 'ON', 'OFF']"
									:label="$t('other.experiments.override') + ' ' + row.name"
									:model-value="draft[row.key] === undefined ? 'auto' : draft[row.key] ? 'ON' : 'OFF'"
									:disabled="busy"
									@update:model-value="change(row.key, $event)"
									v-slot="{ item }"
								>
									{{ item === "auto" ? $t("other.experiments.default") : item }}
								</SettingsTabs>
								<small v-else>{{ $t("other.experiments.unavailable") }}</small>
							</td>
						</tr>
						<tr v-if="end < filtered.length" aria-hidden="true">
							<td class="spacer" colspan="4" :style="{ height: (filtered.length - end) * rowHeight + 'px' }"></td>
						</tr>
						<tr v-if="!comparing && !filtered.length">
							<td colspan="4" class="empty">{{ $t("other.experiments.empty") }}</td>
						</tr>
					</tbody>
				</table>
			</div>
			<div class="bottom">
				<div class="pagination">
					<button
						type="button"
						:aria-label="$t('other.experiments.previous')"
						:disabled="scrollTop <= 0"
						@click="list?.scrollBy(0, -step)"
					>
						‹
					</button>
					<span dir="ltr">{{ filtered.length ? first + 1 : 0 }}–{{ last }} / {{ filtered.length }}</span>
					<button
						type="button"
						:aria-label="$t('other.experiments.next')"
						:disabled="scrollTop + viewportHeight >= filtered.length * rowHeight"
						@click="list?.scrollBy(0, step)"
					>
						›
					</button>
				</div>
				<button
					type="button"
					class="modified"
					:aria-pressed="mode === 'modified'"
					@click="mode = mode === 'modified' ? 'suspected' : 'modified'"
				>
					{{ $t("other.experiments.changed") }} {{ modifiedCount }}
				</button>
				<button type="button" :disabled="busy || !modifiedCount" @click="reset">{{ $t("other.experiments.reset") }}</button>
				<button type="button" class="apply primary" :disabled="busy || !dirty" @click="save()">
					{{ $t("other.experiments.apply") }}
				</button>
			</div>
		</template>
		<Confirm :open="confirmApply" :title="$t('other.experiments.apply')" @close="confirmApply = false" @confirm="save(true)">{{
			$t("other.experiments.warning", {
				path: [$t("tabs.general.title"), $t("general.manage"), $t("other.experiments.recover")].join(" → "),
			})
		}}</Confirm>
	</div>
</template>
<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { toastKey, copyText } from "../../util/feedback";
import SettingsTabs from "../../components/SettingsTabs.vue";
import Confirm from "../../components/Confirm.vue";
import { experimentEdits, getActiveTab, sourceRevision } from "../../util/popup";
import { useScrollPosition } from "../../util/navigation";
import { computed, onActivated, onDeactivated, onMounted, onBeforeUnmount, inject, ref, watch } from "vue";
import type { ExperimentFlags } from "@/inject/experimentFlags";

const flags = ref<ExperimentFlags>({});
const saved = ref<ExperimentFlags>({});
const draft = ref<ExperimentFlags>({});
const query = ref("");
const source = ref("");
const mode = ref("suspected");
const guest = ref<ExperimentFlags>({});
const updated = ref(0);
const comparing = ref(false);
const compareError = ref(false);
const showInfo = ref(false);
const updatedTime = computed(() => new Date(updated.value).toLocaleTimeString());
const modifiedCount = computed(() => Object.keys(draft.value).length);
const { t } = useI18n();
const toast = inject(toastKey)!;
const list = ref<HTMLElement>();
const restoreScroll = useScrollPosition(list, () => "other.experiments.list");
watch(
	comparing,
	(pending) => {
		if (!pending) restoreScroll();
	},
	{ flush: "post" },
);
const header = ref<HTMLElement>();
const rowHeight = 60;
const scrollTop = ref(0);
const viewportHeight = ref(0);
const step = computed(() => Math.max(1, Math.floor(viewportHeight.value / rowHeight)) * rowHeight);
watch(
	list,
	(element, _, onCleanup) => {
		if (!element || !header.value) return;
		const observer = new ResizeObserver(() => {
			viewportHeight.value = element.clientHeight - (header.value?.offsetHeight ?? 0);
		});
		observer.observe(element);
		observer.observe(header.value);
		onCleanup(() => observer.disconnect());
	},
	{ flush: "post" },
);
const busy = ref(false);
const confirmApply = ref(false);
const loaded = ref(false);
const error = ref(false);
let target: { id: number; url: string; pageId: string };
let edits: Record<string, boolean | null>;
let revision = 0;
let active = true;
const keys = computed(() => Object.keys({ ...flags.value, ...guest.value }).sort());
const sources = computed(() => [...new Set(keys.value.map((key) => key.split(":")[0]))]);
// Missing an entire source is not evidence that every flag in it is an experiment.
const comparable = computed(() => {
	const current = new Set(Object.keys(flags.value).map((key) => key.split(":")[0]));
	return new Set(
		Object.keys(guest.value)
			.map((key) => key.split(":")[0])
			.filter((group) => current.has(group)),
	);
});
const missing = computed(() => Object.keys(saved.value).filter((key) => !(key in flags.value)).length);
const dirty = computed(() => Object.keys(flags.value).some((key) => saved.value[key] !== draft.value[key]));
const filtered = computed(() => {
	const search = query.value.toLowerCase();
	return keys.value.filter((key) => {
		const group = key.split(":")[0];
		if (
			(source.value && source.value !== group) ||
			!key
				.slice(group.length + 1)
				.toLowerCase()
				.includes(search)
		)
			return false;
		if (mode.value === "everything") return key in flags.value;
		if (mode.value === "modified") return key in draft.value;
		if (!comparable.value.has(group)) return false;
		if (mode.value === "suspected") return flags.value[key] === true && guest.value[key] !== true;
		if (mode.value === "anonymousOnly") return guest.value[key] === true && flags.value[key] !== true;
		return flags.value[key] !== guest.value[key];
	});
});
// Keep a few extra rows mounted above and below the visible range.
const first = computed(() => Math.floor(scrollTop.value / rowHeight));
const last = computed(() => Math.min(filtered.value.length, Math.ceil((scrollTop.value + viewportHeight.value) / rowHeight)));
const start = computed(() => Math.max(0, first.value - 5));
const end = computed(() => Math.min(filtered.value.length, last.value + 5));
const rows = computed(() => {
	const match = query.value ? new RegExp("(" + query.value.replace(/[.*+?^${()|[\]\\]/g, "\\$&") + ")", "i") : null;
	return filtered.value.slice(start.value, end.value).map((key) => {
		const [source, name] = key.split(/:(.*)/);
		return { key, source, name, parts: match ? name.split(match) : [name] };
	});
});
watch([query, source, mode], () => {
	scrollTop.value = 0;
	list.value?.scrollTo(0, 0);
});
watch([filtered, viewportHeight], ([items, height]) => {
	scrollTop.value = Math.min(scrollTop.value, Math.max(0, items.length * rowHeight - height));
});

onMounted(() => load());
onDeactivated(() => (active = false));
onActivated(() => {
	if (!active) void load();
	active = true;
});
onBeforeUnmount(() => revision++);
watch(sourceRevision, () => {
	if (active) void load();
});

async function load(refresh = false) {
	const request = ++revision;
	confirmApply.value = false;
	busy.value = true;
	comparing.value = false;
	compareError.value = false;
	error.value = false;
	guest.value = {};
	updated.value = 0;
	try {
		const tab = await getActiveTab();
		if (!tab?.id || !tab.url?.match(/^https:\/\/(www|m)\.youtube\.com\//)) throw new Error();
		const result = await browser.tabs.sendMessage(tab.id, { action: "getExperimentFlags" });
		if (request !== revision) return;
		if (
			!result?.pageId ||
			!result.flags ||
			!result.overrides ||
			(!Object.keys(result.flags).length && !Object.keys(result.overrides).length)
		)
			throw new Error();
		target = { id: tab.id, url: tab.url, pageId: result.pageId };
		const origin = new URL(tab.url).origin;
		edits = experimentEdits.get(origin) ?? {};
		experimentEdits.set(origin, edits);
		flags.value = result.flags;
		saved.value = result.overrides;
		draft.value = Object.fromEntries(Object.entries(saved.value).filter(([key]) => key in flags.value));
		for (const [key, value] of Object.entries(edits)) {
			if (!(key in flags.value)) continue;
			if ((saved.value[key] ?? null) === value) delete edits[key];
			if (value === null) delete draft.value[key];
			else draft.value[key] = value;
		}
		if (!sources.value.includes(source.value)) source.value = "";
		loaded.value = true;
	} catch {
		if (request !== revision) return;
		loaded.value = false;
		error.value = true;
		return;
	} finally {
		if (request === revision) busy.value = false;
	}

	comparing.value = true;
	try {
		const result = await browser.tabs.sendMessage(target.id, { action: "getAnonymousExperimentFlags", payload: refresh });
		const tab = await getActiveTab();
		if (request !== revision) return;
		if (tab?.id !== target.id || tab.url !== target.url || (result?.pageId && result.pageId !== target.pageId)) {
			loaded.value = false;
			error.value = true;
			return;
		}
		if (!result?.flags) throw new Error();
		guest.value = result.flags;
		updated.value = result.time;
	} catch {
		if (request !== revision) return;
		compareError.value = true;
		mode.value = "everything";
	} finally {
		if (request === revision) comparing.value = false;
	}
}

async function copyName(name: string) {
	toast(t((await copyText(name)) ? "other.experiments.copied" : "other.experiments.copyFailed"));
}

function change(key: string, value: string) {
	if (value === "auto") delete draft.value[key];
	else draft.value[key] = value === "ON";
	if (draft.value[key] === saved.value[key]) delete edits[key];
	else edits[key] = draft.value[key] ?? null;
}

function reset() {
	for (const key of Object.keys(draft.value)) change(key, "auto");
}

async function save(confirmed = false) {
	if (busy.value || !dirty.value) return;
	if (!confirmed && modifiedCount.value && !localStorage.getItem("experimentWarningAccepted")) {
		confirmApply.value = true;
		return;
	}
	confirmApply.value = false;
	const request = ++revision;
	comparing.value = false;
	error.value = false;
	busy.value = true;
	try {
		const tab = await getActiveTab();
		if (request !== revision) return;
		if (tab?.id !== target.id || tab.url !== target.url) return load();
		const changes = Object.fromEntries(Object.entries(edits).filter(([key]) => key in flags.value));
		const result = await browser.tabs.sendMessage(target.id, { action: "saveExperimentFlags", payload: { ...target, changes } });
		if (result !== true) throw new Error();
		if (confirmed) localStorage.setItem("experimentWarningAccepted", "1");
		if (request !== revision) return;
		for (const key of Object.keys(changes)) delete edits[key];
		if (import.meta.env.MODE === "demo") return load();
		if ((await browser.tabs.get(tab.id)).url !== tab.url || request !== revision) return;
		await browser.tabs.reload(tab.id);
		window.close();
	} catch {
		if (request === revision) error.value = true;
	} finally {
		if (request === revision) busy.value = false;
	}
}
</script>
<style scoped lang="scss">
.experiments {
	position: relative;
	background: var(--settings-surface);
	font-size: 12px;
	progress {
		position: absolute;
		inset: 0 0 auto;
		width: 100%;
		height: 2px;
		accent-color: var(--settings-accent);
	}
	button {
		font: inherit;
		cursor: pointer;
		background: transparent;
		color: inherit;
		border: 0;
		padding: 0;
		&:disabled {
			cursor: default;
			opacity: 0.45;
		}
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
}
.toolbar {
	padding: 12px 14px 8px;
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 24% 31%;
		align-items: center;
		gap: 8px;
		@media (max-width: 620px) {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			.search {
				grid-column: 1 / -1;
			}
			select {
				white-space: nowrap;
				text-overflow: ellipsis;
				overflow: hidden;
			}
		}
		select,
		input {
			width: 100%;
			min-width: 0;
			font-size: 12px;
		}
		.search {
			position: relative;
			svg {
				position: absolute;
				inset-inline-start: 9px;
				top: 50%;
				transform: translateY(-50%);
				color: var(--settings-muted);
				pointer-events: none;
			}
			input {
				padding-inline-start: 31px;
			}
		}
	}
	.status {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		margin-top: 7px;
		color: var(--settings-muted);
		[role="alert"] {
			color: var(--settings-danger);
		}
		button {
			display: flex;
			align-items: center;
			gap: 4px;
			white-space: nowrap;
			min-height: 20px;
			&:hover {
				color: var(--settings-accent-ink);
			}
			&.refresh {
				color: var(--settings-accent-ink);
				&:hover:not(:disabled) {
					text-decoration: underline;
				}
			}
			&.info {
				margin-inline-start: auto;
			}
		}
	}
	.details {
		color: var(--settings-muted);
		line-height: 1.5;
		p {
			margin: 6px 0 0;
		}
	}
}
.notice {
	padding: 10px 14px;
	background: var(--settings-warning-soft);
	color: var(--settings-warning);
	button {
		color: var(--settings-accent-ink);
		text-decoration: underline;
	}
}
.list {
	overflow-anchor: none;
	scroll-padding-top: 34px;

	@container (max-width: 460px) {
		// Keep the virtual row height. Put the name above the three values on narrow screens.
		table,
		thead,
		tbody {
			display: block;
		}
		thead {
			position: sticky;
			top: 0;
			z-index: 1;
			th:first-child {
				display: none;
			}
			tr th:nth-child(n) {
				width: auto;
				height: auto;
				overflow-wrap: anywhere;
			}
		}
		thead tr,
		tbody tr[aria-rowindex] {
			display: grid;
			grid-template-columns: 1fr 1fr max(146px, 48%);
		}
		tbody tr[aria-rowindex] {
			grid-template-rows: 24px 1fr;
			th {
				display: flex;
				align-items: center;
				gap: 6px;
				grid-column: 1 / -1;
				border: none;
				button.name {
					display: block;
					white-space: nowrap;
					text-overflow: ellipsis;
				}
				small {
					flex: none;
					margin: 0;
				}
			}
			td {
				align-content: center;
				padding-block: 2px;
				min-width: 0;
			}
		}
	}
	th,
	td {
		padding: 6px 4px;
		border-bottom: 1px solid var(--settings-divider);
	}

	th:last-child,
	td:last-child {
		padding-inline-end: 12px;
	}
	thead th {
		&:nth-child(2),
		&:nth-child(3) {
			width: 62px;
		}
		&:nth-child(3):lang(ta) {
			width: 8em;
		}
		&:last-child {
			width: 158px;
		}
	}
	tbody {
		tr[aria-rowindex] {
			height: var(--row-height);
			th,
			td {
				padding-block: 4px;
			}
		}
		.spacer {
			padding: 0;
			border: 0;
		}
		tr.changed {
			background: var(--settings-accent-soft);
		}
		tr:hover {
			background: var(--settings-hover);
		}
		th {
			position: relative;
			font-weight: 400;
		}
		small {
			color: var(--settings-muted);
			font-size: 11px;
		}
		th small {
			display: block;
			width: fit-content;
			margin-top: 3px;
			padding: 0 5px;
			line-height: 15px;
			border-radius: 4px;
			background: var(--settings-bg);
			&.player {
				background: var(--settings-info-soft);
				color: var(--settings-info);
			}
			&.client {
				background: var(--settings-badge-bg);
				color: var(--settings-badge);
			}
		}
		.pending {
			position: absolute;
			inset-inline-start: 5px;
			top: 12px;
			width: 6px;
			height: 6px;
			border-radius: 50%;
			background: var(--settings-accent);
		}
		button.name {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			overflow: hidden;
			max-width: 100%;
			text-align: left;
			font:
				12px/16px ui-monospace,
				Consolas,
				monospace;
			overflow-wrap: anywhere;
			white-space: normal;
			user-select: text;
			&:hover {
				color: var(--settings-accent-ink);
				text-decoration: underline;
			}
			mark {
				background: color-mix(in srgb, var(--settings-warning) 18%, var(--settings-warning-soft));
				color: inherit;
			}
		}
		.value {
			font-size: 11px;
			font-weight: 600;
			color: var(--settings-muted);
			&.on {
				color: var(--settings-success);
			}
			&.absent {
				color: var(--settings-disabled);
			}
		}
		.settings-tabs {
			grid-template-columns: minmax(0, 1fr) 32px 34px;
			margin: 0;
			gap: 1px;
			padding: 2px;
			background: var(--settings-bg);
			border-radius: 7px;
			:deep(button) {
				font-size: 11px;
				min-height: 24px;
				padding: 0 2px;
				border-radius: 5px;
				&[aria-pressed="true"] {
					color: var(--settings-text);
					background: var(--settings-surface);
					&:nth-child(2) {
						background: var(--settings-success);
						color: var(--settings-surface);
					}
					&:nth-child(3) {
						background: var(--settings-danger);
						color: var(--settings-surface);
					}
				}
			}
		}
		.empty {
			padding: 48px 12px;
			color: var(--settings-muted);
			border: 0;
		}
	}
}
.bottom {
	gap: 6px;
	padding: 10px 12px;
	flex-wrap: wrap;
	@container (max-width: 510px) {
		display: grid;
		grid-template-columns: minmax(132px, 1fr) minmax(0, 1fr);
		align-items: stretch;
	}

	.pagination {
		display: grid;
		grid-template-columns: 28px 16ch 28px;
		align-items: center;
		text-align: center;
		background: var(--settings-bg);
		border-radius: 8px;
		color: var(--settings-text);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		@container (max-width: 510px) {
			grid-template-columns: 28px 1fr 28px;
			font-size: 11px;
		}
		button {
			font-size: 20px;
			line-height: 1;
			padding: 0;
			width: 28px;
		}
	}
	button:where(:not(.primary)) {
		min-height: 30px;
		border-radius: 7px;
		padding: 4px 10px;
		background: var(--settings-bg);
		&.modified {
			margin-inline-start: auto;
			background: transparent;
			color: var(--settings-accent-ink);
		}
		&[aria-pressed="true"],
		&:hover:not(:disabled) {
			background: var(--settings-accent-soft);
			color: var(--settings-accent-ink);
		}
	}
}
</style>
