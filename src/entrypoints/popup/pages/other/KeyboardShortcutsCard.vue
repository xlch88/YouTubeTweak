<template>
	<div id="other-shortcuts" class="workspace rules-workspace shortcuts-workspace">
		<div class="toolbar" :inert="saving">
			<SettingSwitch
				v-model="config['other.shortcuts.enable']"
				label-key="other.shortcuts.checkbox.enable"
				help="other-shortcuts-custom"
			/>
			<button
				type="button"
				class="preset"
				:disabled="!config['other.shortcuts.enable']"
				:title="$t('other.shortcuts.preset.title')"
				@click="dialog = 'presets'"
			>
				<svg viewBox="0 0 20 20">
					<rect x="2" y="3" width="16" height="14" rx="2" />
					<path d="M2 8h16M8 8v9" />
				</svg>
				{{ $t("other.shortcuts.preset.button") }}
			</button>
			<button type="button" class="add primary" :disabled="!config['other.shortcuts.enable']" @click="dialog = { autoRecord: true }">
				<svg viewBox="0 0 20 20"><path d="M10 3v14M3 10h14" /></svg>
				{{ $t("other.shortcuts.button.add") }}
			</button>
		</div>
		<div ref="list" class="list" :inert="saving" :class="{ inactive: !config['other.shortcuts.enable'] }">
			<table class="data-table" v-if="items.length" :aria-label="$t('other.shortcuts.tableTitle')">
				<thead>
					<tr>
						<th scope="col">
							{{ $t("other.shortcuts.editor.actionLabel") }} <small dir="ltr">{{ enabledCount }} / {{ items.length }}</small>
						</th>
						<th scope="col">{{ $t("other.shortcuts.editor.keyLabel") }}</th>
						<th scope="col">{{ $t("other.shortcuts.list.enabled") }}</th>
						<th scope="col">{{ $t("other.shortcuts.list.manage") }}</th>
					</tr>
				</thead>
				<tbody :inert="!config['other.shortcuts.enable']">
					<tr
						v-for="item in items"
						:key="item.id"
						:class="{ off: !item.enabled, conflict: item.enabled && duplicateKeys.has(item.key) }"
						@click="dialog = { item, autoRecord: false }"
					>
						<th scope="row">
							<div class="action">
								<svg viewBox="0 0 16 16" aria-hidden="true"><path :d="SHORTCUT_ACTION_ICONS[item.action]" /></svg>
								<span>{{ $t(`other.shortcuts.actions.${item.action}`) }}</span>
								<small v-if="SHORTCUT_ACTION_MAP[item.action]?.param" dir="ltr">{{
									formatParamBadge(item.action, item.value)
								}}</small>
							</div>
						</th>
						<td>
							<button
								type="button"
								class="keys"
								dir="ltr"
								:title="$t('other.shortcuts.list.editKey')"
								@click.stop="dialog = { item, autoRecord: true }"
							>
								<template v-for="(part, index) in formatShortcutParts(item.key)" :key="index">
									<span v-if="index">+</span><kbd>{{ part }}</kbd>
								</template>
							</button>
							<small v-if="item.enabled && duplicateKeys.has(item.key)" :title="$t('other.shortcuts.list.conflictTitle')">{{
								$t("other.shortcuts.list.conflict")
							}}</small>
						</td>
						<RuleActions
							:name="$t('other.shortcuts.actions.' + item.action)"
							:enabled="item.enabled"
							@toggle="toggleItemEnabled(item.id)"
							@edit="dialog = { item, autoRecord: false }"
							@remove="removeItem(item.id)"
						/>
					</tr>
				</tbody>
			</table>
			<div v-else class="empty">
				<div aria-hidden="true" dir="ltr">
					<kbd v-for="entry in SHORTCUT_PRESETS[0].items" :key="entry.key">{{ formatCompactKey(entry.key) }}</kbd>
				</div>
				<strong>{{ $t("other.shortcuts.empty.title") }}</strong>
				<p>{{ $t("other.shortcuts.empty.description") }}</p>
				<button type="button" :disabled="!config['other.shortcuts.enable']" @click="applyPreset(SHORTCUT_PRESETS[0])">
					{{ $t("other.shortcuts.empty.quickPreset") }}
				</button>
			</div>
		</div>
		<div class="bottom" :inert="saving">
			<span role="status">{{ feedbackMessage || $t("other.shortcuts.tips.inputSafe") }}</span>
			<button
				v-if="items.length"
				type="button"
				:disabled="!config['other.shortcuts.enable']"
				class="clear"
				:class="{ confirming: confirmClearAll }"
				@click="handleClearAll"
			>
				{{ confirmClearAll ? $t("other.shortcuts.button.confirmClearAll") : $t("other.shortcuts.button.clearAll") }}
			</button>
		</div>
		<Teleport to="body">
			<ShortcutEditorModal
				:open="!!editor"
				:item="editor?.item"
				:auto-record="editor?.autoRecord"
				:busy="saving"
				:error="saveError"
				:find-conflict-action="findConflictAction"
				@save="handleModalSave"
				@delete="handleModalDelete"
				@close="dialog = null"
			/>

			<Modal
				:open="dialog === 'presets'"
				:busy="saving"
				class="shortcut-dialog presets"
				:title="$t('other.shortcuts.preset.title')"
				@close="dialog = null"
			>
				<p v-if="saveError" role="alert">{{ saveError }}</p>
				<div class="preset-modal-list" :inert="saving">
					<button
						v-for="preset in SHORTCUT_PRESETS"
						:key="preset.id"
						type="button"
						class="preset-modal-card"
						@click="applyPreset(preset)"
					>
						<div class="preset-card-head">
							<span class="preset-card-name">{{ $t(`other.shortcuts.preset.${preset.id}`) }}</span>
							<span class="preset-card-add">+</span>
						</div>
						<div class="preset-card-rows">
							<div v-for="entry in preset.items" :key="entry.key" class="preset-preview-item">
								<kbd dir="ltr">{{ formatCompactKey(entry.key) }}</kbd>
								<span class="preview-action" :title="$t(`other.shortcuts.actions.${entry.action}`)">
									{{ $t(presetLabels[entry.action] ?? `other.shortcuts.actions.${entry.action}`) }}
								</span>
								<span v-if="SHORTCUT_ACTION_MAP[entry.action]?.param" class="preview-param" dir="ltr">{{
									formatParamBadge(entry.action, entry.value)
								}}</span>
							</div>
						</div>
					</button>
				</div>
			</Modal>
		</Teleport>
	</div>
