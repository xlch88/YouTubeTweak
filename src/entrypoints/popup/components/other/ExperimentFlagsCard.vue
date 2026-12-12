<template>
	<SettingsCard card-id="other-experiments" :default-open="false" @toggle="loadComparison()">
		<template #title>
			<span>{{ $t("other.experiments.title") }}</span>
			<DocsHelpLink anchor="other-experiments" />
		</template>
		<div ref="panel" class="card-body experiments">
			<p>{{ $t("other.experiments.hint") }}</p>
			<progress v-if="busy || comparing" :aria-label="$t('other.experiments.title')"></progress>
			<p v-if="error" role="alert">{{ $t("other.experiments.error") }}</p>
			<button v-if="error" type="button" @click="load">{{ $t("other.experiments.retry") }}</button>
			<template v-if="loaded">
				<div class="tools">
					<select v-model="mode" :aria-label="$t('other.experiments.title')">
						<option
							v-for="item in ['suspected', 'anonymousOnly', 'differences', 'everything', 'modified']"
							:key="item"
							:value="item"
						>
							{{ $t("other.experiments." + item) }}{{ item === "modified" ? " (" + Object.keys(draft).length + ")" : "" }}
						</option>
					</select>
					<button type="button" :disabled="comparing" @click="loadComparison(true)">{{ $t("other.experiments.refresh") }}</button>
				</div>
				<p v-if="compareError" role="alert">{{ $t("other.experiments.compareError") }}</p>
				<p v-if="updated">{{ $t("other.experiments.compared", { time: new Date(updated).toLocaleTimeString() }) }}</p>
				<div class="tools">
					<input v-model.trim="query" type="search" :placeholder="$t('other.experiments.search')" />
					<select v-model="source" :aria-label="$t('other.experiments.all')">
						<option value="">{{ $t("other.experiments.all") }}</option>
						<option v-for="group in sources" :key="group" :value="group">{{ $t("other.experiments." + group) }}</option>
					</select>
				</div>
				<div class="tools">
					<button type="button" :disabled="!Object.keys(draft).length" @click="draft = {}">
						{{ $t("other.experiments.reset") }}
					</button>
					<button type="button" class="apply" :disabled="busy || !dirty" @click="save">
						{{ $t("other.experiments.apply") }}
					</button>
				</div>
				<p v-if="missing">{{ $t("other.experiments.missing", { count: missing }) }}</p>
				<p v-if="!comparing && !filtered.length">{{ $t("other.experiments.empty") }}</p>
				<div class="list" ref="list">
					<label v-for="key in filtered.slice(page * pageSize, (page + 1) * pageSize)" :key="key" class="form-item">
						<span>
							<small>
								{{ $t("other.experiments." + key.split(":")[0]) }}
								<template v-if="updated">
									· {{ $t("other.experiments.guest") }} {{ key in guest ? (guest[key] ? "ON" : "OFF") : "—" }}</template
								>
							</small>
							<code dir="ltr">{{ key.slice(key.indexOf(":") + 1) }}</code>
						</span>
						<small v-if="!(key in flags)">{{ $t("other.experiments.unavailable") }}</small>
						<select
							v-else
							:value="String(draft[key] ?? 'auto')"
							:class="{ changed: key in draft }"
							@change="change(key, $event)"
						>
							<option value="auto">{{ $t("other.experiments.default") }} ({{ flags[key] ? "ON" : "OFF" }})</option>
							<option value="true">ON</option>
							<option value="false">OFF</option>
						</select>
					</label>
				</div>
				<div class="tools">
					<button type="button" :disabled="!page" @click="page--">‹</button>
					<span
						>{{ filtered.length ? page * pageSize + 1 : 0 }}–{{ Math.min((page + 1) * pageSize, filtered.length) }} /
						{{ filtered.length }}</span
					>
					<button type="button" :disabled="(page + 1) * pageSize >= filtered.length" @click="page++">›</button>
				</div>
			</template>
		</div>
	</SettingsCard>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { ExperimentFlags } from "@/inject/experimentFlags";
import SettingsCard from "../SettingsCard.vue";
import DocsHelpLink from "../DocsHelpLink.vue";

