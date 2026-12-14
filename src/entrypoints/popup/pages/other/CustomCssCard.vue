<template>
	<div id="other-custom-css" class="workspace css-workspace">
		<div class="toolbar">
			<SettingSwitch
				v-model="config['other.customCss.enable']"
				label-key="other.customCss.checkbox.enable"
				help="other-custom-css-inject"
			/>
			<label class="form-item"><input type="checkbox" v-model="config['other.customCss.music']" />YouTube Music</label>
			<kbd>{{ saveShortcut }}</kbd>
			<button
				type="button"
				class="save primary"
				:disabled="draft === null || draft.code === saving?.code"
				@mousedown.prevent
				@click="saveCustomCss"
			>
				{{ $t("other.shortcuts.button.save") }}
			</button>
		</div>
		<pre
			ref="customCssEditor"
			class="custom-css-editor language-css"
			role="textbox"
			:aria-label="$t('other.customCss.title')"
			aria-multiline="true"
			:data-placeholder="customCssPlaceholder"
			@input="customCssJar && updateDraft(customCssJar.toString())"
			@keydown.ctrl.s.prevent="saveCustomCss"
			@keydown.meta.s.prevent="saveCustomCss"
			@blur="autoSave"
		></pre>
		<p class="bottom" v-if="conflict || draft?.failed" role="alert">
			{{ $t(conflict ? "other.customCss.conflict" : "other.customCss.failed") }}
			<button type="button" :disabled="!!saving" @click="discard">{{ $t("other.customCss.discard") }}</button>
		</p>
		<p class="bottom" v-else>{{ $t("other.customCss.tips.inject") }}</p>
	</div>
</template>

<script lang="ts">
import { shallowRef } from "vue";

// Preserve a failed save when navigating away and back in this popup.
type CssDraft = { code: string; base: string; failed?: boolean };
const draft = shallowRef<CssDraft | null>(null);
const saving = shallowRef<CssDraft | null>(null);
</script>
<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import { computed, inject, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { CodeJar } from "codejar";
import Prism from "prismjs/components/prism-core";
import "prismjs/components/prism-css";
import useConfigStore, { saveErrorKey, saveSettings } from "../../util/config";
import { toastKey } from "../../util/feedback";
import { useScrollPosition } from "../../util/navigation";

const saveShortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘S" : "Ctrl + S";
const config = useConfigStore();
const { tm, t } = useI18n();
const toast = inject(toastKey)!;
const customCssEditor = ref<HTMLElement | null>(null);
const restoreScroll = useScrollPosition(customCssEditor, () => "other.customCss.editor");
const customCssPlaceholder = computed(() => {
	const message = tm("other.customCss.placeholder");
	return typeof message === "string" ? message : "";
});
let customCssJar: CodeJar | null = null;
const conflict = computed(
	() => draft.value && draft.value.base !== config["other.customCss.value"] && draft.value.code !== config["other.customCss.value"],
);

function updateDraft(code: string) {
	if (draft.value?.code === code) return;
	const current = config["other.customCss.value"];
	draft.value = !saving.value && code === current ? null : { code, base: draft.value?.base ?? current };
}
function discard() {
	draft.value = null;
	customCssJar?.updateCode(config["other.customCss.value"], false);
}
function autoSave() {
	if (!conflict.value && !draft.value?.failed) void saveCustomCss();
}

watch(
	() => config["other.customCss.value"],
	(value) => {
		if (!saving.value && value === draft.value?.code) draft.value = null;
		if (draft.value === null && customCssJar && customCssJar.toString() !== value) customCssJar.updateCode(value, false);
	},
);

onMounted(() => {
	if (!customCssEditor.value) return;
	customCssJar = CodeJar(
		customCssEditor.value,
		(editor) => {
			const code = editor.textContent || "";
			editor.innerHTML = code ? Prism.highlight(code, Prism.languages.css, "css") : "";
		},
		{ tab: "\t", catchTab: true, spellcheck: false, addClosing: false },
	);
	customCssJar.onUpdate(updateDraft);
	customCssJar.updateCode(draft.value?.code ?? config["other.customCss.value"], false);
	restoreScroll();
	window.addEventListener("pagehide", autoSave);
});

onDeactivated(autoSave);
onBeforeUnmount(() => {
	window.removeEventListener("pagehide", autoSave);
	autoSave();
	customCssJar?.destroy();
});

async function saveCustomCss() {
	if (!draft.value || saving.value?.code === draft.value.code) return;
	const request = draft.value;
	saving.value = request;
	try {
		await saveSettings({ "other.customCss.value": request.code });
		if (saving.value === request && draft.value) {
			draft.value = draft.value.code === request.code ? null : { ...draft.value, base: request.code };
		}
	} catch (error) {
		if (saving.value === request) {
			if (draft.value === request) draft.value = { ...request, failed: true };
			toast(t(saveErrorKey(error)));
		}
	} finally {
		if (saving.value === request) saving.value = null;
	}
}
</script>

<style lang="scss" scoped>
.css-workspace {
	.toolbar {
		border-bottom: 1px solid var(--settings-divider);

		kbd {
			color: var(--settings-muted);
			font:
				12px ui-monospace,
				Consolas,
				monospace;
			white-space: nowrap;
			direction: ltr;
			@media (max-width: 620px) {
				margin-inline-end: auto;
			}
		}
		.save {
			padding-inline: 12px;
		}
	}
	p {
		margin: 0;

		padding: 14px 16px;
		color: var(--settings-muted);
		font-size: 12px;
		line-height: 1.5;
		button {
			margin-inline-start: 6px;
			color: var(--settings-accent-ink);
			background: transparent;
			border: none;
			cursor: pointer;
			font: inherit;
		}
	}
	.custom-css-editor {
		background: var(--settings-surface);
		flex: 1;
		min-height: 96px;
		margin: 0;
		padding: 14px 16px;
		direction: ltr;
		text-align: left;
		font:
			14px/1.6 ui-monospace,
			SFMono-Regular,
			Consolas,
			"Liberation Mono",
			monospace;
		tab-size: 4;
		overflow: auto;
		color: var(--settings-text);
		caret-color: var(--settings-accent-ink);
		user-select: text;
		&:empty::before {
			content: attr(data-placeholder);
			color: var(--settings-muted);
			pointer-events: none;
		}
		& :deep(.token) {
			user-select: text;
		}
		& :deep(.token.comment) {
			color: var(--settings-muted);
		}

		& :deep(.token.selector) {
			color: var(--settings-accent-ink);
		}

		& :deep(.token.property) {
			color: var(--settings-info);
		}

		& :deep(.token.function),
		& :deep(.token.url) {
			color: var(--settings-success);
		}

		& :deep(.token.important),
		& :deep(.token.atrule),
		& :deep(.token.keyword) {
			color: var(--settings-danger);
		}

		& :deep(.token.punctuation) {
			color: var(--settings-text);
		}
	}
}
</style>
