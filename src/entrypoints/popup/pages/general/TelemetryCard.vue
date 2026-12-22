<template>
	<section id="general-telemetry">
		<div class="card intro">
			<p>{{ $t("general.telemetry.intro") }}</p>
			<p class="muted">{{ $t("general.telemetry.dnsHint", { domain: analyticsDomain }) }}</p>
			<a :href="PRIVACY_POLICY_URL" target="_blank" rel="noopener noreferrer">{{ $t("general.telemetry.privacyPolicy") }} ↗</a>
		</div>

		<div v-if="isIncognito" class="notice" role="status">
			{{ $t("general.telemetry.incognitoNotice") }}
		</div>

		<div v-if="loadFailed" class="notice with-action" role="alert">
			{{ $t("general.telemetry.loadFailed") }}
			<button type="button" @click="refreshState">{{ $t("other.experiments.retry") }}</button>
		</div>
		<div v-else-if="snapshot?.firefoxPermission === 'denied' && currentLevel" class="notice with-action" role="alert">
			<div>
				<b>{{ $t("general.telemetry.firefoxDeniedTitle") }}</b>
				<p>{{ $t("general.telemetry.firefoxDeniedDesc") }}</p>
			</div>
			<button type="button" :disabled="saving || isIncognito" @click="selectLevel(currentLevel)">
				{{ $t("general.telemetry.firefoxGrant") }}
			</button>
		</div>

		<div ref="levelsContainer" class="levels" role="radiogroup" :aria-label="$t('general.telemetry.title')">
			<button
				v-for="level in telemetryLevels"
				:key="level"
				type="button"
				role="radio"
				class="level-card"
				:class="{ active: currentLevel === level }"
				:aria-checked="currentLevel === level"
				:disabled="saving || isIncognito || !snapshot || (loadFailed && level !== 0)"
				@click="selectLevel(level)"
			>
				<span class="radio-dot" aria-hidden="true" />
				<span class="level-body">
					<strong>{{ $t(`general.telemetry.levels.${level}.title`) }}</strong>
					<span>{{ $t(`general.telemetry.levels.${level}.desc`) }}</span>
				</span>
			</button>
			<div v-if="statusMessage && !statusWarning" class="result-banner" :class="{ positive: currentLevel }" role="status">
				{{ statusMessage }}
			</div>
		</div>

		<details class="card preview-card" @toggle="previewOpen = ($event.target as HTMLDetailsElement).open">
			<summary>{{ $t("general.telemetry.preview.title") }}</summary>
			<label v-if="currentLevel" class="form-item value-select">
				{{ $t("general.telemetry.preview.trigger") }}
				<select v-model="trigger">
					<option value="consent">{{ $t("general.telemetry.preview.consent") }}</option>
					<option value="heartbeat">{{ $t("general.telemetry.preview.heartbeat") }}</option>
					<option v-if="currentLevel === 2" value="config_change">{{ $t("general.telemetry.preview.configChange") }}</option>
				</select>
			</label>
			<p v-if="snapshot === undefined || previewLoading" class="muted" role="status">{{ $t("insights.label.raw.loading") }}</p>
			<p v-else-if="currentLevel === 0" class="muted">{{ $t("general.telemetry.preview.disabled") }}</p>
			<pre v-else-if="previewJson" dir="ltr">{{ previewJson }}</pre>
			<div v-else-if="snapshot && previewOpen" class="notice with-action" role="alert">
				{{ $t("general.telemetry.loadFailed") }}
				<button type="button" @click="refreshState">{{ $t("other.experiments.retry") }}</button>
			</div>
		</details>
	</section>
</template>

<script setup lang="ts">
import { inject, onMounted, ref, watch } from "vue";
import { toastKey } from "../../util/feedback";
import { telemetryLevels, useTelemetry } from "../../util/useTelemetry";
import { isExtensionIncognito, TELEMETRY_URL, type TelemetryPayload, type TelemetryTrigger } from "@/util/telemetry";
import { PRIVACY_POLICY_URL } from "@/util/versionNotice";