const flags = ref<ExperimentFlags>({});
const saved = ref<ExperimentFlags>({});
const draft = ref<ExperimentFlags>({});
const query = ref("");
const source = ref("");
const panel = ref<HTMLElement>();
const mode = ref("suspected");
const guest = ref<ExperimentFlags>({});
const updated = ref(0);
const comparing = ref(false);
const compareError = ref(false);
const pageSize = 40;
const page = ref(0);
const list = ref<HTMLElement>();
const busy = ref(false);
const loaded = ref(false);
const error = ref(false);
let tabId: number;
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
const dirty = computed(() => missing.value > 0 || keys.value.some((key) => saved.value[key] !== draft.value[key]));
const filtered = computed(() => {
	const search = query.value.toLowerCase();
	return keys.value.filter((key) => {
		const group = key.split(":")[0];
		if ((source.value && source.value !== group) || !key.toLowerCase().includes(search)) return false;
		if (mode.value === "everything") return key in flags.value;
		if (mode.value === "modified") return key in draft.value;
		if (!comparable.value.has(group)) return false;
		if (mode.value === "suspected") return flags.value[key] === true && guest.value[key] !== true;
		if (mode.value === "anonymousOnly") return guest.value[key] === true && flags.value[key] !== true;
		return flags.value[key] !== guest.value[key];
	});
});
watch([query, source, mode], () => (page.value = 0));
watch(filtered, (rows) => (page.value = Math.min(page.value, Math.max(0, Math.ceil(rows.length / pageSize) - 1))));
watch(page, () => list.value?.scrollTo(0, 0));

onMounted(load);

async function load() {
	busy.value = true;
	error.value = false;
	try {
		const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
		if (!tab?.id || !tab.url?.match(/^https:\/\/(www|m)\.youtube\.com\//)) throw new Error();
		tabId = tab.id;
		const result = await browser.tabs.sendMessage(tabId, { action: "getExperimentFlags" });
		if (!result?.flags || !result.overrides || (!Object.keys(result.flags).length && !Object.keys(result.overrides).length))
			throw new Error();
		flags.value = result.flags;
		saved.value = result.overrides;
		draft.value = Object.fromEntries(Object.entries(saved.value).filter(([key]) => key in flags.value));
		loaded.value = true;
		void loadComparison();
	} catch {
		error.value = true;
	} finally {
		busy.value = false;
	}
}

async function loadComparison(refresh = false) {
	if (!loaded.value || comparing.value || !panel.value?.closest("details")?.open) return;
	comparing.value = true;
	compareError.value = false;
	try {
		const result = await browser.tabs.sendMessage(tabId, { action: "getAnonymousExperimentFlags", payload: refresh });
		if (!result?.flags) throw new Error();
		guest.value = result.flags;
		updated.value = result.time;
	} catch {
		compareError.value = true;
		if (!updated.value) mode.value = "everything";
	} finally {
		comparing.value = false;
	}
}

function change(key: string, event: Event) {
	const value = (event.target as HTMLSelectElement).value;
	if (value === "auto") delete draft.value[key];
	else draft.value[key] = value === "true";
}

async function save() {
	busy.value = true;
	try {
		const result = await browser.tabs.sendMessage(tabId, { action: "saveExperimentFlags", payload: { ...draft.value } });
		if (result !== true) throw new Error();
		await browser.tabs.reload(tabId);
		window.close();
	} catch {
		error.value = true;
	} finally {
		busy.value = false;
	}
}
</script>

<style scoped lang="scss">
.experiments {
	.tools {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin: 6px 0;
		input {
			flex: 1;
			min-width: 0;
		}
	}
	button,
	select,
	input[type="search"] {
		border: 1px solid #dce0e7;
		border-radius: 6px;
		background: white;
		padding: 6px 9px;
		font: inherit;
	}
	button {
		cursor: pointer;
		&.apply {
			background: var(--settings-accent);
			color: white;
		}
		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
	}
	.list {
		max-height: 320px;
		overflow: auto;
		.form-item {
			border-bottom: 1px solid #eceef2;
			padding-inline: 4px;
			small,
			code {
				display: block;
			}
			small {
				color: #737987;
			}
			code {
				font-size: 12px;
				overflow-wrap: anywhere;
			}
			.changed {
				border-color: var(--settings-accent);
				background: var(--settings-accent-soft);
			}
		}
	}
}
</style>