</template>

<script setup lang="ts">
import { useFeedback } from "../../util/feedback";
import Modal from "../../components/Modal.vue";
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from "vue";
import { useScrollPosition } from "../../util/navigation";
import { useI18n } from "vue-i18n";
import SettingSwitch from "../../components/SettingSwitch.vue";
import RuleActions from "../../components/other/RuleActions.vue";
import ShortcutEditorModal from "../../components/other/ShortcutEditorModal.vue";
import useConfigStore, { saveSettings, saveErrorKey } from "../../util/config";
import { shortcutQualities, shortcutUnits, type ShortcutDraft } from "../../util/shortcutDisplay";
import { SHORTCUT_ACTION_ICONS } from "../../util/shortcutIcons";
import {
	SHORTCUT_ACTION_MAP,
	SHORTCUT_PRESETS,
	createShortcutId,
	formatShortcutParts,
	type KeyboardShortcutItem,
	type ShortcutAction,
	type ShortcutPreset,
} from "@/util/shortcuts";

const config = useConfigStore();
const list = ref<HTMLElement>();
useScrollPosition(list, () => "other.shortcuts.list");
const { t } = useI18n();

const presetLabels: Partial<Record<ShortcutAction, string>> = {
	"view.toggleInPageFullscreen": "player.functionButtons.checkbox.inPageFullscreen",
	"view.togglePip": "player.hidePlayerButtons.checkbox.pip",
	"view.toggleMirror": "player.functionButtons.checkbox.enableMirrorButton",
	"view.screenshot": "player.functionButtons.checkbox.enableScreenshotButton",
};

const items = computed<KeyboardShortcutItem[]>(() => {
	return Array.isArray(config["other.shortcuts.items"]) ? config["other.shortcuts.items"] : [];
});

const enabledCount = computed(() => items.value.filter((item) => item.enabled).length);

const dialog = ref<"presets" | { item?: KeyboardShortcutItem; autoRecord: boolean } | null>(null);
const editor = computed(() => (dialog.value === "presets" ? null : dialog.value));
const { message: feedbackMessage, show: showFeedback } = useFeedback(2600);
const confirmClearAll = ref(false);

let clearConfirmTimer: ReturnType<typeof setTimeout> | undefined;

const duplicateKeys = computed(() => {
	const counts = new Map<string, number>();
	for (const item of items.value) {
		if (!item.enabled) continue;
		counts.set(item.key, (counts.get(item.key) ?? 0) + 1);
	}
	return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
});

