<template>
	<section id="general-config">
		<div class="config">
			<button type="button" @click="showConfigModal('export')">
				<svg viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6" /></svg>{{ $t("general.config.button.exportConfig") }}
			</button>
			<button type="button" @click="showConfigModal('import')">
				<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6" /></svg>{{ $t("general.config.button.importConfig") }}
			</button>
			<button type="button" class="reset" @click="resetConfirmVisible = true">
				<svg viewBox="0 0 24 24"><path d="M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l3 2" /></svg
				>{{ $t("general.config.button.resetConfig") }}
			</button>
			<button type="button" class="reset" @click="requestExperimentReset">
				<svg viewBox="0 0 24 24"><path d="M9 3h6m-5 0v7l-6 9a1.3 1.3 0 0 0 1 2h14a1.3 1.3 0 0 0 1-2l-6-9V3M8 14h8" /></svg>
				{{ $t("other.experiments.recover") }}
			</button>
		</div>
		<Modal
			class="config-dialog"
			:open="!!configModalType"
			:title="$t(configModalType === 'import' ? 'general.config.button.importConfig' : 'general.config.button.exportConfig')"
			:busy="configModalBusy && configModalType === 'import'"
			@close="configModalType = configModalValue = ''"
		>
			<template #heading v-if="configModalType === 'import'">
				<input type="file" ref="fileInput" hidden accept=".json,application/json" @change="readConfigFile" />
				<button type="button" class="action" :disabled="configModalBusy" @click="fileInput?.click()">
					{{ $t("general.choose") }}
				</button>
			</template>
			<textarea
				dir="ltr"
				spellcheck="false"
				:readonly="configModalType === 'export' || configModalBusy"
				v-model="configModalValue"
				:aria-label="$t('general.manage')"
				:placeholder="$t(configModalType === 'import' ? 'general.config.modal.importTips' : 'general.config.modal.exportTips')"
			></textarea>
			<label v-if="configModalType === 'export'" class="config-memory-checkbox">
				<input type="checkbox" v-model="configModalExportMemory" @change="updateExportConfigValue" />
				<span>{{ $t("general.config.modal.exportMemory") }}</span><DocsHelpLink anchor="general-config-export" />
			</label>
			<label v-else-if="preview?.hasMemory" class="config-memory-checkbox">
				<input type="checkbox" :disabled="configModalBusy || retryLocal" v-model="configModalImportMemory" />
				<span>{{ $t("general.config.modal.importMemoryConfirm") }}</span><DocsHelpLink anchor="general-config-import" />
			</label>
			<div v-if="configModalError" role="alert">{{ configModalError }}</div>
			<div v-else-if="copyError" role="alert">{{ copyError }}</div>
			<div v-else-if="configModalType === 'import' && configModalValue.trim() && !preview" role="alert">
				{{ $t("general.config.alert.importError") }}
			</div>
			<template #actions>
				<span class="count" v-if="preview && !retryLocal" role="status">{{ $t("general.changes", { count: preview.count }) }}</span>
				<button
					type="button"
					class="action"
					:disabled="configModalBusy && configModalType === 'import'"
					@click="configModalType = configModalValue = ''"
				>
					{{ $t("general.config.button.cancel") }}
				</button>
				<button
					v-if="configModalType === 'export'"
					type="button"
					class="action"
					:disabled="configModalBusy || !!configModalError"
					@click="downloadText('ytt-settings-' + new Date().toISOString().slice(0, 10) + '.json', configModalValue)"
				>
					{{ $t("general.download") }}
				</button>
				<button
					type="button"
					class="action primary"
					:disabled="
						configModalBusy ||
						(configModalType === 'export' ? !!configModalError : !preview || (!preview.count && !configModalImportMemory))
					"
					@click="configModalSubmit"
				>
					{{
						$t(
							retryLocal
								? "other.experiments.retry"
								: configModalType === "import"
									? "general.config.button.submit"
									: "general.config.button.copy",
						)
					}}
				</button>
			</template>
		</Modal>
		<Confirm
			:open="!!resetTarget"
			danger
			:title="$t('other.experiments.recover')"
			@close="resetTarget = null"
			@confirm="resetExperiments"
			>{{ $t("other.experiments.confirmReset", { site: resetTarget?.origin }) }}</Confirm
		>
		<Confirm
			:open="resetConfirmVisible"
			danger
			:title="$t('general.config.button.resetConfig')"
			@close="resetConfirmVisible = false"
			@confirm="confirmResetConfig"
			>{{ $t("general.config.alert.resetConfig") }}</Confirm
		>
	</section>
