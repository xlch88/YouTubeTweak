<template>
	<Modal
		:open="open"
		:busy="busy"
		class="shortcut-dialog editor"
		:class="{ picking: view === 'picker' }"
		:title="title"
		:back="view === 'picker' ? $t('other.shortcuts.editor.back') : undefined"
		@back="view = 'main'"
		@close="handleBackdropClick"
	>
		<template v-if="view === 'main'">
			<div class="sc-modal-body" :inert="busy">
				<p v-if="error" role="alert">{{ error }}</p>
				<div class="field-section">
					<span class="field-label">{{ $t("other.shortcuts.editor.keyLabel") }}</span>
					<div class="capture-stage" :class="{ recording: isRecording, filled: !!draft.key }">
						<button ref="recorderButton" type="button" class="capture-surface" @click="toggleRecording">
							<template v-if="isRecording">
								<span class="pulse-ring"></span>
								<span class="capture-live-text">{{ $t("other.shortcuts.editor.pressKey") }}</span>
							</template>
							<template v-else-if="draftKeyParts.length">
								<span class="keycaps keycap-pop" dir="ltr" :key="draft.key">
									<template v-for="(part, index) in draftKeyParts" :key="`${part}-${index}`">
										<span v-if="index > 0" class="keycap-sep">+</span>
										<kbd>{{ part }}</kbd>
									</template>
								</span>
							</template>
							<template v-else>
								<span class="ghost-keycap">?</span>
								<span class="capture-idle-text">{{ $t("other.shortcuts.editor.clickToRecord") }}</span>
							</template>
						</button>
						<button
							v-if="draft.key && !isRecording"
							type="button"
							class="capture-clear"
							:title="$t('other.shortcuts.editor.clearKey')"
							:aria-label="$t('other.shortcuts.editor.clearKey')"
							@click="clearDraftKey"
						>
							×
						</button>
					</div>

					<div v-if="conflictAction" class="notice-strip is-conflict">
						{{
							$t("other.shortcuts.notice.duplicate", {
								action: $t(`other.shortcuts.actions.${conflictAction}`),
							})
						}}
					</div>
					<div v-if="nativeKeyName" class="notice-strip is-native">
						{{
							$t("other.shortcuts.notice.nativeOverlap", {
								native: $t(`other.shortcuts.native.${nativeKeyName}`),
							})
						}}
					</div>
				</div>

				<div class="field-section">
					<span class="field-label">{{ $t("other.shortcuts.editor.actionLabel") }}</span>
					<button type="button" class="action-trigger" @click="openPickerView">
						<span class="action-trigger-icon" aria-hidden="true">
							<svg viewBox="0 0 16 16" fill="none">
								<path :d="SHORTCUT_ACTION_ICONS[draft.action]" />
							</svg>
						</span>
						<span class="action-trigger-meta">
							<span class="action-trigger-group">{{ $t(`other.shortcuts.groups.${draftActionGroup}`) }}</span>
							<span class="action-trigger-text">{{ $t(`other.shortcuts.actions.${draft.action}`) }}</span>
						</span>
						<span class="action-trigger-chevron" aria-hidden="true">›</span>
					</button>
				</div>

				<div v-if="activeParam" class="field-section">
					<div class="param-block">
						<div class="param-head">
							<span class="param-label">{{ $t(`other.shortcuts.param.${activeParam.kind}`) }}</span>
							<div v-if="activeParam.kind !== 'quality' && draft.value !== 'buttons'" class="unit-input" dir="ltr">
								<input
									type="number"
									:min="activeParam.min"
									:max="activeParam.max"
									:step="activeParam.step"
									v-model.number="draftNumericValue"
								/>
								<span>{{ paramUnit }}</span>
							</div>
						</div>

						<div v-if="activeParam.kind === 'quality'" class="quality-grid">
							<button
								v-for="option in shortcutQualities"
								:key="option.value"
								type="button"
								class="param-pill"
								:class="{ active: draft.value === option.value }"
								@click="draft.value = option.value"
							>
								{{ option.value === "auto" ? $t("other.shortcuts.param.qualityAuto") : option.label }}
							</button>
						</div>

						<div v-else class="param-pills">
							<button
								v-if="activeParam.kind === 'speedStep'"
								type="button"
								class="param-pill"
								:class="{ active: draft.value === 'buttons' }"
								@click="draft.value = 'buttons'"
							>
								{{ $t("other.shortcuts.param.followSpeedButtons") }}
							</button>
							<button
								v-for="preset in activeParam.presets"
								:key="preset"
								dir="ltr"
								type="button"
								class="param-pill"
								:class="{ active: draft.value !== 'buttons' && Number(draft.value) === preset }"
								@click="draft.value = preset"
							>
								{{ preset }}{{ paramUnit }}
							</button>
						</div>
					</div>
				</div>
			</div>
		</template>

		<!-- Full-height action picker view -->
		<template v-else>
			<div class="picker-toolbar">
				<input
					class="picker-search"
					type="search"
					ref="searchInput"
					v-model="actionSearch"
					:placeholder="$t('other.shortcuts.editor.searchPlaceholder')"
					:aria-label="$t('other.shortcuts.editor.searchPlaceholder')"
				/>

				<div class="picker-tabs">
					<button
						type="button"
						class="picker-tab"
						:class="{ active: activeGroupFilter === 'all' }"
						@click="activeGroupFilter = 'all'"
					>
						{{ $t("other.shortcuts.groups.all") }}
					</button>
					<button
						v-for="groupId in SHORTCUT_GROUP_ORDER"
						:key="groupId"
						type="button"
						class="picker-tab"
						:class="{ active: activeGroupFilter === groupId }"
						@click="activeGroupFilter = groupId"
					>
						{{ $t(`other.shortcuts.groups.${groupId}`) }}
					</button>
				</div>
			</div>

			<div class="picker-list">
				<template v-if="groupedFilteredActions.length">
					<div v-for="group in groupedFilteredActions" :key="group.id" class="picker-group">
						<div v-if="activeGroupFilter === 'all'" class="picker-group-header">
							<span>{{ $t(`other.shortcuts.groups.${group.id}`) }}</span>
							<span class="group-count">{{ group.actions.length }}</span>
						</div>
						<div class="picker-group-items">
							<button
								v-for="option in group.actions"
								:key="option.id"
								type="button"
								class="picker-option"
								:class="{ selected: draft.action === option.id }"
								@click="selectDraftAction(option.id)"
							>
								<svg class="option-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
									<path :d="SHORTCUT_ACTION_ICONS[option.id]" />
								</svg>
								<span class="option-label">{{ $t(`other.shortcuts.actions.${option.id}`) }}</span>
								<span v-if="option.param" class="option-tag">{{ paramTags[option.param.kind] }}</span>
								<span v-if="draft.action === option.id" class="option-check" aria-hidden="true">✓</span>
							</button>
						</div>
					</div>
				</template>
				<div v-else class="picker-empty">{{ $t("other.shortcuts.editor.noMatch") }}</div>
			</div>
		</template>
		<template v-if="view === 'main'" #actions>
			<button v-if="item" :disabled="busy" type="button" class="action delete" @click="emit('delete')">
				{{ $t("other.shortcuts.editor.delete") }}
			</button>
			<button type="button" :disabled="busy" class="action" @click="emit('close')">{{ $t("other.shortcuts.button.cancel") }}</button>
			<button type="button" class="action primary" :disabled="busy || !draft.key" @click="handleSubmit">
				{{ $t(item ? "other.shortcuts.button.save" : "other.shortcuts.button.confirmAdd") }}
			</button>
		</template></Modal
	>