const saving = ref(false);
const saveError = ref("");
watch(dialog, () => (saveError.value = ""));
async function updateItems(nextItems: KeyboardShortcutItem[]) {
	if (saving.value) return false;
	saving.value = true;
	saveError.value = "";
	try {
		await saveSettings({ "other.shortcuts.items": nextItems.map((item) => ({ ...item })) });
		return true;
	} catch (error) {
		saveError.value = t(saveErrorKey(error));
		if (!dialog.value) showFeedback(saveError.value);
		return false;
	} finally {
		saving.value = false;
	}
}

function findConflictAction(key: string) {
	return items.value.find((item) => item.key === key && item.id !== editor.value?.item?.id)?.action ?? null;
}

async function handleModalSave(payload: ShortcutDraft) {
	const target = editor.value?.item;
	const next = target
		? items.value.map((item) => (item.id === target.id ? { id: item.id, enabled: item.enabled, ...payload } : item))
		: [...items.value, { id: createShortcutId(), enabled: true, ...payload }];
	if (await updateItems(next)) dialog.value = null;
}

async function handleModalDelete() {
	const target = editor.value?.item;
	if (target && (await removeItem(target.id))) dialog.value = null;
}

function toggleItemEnabled(id: string) {
	updateItems(items.value.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)));
}

function removeItem(id: string) {
	return updateItems(items.value.filter((item) => item.id !== id));
}

async function applyPreset(preset: ShortcutPreset) {
	const existingKeys = new Set(items.value.map((item) => item.key));
	const toAdd: KeyboardShortcutItem[] = [];
	for (const entry of preset.items) {
		if (existingKeys.has(entry.key)) continue;
		existingKeys.add(entry.key);
		toAdd.push({ id: createShortcutId(), enabled: true, ...entry });
	}

	if (toAdd.length) {
		if (!(await updateItems([...items.value, ...toAdd]))) return;
		showFeedback(t("other.shortcuts.preset.applied", { count: toAdd.length }));
	} else {
		showFeedback(t("other.shortcuts.preset.alreadyAdded"));
	}
	dialog.value = null;
}

function handleClearAll() {
	clearTimeout(clearConfirmTimer);
	if (!confirmClearAll.value) {
		confirmClearAll.value = true;
		clearConfirmTimer = setTimeout(() => (confirmClearAll.value = false), 3000);
		return;
	}
	confirmClearAll.value = false;
	dialog.value = null;
	updateItems([]);
}

function formatCompactKey(key: string) {
	return formatShortcutParts(key)
		.map((part) => (part === "Shift" ? "⇧" : part))
		.join("");
}

function formatParamBadge(action: ShortcutAction, rawValue?: number | string) {
	const param = SHORTCUT_ACTION_MAP[action]?.param;
	if (!param) return "";

	const value = rawValue ?? param.defaultValue;
	if (param.kind === "quality") {
		if (value === "auto") return t("other.shortcuts.param.qualityAuto");
		return shortcutQualities.find((option) => option.value === value)?.label ?? String(value);
	}
	if (value === "buttons" && param.kind === "speedStep") return t("other.shortcuts.param.followSpeedButtonsShort");
	const label = value + shortcutUnits[param.kind];
	if (action === "speed.down" || action === "playback.seekBackward" || action === "audio.volumeDown") return "-" + label;
	if (action === "speed.up" || action === "playback.seekForward" || action === "audio.volumeUp") return "+" + label;
	return label;
}

watch(
	() => config["other.shortcuts.enable"],
	(enabled) => {
		if (!enabled) {
			confirmClearAll.value = false;
			dialog.value = null;
		}
	},
);

onDeactivated(() => {
	dialog.value = null;
});

onBeforeUnmount(() => clearTimeout(clearConfirmTimer));
</script>

