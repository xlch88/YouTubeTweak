<template>
	<div class="levels" role="radiogroup" :aria-label="$t('general.telemetry.title')">
		<div v-for="level in telemetryLevels" :key="level" class="level-card" :class="{ active: selected === level }">
			<button
				type="button"
				role="radio"
				:aria-checked="selected === level"
				:disabled="disabled || (loadFailed && level !== 0)"
				@click="$emit('select', level)"
			>
				<span class="radio-dot" aria-hidden="true" />
				<span class="level-body">
					<strong>{{ $t(`general.telemetry.levels.${level}.title`) }}</strong>
					<span>{{ $t(`general.telemetry.levels.${level}.desc`) }}</span>
				</span>
			</button>
			<button
				type="button"
				class="preview-toggle"
				:aria-expanded="previewLevel === level"
				@click="previewLevel = previewLevel === level ? undefined : level"
			>
				<svg
					aria-hidden="true"
					width="14"
					height="14"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
				>
					<circle cx="12" cy="12" r="10" />
					<path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14M12 17h.01" />
				</svg>
				{{ $t("general.telemetry.preview.title") }}
			</button>
			<div v-if="previewLevel === level" class="preview-card">
				<label v-if="level" class="form-item value-select">
					{{ $t("general.telemetry.preview.trigger") }}
					<select v-model="trigger">
						<option value="consent">{{ $t("general.telemetry.preview.consent") }}</option>
						<option value="heartbeat">{{ $t("general.telemetry.preview.heartbeat") }}</option>
						<option v-if="level === 2" value="config_change">{{ $t("general.telemetry.preview.configChange") }}</option>
					</select>
				</label>
				<p v-if="snapshot === undefined || (previewLoading && !previewJson)" class="muted" role="status">
					{{ $t("insights.label.raw.loading") }}
				</p>
				<p v-else-if="level === 0" class="muted">{{ $t("general.telemetry.preview.disabled") }}</p>
				<pre v-else-if="previewJson" dir="ltr">{{ previewJson }}</pre>
				<div v-else-if="snapshot" class="notice with-action" role="alert">
					{{ $t("general.telemetry.loadFailed") }}
					<button type="button" @click="retry++">{{ $t("other.experiments.retry") }}</button>
				</div>
			</div>
		</div>
	</div>
</template>
<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { telemetryLevels } from "../util/useTelemetry";
import type { TelemetryLevel, TelemetryClientSnapshot, TelemetryPayload, TelemetryTrigger } from "@/util/telemetry";
const props = defineProps<{
	snapshot?: TelemetryClientSnapshot | null;
	selected?: TelemetryLevel;
	disabled: boolean;
	loadFailed: boolean;
}>();
defineEmits<{ select: [level: TelemetryLevel] }>();
const previewLevel = defineModel<TelemetryLevel>("previewLevel");
const { t } = useI18n();
const retry = ref(0);
const previewLoading = ref(false);
const previewJson = ref("");
const trigger = ref<TelemetryTrigger>("consent");
watch(previewLevel, () => {
	previewJson.value = "";
	trigger.value = "consent";
});
watch([previewLevel, () => props.snapshot, trigger, retry], async ([level, current, scenario], _, onCleanup) => {
	if (!level || !current) {
		previewJson.value = "";
		previewLoading.value = false;
		return;
	}
	let stale = false;
	onCleanup(() => (stale = true));
	previewLoading.value = true;
	const payload = (await browser.runtime
		.sendMessage({ type: "telemetry:getPreview", level, trigger: scenario })
		.catch(() => null)) as TelemetryPayload | null;
	if (stale) return;
	previewJson.value =
		payload?.level === level && payload.clientId === (current.state.clientId ?? "")
			? JSON.stringify({ ...payload, clientId: payload.clientId || t("general.telemetry.preview.newId") }, null, 2)
			: "";
	previewLoading.value = false;
});
</script>
<style scoped lang="scss">
.levels {
	display: flex;
	flex-direction: column;
	gap: 10px;
	text-align: start;
	.level-card {
		position: relative;
		overflow-wrap: anywhere;
		min-width: 0;
		border: 1.5px solid var(--settings-divider);
		border-radius: 14px;
		background: var(--settings-surface);
		color: var(--settings-text);
		text-align: start;
		font: inherit;

		transition:
			border-color 0.15s ease,
			background 0.15s ease;

		&:has([role="radio"]:hover:enabled) {
			border-color: var(--settings-accent);
		}

		&.active {
			border-color: var(--settings-highlight);
			background: var(--settings-accent-soft);

			.radio-dot {
				border-color: var(--settings-highlight);
				background: radial-gradient(circle, var(--settings-highlight) 0 46%, transparent 50%);
			}
		}

		[role="radio"] {
			display: flex;
			align-items: flex-start;
			gap: 12px;
			width: 100%;
			box-sizing: border-box;
			padding: 13px 15px 4px;
			border: 0;
			border-radius: inherit;
			background: transparent;
			color: inherit;
			font: inherit;
			text-align: start;
			cursor: pointer;
			&::before {
				content: "";
				position: absolute;
				inset: 0;
				border-radius: 14px;
			}
			&:disabled {
				opacity: 0.6;
				cursor: not-allowed;
			}
		}

		.radio-dot {
			flex: none;
			width: 16px;
			height: 16px;
			margin-top: 2px;
			border: 2px solid var(--settings-border-strong);
			border-radius: 50%;
			box-sizing: border-box;
		}

		.level-body {
			display: flex;
			flex-direction: column;
			gap: 4px;
			min-width: 0;

			strong {
				font-size: 13.5px;
				font-weight: 650;
			}

			span {
				font-size: 12px;
				color: var(--settings-muted);
				line-height: 1.55;
			}
		}
	}
	.preview-toggle {
		position: relative;
		display: flex;
		align-items: center;
		gap: 5px;
		max-width: calc(100% - 58px);
		margin-inline: 43px 15px;
		margin-bottom: 12px;
		padding: 0;
		border: none;
		background: none;
		color: var(--settings-accent);
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		text-align: start;
		cursor: pointer;
		svg {
			flex: none;
		}
		&:hover {
			text-decoration: underline;
		}
	}
	.preview-card {
		position: relative;
		padding: 10px 15px;
		background: var(--settings-surface);
		border-radius: 0 0 14px 14px;
		font-size: 12px;
		p {
			margin: 0;
			color: var(--settings-muted);
		}
		pre {
			text-align: left;
			margin: 8px 0 0;
			padding: 12px;
			border-radius: 10px;
			background: var(--settings-subtle);
			color: var(--settings-text);
			font:
				11.5px/1.5 Consolas,
				monospace;
			max-height: 260px;
			overflow: auto;
			user-select: text;
			white-space: pre-wrap;
			word-break: break-word;
		}
	}
}
</style>