</template>

<script setup lang="ts">
import Modal from "../Modal.vue";
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { shortcutQualities, shortcutUnits, type ShortcutDraft } from "../../util/shortcutDisplay";
import { SHORTCUT_ACTION_ICONS } from "../../util/shortcutIcons";
import {
	SHORTCUT_ACTION_DEFINITIONS,
	SHORTCUT_ACTION_MAP,
	SHORTCUT_GROUP_ORDER,
	YOUTUBE_NATIVE_SHORTCUTS,
	captureShortcutFromEvent,
	formatShortcutParts,
	getDefaultShortcutValue,
	normalizeShortcutValue,
	type ShortcutAction,
	type KeyboardShortcutItem,
	type ShortcutGroupId,
} from "@/util/shortcuts";

const props = defineProps<{
	open: boolean;
	busy?: boolean;
	error?: string;
	item?: KeyboardShortcutItem;
	autoRecord?: boolean;
	findConflictAction: (key: string) => ShortcutAction | null;
}>();

const emit = defineEmits<{
	save: [payload: ShortcutDraft];
	delete: [];
	close: [];
}>();

const { t } = useI18n();

const view = ref<"main" | "picker">("main");
const title = computed(() => {
	if (view.value === "picker") return t("other.shortcuts.editor.selectActionTitle");
	return t(props.item ? "other.shortcuts.editor.editTitle" : "other.shortcuts.editor.addTitle");
});
const isRecording = ref(false);
const actionSearch = ref("");
const activeGroupFilter = ref<"all" | ShortcutGroupId>("all");
const recorderButton = ref<HTMLButtonElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);

