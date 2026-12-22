import { computed, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from "vue";
import { useI18n } from "vue-i18n";
import { launchConfetti } from "@/util/confetti";
import { isSettingsKey } from "@/util/settingsStorage";
import {
	TELEMETRY_SYNC_STORAGE_KEY,
	isExtensionIncognito,
	requestFirefoxTelemetryPermission,
	type TelemetryClientSnapshot,
	type TelemetryLevel,
	type TelemetrySetLevelResult,
} from "@/util/telemetry";
import { branding } from "./popup";

export const telemetryLevels = [0, 1, 2] as const;

// The install page and settings card share the same consent and permission flow.
export function useTelemetry(anchor: Ref<HTMLElement | null>, toast?: (message: string) => void) {
	const { t } = useI18n();
	const localIncognito = isExtensionIncognito();
	const snapshot = shallowRef<TelemetryClientSnapshot | null>();
	const currentLevel = computed(() => snapshot.value?.state.level);
	const isIncognito = computed(() => localIncognito || snapshot.value?.incognito === true);
	const loadFailed = computed(() => snapshot.value === null || snapshot.value?.firefoxPermission === "unavailable");
	const saving = ref(false);
	const statusMessage = ref("");
	const statusWarning = ref(false);
	let revision = 0;

	async function refreshState() {
		const request = ++revision;
		const result = (await browser.runtime
			.sendMessage({ type: "telemetry:getState", incognito: localIncognito })
			.catch(() => null)) as TelemetryClientSnapshot | null;
		if (request !== revision) return;
		if (currentLevel.value !== result?.state.level || snapshot.value?.firefoxPermission !== result?.firefoxPermission) {
			statusMessage.value = "";
		}
		snapshot.value = result ?? null;
	}

	async function selectLevel(level: TelemetryLevel) {
		if (saving.value || isIncognito.value || !snapshot.value) return;
		saving.value = true;
		statusMessage.value = "";
		revision++;
		try {
			if (level && !(await requestFirefoxTelemetryPermission(snapshot.value.firefoxPermission))) {
				await refreshState();
				statusWarning.value = true;
				statusMessage.value = t("general.telemetry.firefoxDeniedToast");
				toast?.(statusMessage.value);
				return;
			}
			const result = (await browser.runtime
				.sendMessage({ type: "telemetry:setLevel", level, incognito: localIncognito })
				.catch(() => null)) as TelemetrySetLevelResult | null;
			if (!result?.ok || result.snapshot?.state.level !== level) {
				await refreshState();
				statusWarning.value = true;
				statusMessage.value = t("general.telemetry.saveFailed");
				toast?.(statusMessage.value);
				return;
			}
			revision++;
			snapshot.value = result.snapshot;
			statusWarning.value = false;
			statusMessage.value = t(`general.telemetry.levels.${level}.result`, { appName: branding.displayName });
			if (level && anchor.value) void launchConfetti(anchor.value, level);
			toast?.(t("general.telemetry.saved"));
		} finally {
			saving.value = false;
		}
	}

	function onStorageChanged(changes: Record<string, unknown>, area: string) {
		if (area !== "sync") return;
		if (TELEMETRY_SYNC_STORAGE_KEY in changes || (currentLevel.value === 2 && Object.keys(changes).some(isSettingsKey))) {
			void refreshState();
		}
	}

	onMounted(() => {
		browser.storage.onChanged.addListener(onStorageChanged);
		browser.permissions?.onAdded?.addListener(refreshState);
		browser.permissions?.onRemoved?.addListener(refreshState);
		void refreshState();
	});
	onBeforeUnmount(() => {
		revision++;
		browser.storage.onChanged.removeListener(onStorageChanged);
		browser.permissions?.onAdded?.removeListener(refreshState);
		browser.permissions?.onRemoved?.removeListener(refreshState);
	});

	return { snapshot, currentLevel, isIncognito, loadFailed, saving, statusMessage, statusWarning, refreshState, selectLevel };
}