</template>
<script setup lang="ts">
import Confirm from "../../components/Confirm.vue";
import Modal from "../../components/Modal.vue";
import { toastKey, copyText, downloadText, useFeedback } from "../../util/feedback";
import { experimentEdits, getActiveTab } from "../../util/popup";
import defaultConfig from "@/defaultConfig";
import { parseSettings } from "@/util/settings";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import { isMemoryReply, PartialImportError } from "@/memory";
import useConfigStore, { saveSettings, saveErrorKey } from "../../util/config";
import { useI18n } from "vue-i18n";
import { inject, ref, computed, watch } from "vue";

const setTab = inject("setTab") as (v: string) => void;
const { t } = useI18n();
const config = useConfigStore();
const toast = inject(toastKey)!;
const resetConfirmVisible = ref(false);
const resetTarget = ref<{ id: number; url: string; origin: string } | null>(null);

async function requestExperimentReset() {
	const tab = await getActiveTab().catch(() => undefined);
	if (!tab?.id || !tab.url || !/^https:\/\/(www|m)\.youtube\.com\//.test(tab.url)) return toast(t("other.experiments.error"));
	resetTarget.value = { id: tab.id, url: tab.url, origin: new URL(tab.url).origin };
}

async function resetExperiments() {
	if (!resetTarget.value) return;
	const { id, url, origin } = resetTarget.value;
	resetTarget.value = null;
	try {
		const result = await browser.tabs.sendMessage(id, { action: "resetExperimentFlags", origin });
		if (result !== true) throw new Error();
		experimentEdits.delete(origin);
		if ((await browser.tabs.get(id)).url === url) await browser.tabs.reload(id);
		toast(t("other.experiments.restored"));
	} catch {
		toast(t("other.experiments.error"));
	}
}

async function confirmResetConfig() {
	resetConfirmVisible.value = false;
	try {
		await saveSettings(defaultConfig);
		setTab("player");
	} catch (error) {
		toast(t(saveErrorKey(error)));
	}
}

const configModalType = ref("");
const configModalValue = ref("");
const configModalBusy = ref(false);
const { message: copyError, show: showError } = useFeedback(2200);
const configModalError = ref("");
const configModalExportMemory = ref(false);
const configModalImportMemory = ref(false);
const retryLocal = ref(false);
let exportConfigUpdateId = 0;
const MEMORY_CHUNK_KEY = "memoryChunk";
const LOCAL_MEMORY_CHUNK_KEY = "localMemoryChunk";

function isRecord(v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === "object" && !Array.isArray(v);
}

const fileInput = ref<HTMLInputElement>();
async function readConfigFile() {
	const input = fileInput.value;
	const file = input?.files?.[0];
	if (!file || !input) return;
	configModalBusy.value = true;
	configModalError.value = "";
	configModalValue.value = "";
	try {
		configModalValue.value = await file.text();
	} catch {
		configModalError.value = t("general.config.alert.importError");
	} finally {
		input.value = "";
		configModalBusy.value = false;
	}
}

const preview = computed(() => {
	if (configModalType.value !== "import" || !configModalValue.value.trim()) return null;
	try {
		const data: unknown = JSON.parse(configModalValue.value);
		if (!isRecord(data)) return null;
		const hasMemory = Object.hasOwn(data, MEMORY_CHUNK_KEY) || Object.hasOwn(data, LOCAL_MEMORY_CHUNK_KEY);
		const settings = parseSettings(data, true);
		if (!Object.keys(settings).length && !hasMemory) return null;
		const changes = Object.fromEntries(
			Object.entries(settings).filter(
				([key, value]) => JSON.stringify(config.$state[key as keyof typeof settings]) !== JSON.stringify(value),
			),
		);
		return { data, hasMemory, changes, count: Object.keys(changes).length };
	} catch {
		return null;
	}
});

watch(configModalValue, () => {
	retryLocal.value = false;
	if (configModalType.value === "import") {
		configModalError.value = "";
		configModalImportMemory.value = false;
	}
});

async function updateExportConfigValue() {
	if (configModalType.value !== "export") return;

	const updateId = ++exportConfigUpdateId;
	const exportMemory = configModalExportMemory.value;
	const exportConfig = JSON.parse(JSON.stringify(config.$state)) as Record<string, unknown>;
	configModalBusy.value = exportMemory;
	configModalError.value = "";
	try {
		if (exportMemory) {
			const reply: unknown = await browser.runtime.sendMessage({ type: "memoryRequest", request: { action: "export" } });
			if (!isMemoryReply(reply)) throw new Error("Missing or invalid memory response from background");
			if (!reply.ok) throw new Error(reply.error);
			Object.assign(exportConfig, reply.value);
		}
		if (updateId === exportConfigUpdateId) {
			configModalValue.value = JSON.stringify(exportConfig, null, 2);
		}
	} catch (e) {
		console.error("Failed to export memory:", e);
		const detail = (e instanceof Error ? e.message : String(e)).replace(/^Error:\s*/, "");
		if (updateId === exportConfigUpdateId) {
			configModalError.value = detail ? `${t("memoryNotice.saveFailed")} (${detail})` : t("memoryNotice.saveFailed");
		}
	} finally {
		if (updateId === exportConfigUpdateId) {
			configModalBusy.value = false;
		}
	}
}

function showConfigModal(type: string) {
	exportConfigUpdateId++;
	copyError.value = "";
	configModalType.value = type;
	configModalBusy.value = false;
	configModalError.value = "";
	configModalExportMemory.value = false;
	configModalImportMemory.value = false;
	configModalValue.value = type === "import" ? "" : JSON.stringify(config.$state, null, 2);
}
async function configModalSubmit() {
	if (configModalType.value === "import") {
		configModalBusy.value = true;
		configModalError.value = "";
		try {
			if (!preview.value) return;
			const { data, changes } = preview.value;
			await saveSettings(
				retryLocal.value ? {} : changes,
				configModalImportMemory.value
					? {
							memoryChunk: retryLocal.value ? undefined : data[MEMORY_CHUNK_KEY],
							localMemoryChunk: data[LOCAL_MEMORY_CHUNK_KEY],
						}
					: {},
			);
			toast(t("general.config.alert.importSuccess"));

			configModalType.value = "";
			configModalValue.value = "";
		} catch (e) {
			console.error("Failed to import config:", e);
			const detail = (e instanceof Error ? e.message : String(e)).replace(/^Error:\s*/, "");
			if (e instanceof PartialImportError) retryLocal.value = true;
			const base = t(
				retryLocal.value
					? "general.config.alert.partialImport"
					: /quota/i.test(detail)
						? "memoryNotice.quota"
						: "general.config.alert.importError",
			);
			configModalError.value = detail ? `${base} (${detail})` : base;
		} finally {
			configModalBusy.value = false;
		}
	} else if (configModalType.value === "export") {
		if (await copyText(configModalValue.value)) {
			toast(t("general.config.alert.copySuccess"));
			configModalType.value = configModalValue.value = "";
		} else showError(t("general.config.alert.copyError"));
	}
}
</script>
<style scoped lang="scss">
.config {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 10px;
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: 58px;
		border: none;
		border-radius: 13px;
		background: var(--settings-surface);
		cursor: pointer;
		color: var(--settings-text);
		font: inherit;
		padding: 8px;
		overflow-wrap: anywhere;
		svg {
			width: 21px;
			flex: none;
			stroke: var(--settings-accent-ink);
			fill: none;
			stroke-width: 1.8;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		&:hover {
			color: var(--settings-accent-ink);
			background: var(--settings-accent-soft);
		}
		&.reset {
			color: var(--settings-danger);
			svg {
				stroke: currentColor;
			}
			&:hover {
				background: var(--settings-danger-soft);
			}
		}
	}
}
.config-dialog {
	--modal-height: min(var(--settings-height) * 0.9, 720px);
}
textarea {
	flex: 1;
	resize: none;
	min-height: 90px;
	font:
		12px/1.6 Consolas,
		monospace;
	user-select: text;
	padding: 12px;
}
.count {
	margin-inline-end: auto;
	color: var(--settings-text);
	font-size: 12px;
}
[role="alert"] {
	color: var(--settings-danger);
	overflow-wrap: anywhere;
}
</style>