const draft = reactive<ShortcutDraft>({
	key: "",
	action: "speed.toggle",
	value: getDefaultShortcutValue("speed.toggle"),
});

const activeParam = computed(() => SHORTCUT_ACTION_MAP[draft.action]?.param);
const draftActionGroup = computed(() => SHORTCUT_ACTION_MAP[draft.action]?.group ?? "speed");
const draftKeyParts = computed(() => formatShortcutParts(draft.key));
const conflictAction = computed(() => (draft.key ? props.findConflictAction(draft.key) : null));
const nativeKeyName = computed(() => (draft.key ? YOUTUBE_NATIVE_SHORTCUTS[draft.key] || "" : ""));

const groupedFilteredActions = computed(() => {
	const keyword = actionSearch.value.trim().toLowerCase();
	return SHORTCUT_GROUP_ORDER.filter((groupId) => activeGroupFilter.value === "all" || activeGroupFilter.value === groupId)
		.map((groupId) => ({
			id: groupId,
			actions: SHORTCUT_ACTION_DEFINITIONS.filter((def) => {
				if (def.group !== groupId) return false;
				if (!keyword) return true;
				const label = t(`other.shortcuts.actions.${def.id}`).toLowerCase();
				const groupLabel = t(`other.shortcuts.groups.${def.group}`).toLowerCase();
				return label.includes(keyword) || groupLabel.includes(keyword) || def.id.toLowerCase().includes(keyword);
			}),
		}))
		.filter((group) => group.actions.length > 0);
});

const draftNumericValue = computed<number | string>({
	get() {
		if (typeof draft.value === "number" || draft.value === "") return draft.value;
		return Number(activeParam.value?.defaultValue ?? 1);
	},
	set(nextValue) {
		if (nextValue === "") {
			draft.value = "";
			return;
		}
		if (typeof nextValue === "number" && Number.isFinite(nextValue)) {
			draft.value = nextValue;
		}
	},
});

const paramUnit = computed(() => (activeParam.value ? shortcutUnits[activeParam.value.kind] : ""));
const paramTags = { ...shortcutUnits, speedStep: "±×", quality: "HD" };

function stopRecording() {
	if (!isRecording.value) return;
	isRecording.value = false;
	window.removeEventListener("keydown", handleRecordKeyDown, true);
	window.removeEventListener("pointerdown", handleRecordPointerDown, true);
}

function startRecording() {
	if (isRecording.value || view.value !== "main") return;
	isRecording.value = true;
	window.addEventListener("keydown", handleRecordKeyDown, true);
	window.addEventListener("pointerdown", handleRecordPointerDown, true);
}

function toggleRecording() {
	if (isRecording.value) stopRecording();
	else startRecording();
}

function handleRecordKeyDown(event: KeyboardEvent) {
	event.preventDefault();
	event.stopPropagation();

	if (event.code === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
		stopRecording();
		return;
	}

	const captured = captureShortcutFromEvent(event);
	if (!captured) return;
	draft.key = captured;
	stopRecording();
}

function handleRecordPointerDown(event: PointerEvent) {
	if (event.target instanceof HTMLDialogElement) return;
	if (recorderButton.value && event.target instanceof Node && recorderButton.value.contains(event.target)) return;
	stopRecording();
}

function handleBackdropClick() {
	if (isRecording.value) {
		stopRecording();
		return;
	}
	emit("close");
}

function clearDraftKey() {
	draft.key = "";
	stopRecording();
}

async function openPickerView() {
	stopRecording();
	actionSearch.value = "";
	activeGroupFilter.value = "all";
	view.value = "picker";
	await nextTick();
	searchInput.value?.focus();
}

function selectDraftAction(action: ShortcutAction) {
	if (draft.action !== action) {
		draft.action = action;
		draft.value = getDefaultShortcutValue(action);
	}
	view.value = "main";
}