<style lang="scss" scoped>
.shortcuts-workspace {
	.toolbar {
		button.preset {
			background: var(--settings-bg);
		}
	}
	.list {
		tbody {
			tr {
				&.conflict {
					background: var(--settings-danger-soft);
					td small {
						color: var(--settings-danger);
					}
					kbd {
						color: var(--settings-danger);
						border-color: color-mix(in srgb, var(--settings-danger) 40%, var(--settings-danger-soft));
					}
				}
			}
			.action {
				gap: 8px;
				svg {
					@container (max-width: 420px) {
						display: none;
					}
					color: var(--settings-accent-ink);
					width: 18px;
					height: 18px;
				}
				small {
					flex: none;
					white-space: nowrap;
					background: var(--settings-badge-bg);
					color: var(--settings-badge);
					padding: 2px 5px;
					border-radius: 5px;
					font-size: 11px;
				}
			}
			button.keys {
				flex-wrap: wrap;
				padding: 4px;
				gap: 4px;
				max-width: 100%;
				span {
					color: var(--settings-muted);
					font-size: 11px;
				}
			}
		}
		kbd {
			display: inline-grid;
			place-items: center;
			min-width: 25px;
			min-height: 23px;
			padding: 2px 6px;
			box-shadow: 0 2px var(--settings-border);
			border-radius: 6px;
			font:
				600 12px ui-monospace,
				Consolas,
				monospace;
		}
		.empty {
			min-height: 100%;
			display: flex;
			align-items: center;
			justify-content: center;
			flex-direction: column;
			text-align: center;
			padding: 18px;
			kbd {
				margin: 0 4px 20px;
				width: 34px;
				height: 32px;
				font-size: 15px;
				color: var(--settings-accent-ink);
			}
			strong {
				font-size: 15px;
			}
			p {
				margin: 6px 0 16px;
				color: var(--settings-muted);
			}
			button {
				background: var(--settings-accent-soft);
				color: var(--settings-accent-ink);
				&:hover:not(:disabled) {
					background: var(--settings-accent-ink);
					color: var(--settings-surface);
				}
			}
		}
	}
	.bottom {
		justify-content: space-between;
		@media (max-width: 620px) {
			flex-wrap: wrap;
		}
		min-height: 50px;
		color: var(--settings-muted);
		font-size: 12px;
		line-height: 1.5;
		button.clear {
			flex: none;
			background: var(--settings-bg);
			&:hover:not(:disabled),
			&.confirming {
				background: var(--settings-danger-soft);
				color: var(--settings-danger);
			}
		}
	}
}
.presets {
	width: min(92vw, 560px);
	.preset-modal-list {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;

		.preset-modal-card {
			width: 100%;
			padding: 10px 11px;
			border: 1px solid var(--settings-divider);
			border-radius: 10px;
			background: var(--settings-subtle);
			text-align: start;
			font: inherit;
			cursor: pointer;
			transition:
				border-color 0.15s,
				background-color 0.15s,
				box-shadow 0.15s,
				transform 0.12s;

			&:hover {
				border-color: var(--settings-accent-hover);
				background: var(--settings-surface);
				box-shadow: 0 4px 14px color-mix(in srgb, var(--settings-accent) 22%, transparent);
				transform: translateY(-1px);

				.preset-card-add {
					background: var(--settings-accent-ink);
					color: var(--settings-surface);
				}
			}

			.preset-card-head {
				display: flex;
				align-items: center;
				justify-content: space-between;
				margin-bottom: 8px;

				.preset-card-name {
					color: var(--settings-text);
					font-size: 12.5px;
					font-weight: 650;
				}

				.preset-card-add {
					display: inline-grid;
					place-items: center;
					width: 22px;
					height: 22px;
					border-radius: 6px;
					background: var(--settings-accent-soft);
					color: var(--settings-accent-ink);
					font-size: 15px;
					font-weight: 700;
					line-height: 1;
					transition:
						background-color 0.14s,
						color 0.14s;
				}
			}

			.preset-card-rows {
				display: grid;
				grid-template-columns: repeat(2, minmax(0, 1fr));
				gap: 6px;

				.preset-preview-item {
					display: flex;
					align-items: center;
					gap: 5px;
					min-width: 0;
					padding: 4px 6px;
					border-radius: 7px;
					background: var(--settings-surface);
					border: 1px solid var(--settings-divider);

					kbd {
						min-width: 20px;
						height: 20px;
						padding: 0 5px;
						border-radius: 5px;
						box-shadow: 0 1.5px 0 var(--settings-border);
						font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
						font-size: 10.5px;
						font-weight: 650;
						flex: 0 0 auto;
					}

					.preview-action {
						flex: 1 1 0;
						min-width: 0;
						color: var(--settings-muted);
						font-size: 11px;
						line-height: 1.35;
						overflow-wrap: anywhere;
					}

					.preview-param {
						flex: 0 0 auto;
						color: var(--settings-accent-pressed);
						font-size: 10px;
						font-weight: 650;
						font-variant-numeric: tabular-nums;
					}
				}
			}
		}
	}
}
</style>