const analyticsDomain = new URL(TELEMETRY_URL).host;
const levelsContainer = ref<HTMLElement | null>(null);
const { snapshot, currentLevel, isIncognito, loadFailed, saving, statusMessage, statusWarning, refreshState, selectLevel } = useTelemetry(
	levelsContainer,
	inject(toastKey),
);
const previewOpen = ref(false);
const previewLoading = ref(false);
const previewJson = ref("");

const trigger = ref<TelemetryTrigger>("consent");
watch(currentLevel, () => {
	trigger.value = "consent";
});

watch([previewOpen, snapshot, trigger], async ([open, current, scenario], _, onCleanup) => {
	previewJson.value = "";
	previewLoading.value = false;
	if (!open || !current?.state.level) return;

	let stale = false;
	onCleanup(() => (stale = true));
	previewLoading.value = true;
	const payload = (await browser.runtime
		.sendMessage({ type: "telemetry:getPreview", trigger: scenario })
		.catch(() => null)) as TelemetryPayload | null;
	if (stale) return;
	if (payload?.level === current.state.level && payload.clientId === current.state.clientId) {
		previewJson.value = JSON.stringify(payload, null, 2);
	}
	previewLoading.value = false;
});

onMounted(() => {
	if (!isExtensionIncognito()) {
		void browser.runtime.sendMessage({ type: "telemetry:markMenuSeen", incognito: false }).catch(() => {});
	}
});
</script>

<style scoped lang="scss">
#general-telemetry {
	display: flex;
	flex-direction: column;
	gap: 14px;

	.card {
		background: var(--settings-surface);
		border-radius: 14px;
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;

		p {
			margin: 0;
			line-height: 1.6;
		}

		.muted {
			font-size: 12px;
			color: var(--settings-muted);
		}

		a {
			align-self: flex-start;
			font-size: 12px;
			font-weight: 600;
			color: var(--settings-accent-ink);
			text-decoration: none;

			&:hover {
				text-decoration: underline;
			}
		}
	}

	.notice {
		font-size: 12px;
		line-height: 1.6;
		color: var(--settings-warning);
		background: var(--settings-warning-soft);
		padding: 12px 14px;
		border-radius: 12px;

		&.with-action {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 12px;

			p {
				margin: 4px 0 0;
			}

			button {
				flex: none;
				border: 0;
				border-radius: 8px;
				padding: 7px 12px;
				background: var(--settings-surface);
				color: var(--settings-text);
				font: inherit;
				font-weight: 600;
				cursor: pointer;

				&:hover:not(:disabled) {
					background: var(--settings-control);
				}

				&:disabled {
					opacity: 0.6;
					cursor: progress;
				}
			}
		}
	}

	.levels {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;

		.result-banner {
			padding: 11px 14px;
			border-radius: 12px;
			background: var(--settings-subtle);
			color: var(--settings-muted);
			font-size: 12.5px;
			font-weight: 550;
			line-height: 1.55;

			&.positive {
				background: linear-gradient(135deg, var(--settings-accent-soft), #fff0f6);
				color: var(--settings-text);
				border: 1px solid color-mix(in srgb, var(--settings-accent) 32%, transparent);
			}
		}

		.level-card {
			display: flex;
			align-items: flex-start;
			gap: 12px;
			width: 100%;
			padding: 13px 15px;
			border: 1.5px solid var(--settings-divider);
			border-radius: 14px;
			background: var(--settings-surface);
			color: var(--settings-text);
			text-align: start;
			font: inherit;
			cursor: pointer;
			transition:
				border-color 0.15s ease,
				background 0.15s ease;

			&:hover:not(:disabled) {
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

			&:disabled {
				opacity: 0.6;
				cursor: not-allowed;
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
	}

	.preview-card {
		summary {
			cursor: pointer;
			font-weight: 600;
			font-size: 13px;
			user-select: none;
		}

		pre {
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