function handleSubmit() {
	if (!draft.key) return;
	stopRecording();
	const value = normalizeShortcutValue(draft.action, draft.value);
	emit("save", {
		key: draft.key,
		action: draft.action,
		...(value !== undefined ? { value } : {}),
	});
}

watch(
	() => props.open,
	async (isOpen) => {
		if (!isOpen) {
			stopRecording();
			return;
		}

		view.value = "main";
		draft.key = props.item?.key ?? "";
		draft.action = props.item?.action ?? "speed.toggle";
		draft.value = props.item?.value ?? getDefaultShortcutValue(draft.action);

		await nextTick();
		recorderButton.value?.focus();
		if (props.autoRecord) startRecording();
	},
);

onBeforeUnmount(stopRecording);
</script>

<style lang="scss" scoped>
.editor {
	width: min(calc(100vw - 24px), 836px);
	.action-trigger-icon svg,
	.option-icon {
		stroke: currentColor;
		stroke-width: 1.45;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.action.delete {
		margin-inline-end: auto;
		color: var(--settings-danger);
		background: var(--settings-danger-soft);
	}
	&.picking {
		--modal-height: 464px;
	}
	.sc-modal-body {
		flex: 1 1 auto;
		overflow-y: auto;
		padding: 14px;
		display: flex;
		flex-direction: column;
		gap: 14px;

		.field-section {
			display: flex;
			flex-direction: column;
			gap: 6px;

			.field-label {
				color: var(--settings-muted);
				font-size: 11.5px;
				font-weight: 600;
			}
		}
	}

	.capture-stage {
		position: relative;
		border: 1.5px dashed var(--settings-border);
		border-radius: 11px;
		background: radial-gradient(circle at 50% 0%, var(--settings-surface) 0%, var(--settings-subtle) 100%);
		transition:
			border-color 0.16s,
			box-shadow 0.16s,
			background 0.16s;

		&:hover {
			border-color: var(--settings-accent);
		}

		&.filled {
			border-style: solid;
			border-color: var(--settings-divider);
		}

		&.recording {
			border-style: solid;
			border-color: var(--settings-accent-ink);
			background: radial-gradient(circle at 50% 0%, var(--settings-surface) 0%, var(--settings-accent-soft) 100%);
			box-shadow: 0 0 0 3px color-mix(in srgb, var(--settings-accent) 22%, transparent);
		}

		.capture-surface {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 8px;
			width: 100%;
			min-height: 62px;
			padding: 10px 36px;
			border: 0;
			background: transparent;
			font: inherit;
			cursor: pointer;
			outline: 0;

			.ghost-keycap {
				display: inline-flex;
				align-items: center;
				justify-content: center;
				width: 24px;
				height: 24px;
				border: 1px dashed var(--settings-border);
				border-radius: 6px;
				color: var(--settings-muted);
				font-size: 12px;
				font-weight: 600;
			}

			.capture-idle-text {
				color: var(--settings-muted);
				font-size: 12.5px;
			}

			.pulse-ring {
				width: 8px;
				height: 8px;
				border-radius: 50%;
				background: var(--settings-accent-ink);
				animation: sc-pulse 1.2s ease-out infinite;
			}

			.capture-live-text {
				color: var(--settings-accent-pressed);
				font-size: 12.5px;
				font-weight: 600;
			}
		}

		.capture-clear {
			position: absolute;
			top: 50%;
			inset-inline-end: 9px;
			transform: translateY(-50%);
			display: inline-grid;
			place-items: center;
			width: 24px;
			height: 24px;
			padding: 0;
			border: 0;
			border-radius: 6px;
			background: transparent;
			color: var(--settings-muted);
			font-size: 16px;
			line-height: 1;
			cursor: pointer;

			&:hover {
				background: var(--settings-danger-soft);
				color: var(--settings-danger);
			}
		}
	}

	.keycaps {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;

		kbd {
			min-width: 34px;
			height: 32px;
			padding: 0 10px;
			border-radius: 8px;
			box-shadow:
				0 2.5px 0 var(--settings-border),
				inset 0 1px 0 var(--settings-surface);
			font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
			font-size: 13px;
			font-weight: 700;
			line-height: 1;
		}

		.keycap-sep {
			color: var(--settings-muted);
			font-size: 11px;
			font-weight: 700;
		}
	}

	.keycap-pop {
		animation: sc-pop 0.18s cubic-bezier(0.22, 1.4, 0.36, 1);
	}

	.notice-strip {
		padding: 7px 10px;
		border-inline-start: 3px solid transparent;
		border-radius: 7px;
		font-size: 11.5px;
		line-height: 1.45;

		&.is-conflict {
			border-inline-start-color: var(--settings-danger);
			background: var(--settings-danger-soft);
			color: var(--settings-danger);
		}

		&.is-native {
			border-inline-start-color: var(--settings-warning);
			background: var(--settings-warning-soft);
			color: var(--settings-warning);
		}
	}

	.action-trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		padding: 9px 12px;
		border: 1px solid var(--settings-divider);
		border-radius: 10px;
		background: var(--settings-surface);
		box-shadow: 0 1px 3px var(--settings-shadow-soft);
		color: var(--settings-text);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition:
			border-color 0.15s,
			background-color 0.15s,
			box-shadow 0.15s;

		&:hover {
			border-color: var(--settings-accent-hover);
			background: var(--settings-surface);
			box-shadow: 0 3px 10px color-mix(in srgb, var(--settings-accent) 15%, transparent);

			.action-trigger-icon {
				background: var(--settings-accent-soft);
				color: var(--settings-accent-ink);
			}

			.action-trigger-chevron {
				color: var(--settings-accent-ink);
				transform: translateX(2px);
				&:dir(rtl) {
					transform: translateX(-2px);
				}
			}
		}

		.action-trigger-icon {
			display: inline-grid;
			place-items: center;
			width: 30px;
			height: 30px;
			border-radius: 8px;
			background: var(--settings-bg);
			color: var(--settings-text);
			flex: 0 0 auto;
			transition:
				background-color 0.15s,
				color 0.15s;

			svg {
				width: 15px;
				height: 15px;
			}
		}

		.action-trigger-meta {
			display: flex;
			flex-direction: column;
			gap: 2px;
			min-width: 0;
			flex: 1 1 0;

			.action-trigger-group {
				color: var(--settings-muted);
				font-size: 10.5px;
				font-weight: 600;
				letter-spacing: 0.02em;
			}

			.action-trigger-text {
				color: var(--settings-text);
				font-size: 13px;
				font-weight: 600;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
		}

		.action-trigger-chevron {
			flex: 0 0 auto;
			color: var(--settings-muted);
			font-size: 18px;
			line-height: 1;
			transition:
				color 0.15s,
				transform 0.15s;
		}
	}

	.param-block {
		padding: 11px 12px;
		border: 1px solid var(--settings-divider);
		border-radius: 10px;
		background: var(--settings-bg);

		.param-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 8px;
			margin-bottom: 9px;

			.param-label {
				color: var(--settings-muted);
				font-size: 12px;
				font-weight: 600;
			}

			.unit-input {
				display: inline-flex;
				align-items: center;
				height: 28px;
				padding: 0 9px 0 2px;
				border: 1px solid var(--settings-border);
				border-radius: 7px;
				background: var(--settings-surface);
				transition:
					border-color 0.14s,
					box-shadow 0.14s;

				&:focus-within {
					border-color: var(--settings-accent-ink);
					box-shadow: 0 0 0 2px color-mix(in srgb, var(--settings-accent) 22%, transparent);
				}

				input {
					width: 64px;
					min-height: 0;
					height: 26px;
					padding: 0 4px 0 6px;
					border: 0 !important;
					background: transparent;
					box-shadow: none !important;
					color: var(--settings-text);
					font-size: 12.5px;
					font-weight: 600;
					font-variant-numeric: tabular-nums;
					text-align: right;
				}

				span {
					color: var(--settings-muted);
					font-size: 11.5px;
					font-weight: 600;
				}
			}
		}

		.param-pills,
		.quality-grid {
			display: flex;
			flex-wrap: wrap;
			gap: 6px;
		}

		.param-pill {
			padding: 5px 10px;
			border: 1px solid var(--settings-border);
			border-radius: 8px;
			background: var(--settings-surface);
			color: var(--settings-muted);
			font: inherit;
			font-size: 11.5px;
			font-weight: 550;
			font-variant-numeric: tabular-nums;
			cursor: pointer;
			transition:
				border-color 0.14s,
				background-color 0.14s,
				color 0.14s;

			&:hover {
				border-color: var(--settings-accent-hover);
				color: var(--settings-accent-pressed);
			}

			&.active {
				border-color: var(--settings-accent-ink);
				background: var(--settings-accent-ink);
				color: var(--settings-surface);
			}
		}
	}

	.picker-toolbar {
		flex: 0 0 auto;
		border-bottom: 1px solid var(--settings-divider);
		background: var(--settings-surface);

		.picker-search {
			margin: 10px 12px 0;
			width: calc(100% - 24px);
		}

		.picker-tabs {
			display: flex;
			align-items: center;
			flex-wrap: wrap;
			gap: 3px;
			padding: 8px 12px;

			.picker-tab {
				flex: 0 0 auto;
				padding: 4px 8px;
				border: 0;
				border-radius: 6px;
				background: transparent;
				color: var(--settings-muted);
				font: inherit;
				font-size: 11.5px;
				font-weight: 500;
				cursor: pointer;
				transition:
					background-color 0.14s,
					color 0.14s;

				&:hover {
					background: var(--settings-bg);
					color: var(--settings-text);
				}

				&.active {
					background: var(--settings-accent-soft);
					color: var(--settings-accent-pressed);
					font-weight: 650;
				}
			}
		}
	}

	.picker-list {
		flex: 1 1 0;
		overflow-y: auto;
		padding: 0 8px 10px;
		background: var(--settings-surface);

		.picker-group {
			& + .picker-group {
				margin-top: 6px;
			}

			.picker-group-header {
				position: sticky;
				top: 0;
				z-index: 1;
				display: flex;
				align-items: center;
				justify-content: space-between;
				margin: 0 -8px;
				padding: 7px 16px 5px;
				background: var(--settings-surface);
				backdrop-filter: blur(4px);
				color: var(--settings-muted);
				font-size: 11px;
				font-weight: 650;
				letter-spacing: 0.03em;

				.group-count {
					font-size: 10px;
					font-weight: 600;
					font-variant-numeric: tabular-nums;
					opacity: 0.75;
				}
			}

			.picker-group-items {
				display: flex;
				flex-direction: column;
				gap: 2px;
			}
		}

		.picker-option {
			position: relative;
			display: flex;
			align-items: center;
			gap: 8px;
			width: 100%;
			padding: 8px 10px;
			border: 0;
			border-radius: 8px;
			background: transparent;
			color: var(--settings-text);
			font: inherit;
			font-size: 12.5px;
			text-align: start;
			cursor: pointer;
			transition: background-color 0.12s;

			&:hover {
				background: var(--settings-bg);

				.option-icon {
					color: var(--settings-text);
				}
			}

			&.selected {
				background: var(--settings-accent-soft);
				color: var(--settings-accent-pressed);
				font-weight: 600;

				.option-icon {
					color: var(--settings-accent-ink);
				}

				&::before {
					content: "";
					position: absolute;
					inset-inline-start: 0;
					top: 7px;
					bottom: 7px;
					width: 3px;
					border-start-end-radius: 3px;
					border-end-end-radius: 3px;
					background: var(--settings-accent-ink);
				}
			}

			.option-icon {
				width: 14px;
				height: 14px;
				color: var(--settings-muted);
				flex: 0 0 auto;
				transition: color 0.12s;
			}

			.option-label {
				flex: 1 1 0;
				min-width: 0;
			}

			.option-tag {
				flex: 0 0 auto;
				padding: 1px 5px;
				border: 1px solid var(--settings-divider);
				border-radius: 4px;
				background: var(--settings-surface);
				color: var(--settings-muted);
				font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
				font-size: 10px;
				font-weight: 600;
			}

			.option-check {
				flex: 0 0 auto;
				color: var(--settings-accent-ink);
				font-size: 13px;
				font-weight: 700;
				line-height: 1;
			}
		}

		.picker-empty {
			padding: 32px 12px;
			text-align: center;
			color: var(--settings-muted);
			font-size: 12px;
		}
	}
}

@keyframes sc-pulse {
	0% {
		box-shadow: 0 0 0 0 color-mix(in srgb, var(--settings-accent) 45%, transparent);
	}
	70% {
		box-shadow: 0 0 0 8px transparent;
	}
	100% {
		box-shadow: 0 0 0 0 transparent;
	}
}

@keyframes sc-pop {
	0% {
		transform: scale(0.9);
	}
	100% {
		transform: scale(1);
	}
}
</style>
