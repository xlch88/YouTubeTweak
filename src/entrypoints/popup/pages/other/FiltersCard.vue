<template>
	<div id="other-filters" class="workspace rules-workspace">
		<div class="toolbar" :inert="saving">
			<SettingSwitch v-model="config['other.filters.enable']" label-key="other.filters.enable" />
			<button class="primary" @click="openEditor()"><AddIcon />{{ $t("other.filters.add") }}</button>
		</div>
		<div ref="list" class="list" :inert="saving" :class="{ inactive: !config['other.filters.enable'] }">
			<table class="data-table" :aria-label="$t('other.filters.name')">
				<thead>
					<tr>
						<th scope="col">
							{{ $t("other.filters.type") }}
							<small dir="ltr">{{ items.filter((item) => item.enabled).length }} / {{ items.length }}</small>
						</th>
						<th scope="col">{{ $t("other.filters.rule") }}</th>
						<th scope="col">{{ $t("other.shortcuts.list.enabled") }}</th>
						<th scope="col">{{ $t("other.shortcuts.list.manage") }}</th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="(item, index) of items"
						:key="item.type + ':' + item.value"
						:class="{ off: !item.enabled }"
						@click="openEditor(index)"
					>
						<th scope="row" class="rule">{{ $t("other.filters." + item.type) }}</th>
						<td class="rule">
							<bdi :title="item.value">{{ item.label || item.value }}</bdi>
						</td>
						<RuleActions
							:name="item.value"
							:enabled="item.enabled"
							@edit="openEditor(index)"
							@remove="save(items.filter((rule) => rule !== item))"
							@toggle="save(items.map((rule) => (rule === item ? { ...rule, enabled: !rule.enabled } : rule)))"
						/>
					</tr>
				</tbody>
			</table>
			<div v-if="!items.length" class="empty">
				<svg viewBox="0 0 24 24"><path d="M3 4h18l-7 8v6l-4 2v-8Z" /></svg>
				<strong>{{ $t("other.filters.empty") }}</strong>
				<p>{{ $t("other.filters.hint") }}</p>
			</div>
		</div>
		<Teleport to="body">
			<Modal
				compact
				:open="editing"
				:busy="saving"
				:title="$t(index < 0 ? 'other.filters.add' : 'other.shortcuts.list.edit')"
				@close="editing = false"
			>
				<label class="form-item">
					<span>{{ $t("other.filters.type") }}</span>
					<select v-model="type" :disabled="saving">
						<option v-for="key in filterTypes" :key="key" :value="key">{{ $t("other.filters." + key) }}</option>
					</select>
				</label>
				<label class="filter-value">
					{{ $t("other.filters.rule") }}
					<template v-if="index < 0">
						<textarea
							v-model="draft"
							autofocus
							dir="auto"
							rows="4"
							:disabled="saving"
							:placeholder="placeholder"
							spellcheck="false"
						/>
						<small>{{ type === "author" ? $t("other.comment.blockedHint", { at: "@" }) : $t("other.filters.hint") }}</small>
					</template>
					<input
						v-else
						v-model="draft"
						type="text"
						autofocus
						dir="auto"
						:disabled="saving"
						:placeholder="placeholder"
						spellcheck="false"
					/>
				</label>
				<SettingSwitch v-if="type === 'author'" v-model="notice" label-key="other.filters.notice" />
				<p v-if="error" role="alert">{{ error }}</p>
				<template #actions>
					<button class="action" :disabled="saving" @click="editing = false">{{ $t("other.shortcuts.button.cancel") }}</button>
					<button class="action primary" :disabled="saving || !next" @click="next && save(next)">
						{{ $t(index < 0 ? "other.shortcuts.button.confirmAdd" : "other.shortcuts.button.save") }}
					</button>
				</template>
			</Modal>
		</Teleport>
	</div>
</template>
<script setup lang="ts">
import { computed, inject, onDeactivated, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { filterTypes, normalizeFilters, type FilterRule } from "@/util/filters";
import AddIcon from "../../components/AddIcon.vue";
import Modal from "../../components/Modal.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import RuleActions from "../../components/other/RuleActions.vue";
import useConfigStore, { saveErrorKey, saveSettings } from "../../util/config";
import { toastKey } from "../../util/feedback";
import { useScrollPosition } from "../../util/navigation";

const config = useConfigStore();
const toast = inject(toastKey)!;
const { t } = useI18n();
const list = ref<HTMLElement>();
useScrollPosition(list, () => "other.filters.list");
const items = computed(() => normalizeFilters(config["other.filters.items"], config["comment.blockedUsers"]));
const editing = ref(false);
const index = ref(-1);
const type = ref<FilterRule["type"]>("author");

const notice = ref(true);
const draft = ref("");
const placeholder = computed(() =>
	type.value === "author" ? "@username" : type.value === "channel" ? "Sora Films / @Sora" : t("other.filters.rule"),
);
const saving = ref(false);
const error = ref("");

function openEditor(row = -1) {
	index.value = row;
	const item = items.value[row];
	type.value = item?.type ?? type.value;
	notice.value = !item?.silent;
	draft.value = item?.value ?? "";
	error.value = "";
	editing.value = true;
}

const next = computed(() => {
	const rules = items.value.slice();
	const lines = draft.value
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
	if (!lines.length || (index.value >= 0 && lines.length !== 1)) return;
	const existing = rules[index.value];
	const additions = normalizeFilters(
		lines.map((value) => ({
			...(existing?.value === value && existing.type === type.value ? existing : {}),
			type: type.value,
			value,
			enabled: existing?.enabled ?? true,
			silent: !notice.value,
		})),
	);
	if (additions.length !== new Set(lines.map((line) => line.normalize("NFC").toLowerCase())).size) return;
	if (index.value < 0) rules.push(...additions);
	else rules.splice(index.value, 1, ...additions);
	const result = normalizeFilters(rules);
	if (index.value < 0 ? result.length > items.value.length : result.length === items.value.length) return result;
});

async function save(rules: FilterRule[]) {
	if (saving.value) return;
	saving.value = true;
	try {
		// Migrate the old list together with the first successful rule edit.
		await saveSettings({ "other.filters.items": rules, "comment.blockedUsers": "" });
		editing.value = false;
	} catch (e) {
		error.value = t(saveErrorKey(e));
		if (!editing.value) toast(error.value);
	} finally {
		saving.value = false;
	}
}

watch(items, () => {
	if (!saving.value) editing.value = false;
});
onDeactivated(() => (editing.value = false));
</script>
<style lang="scss" scoped>
.empty {
	text-align: center;
	margin: 70px 20px;
	svg {
		display: block;
		width: 36px;
		height: 36px;
		margin: 0 auto 16px;
		color: var(--settings-accent-ink);
	}
	strong {
		font-size: 15px;
	}
	p {
		color: var(--settings-muted);
	}
}
.filter-value {
	display: grid;
	gap: 8px;
	font-size: 13px;
	input,
	textarea {
		padding: 10px;
		resize: vertical;
		font: inherit;
		border: 1px solid var(--settings-border);
		border-radius: 8px;
	}
	small {
		color: var(--settings-muted);
	}
}
</style>
