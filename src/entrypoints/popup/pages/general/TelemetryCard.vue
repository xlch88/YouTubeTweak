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

		<div ref="levelsContainer">
			<TelemetryOptions
				v-model:preview-level="previewLevel"
				:selected="currentLevel"
				:snapshot="snapshot"
				:disabled="saving || isIncognito || !snapshot"
				:load-failed="loadFailed"
				@select="selectLevel"
			/>
		</div>
		<div class="card identity">
			<strong>{{ $t("general.telemetry.id") }}</strong>
			<code dir="ltr">{{ snapshot?.state.clientId || "—" }}</code>
			<div>
				<button type="button" :disabled="!snapshot?.state.clientId || saving || isIncognito" @click="selectLevel('resetId')">
					{{ $t("general.telemetry.resetId") }}
				</button>
				<button type="button" :disabled="!snapshot?.state.clientId || saving || isIncognito" @click="selectLevel('deleteId')">
					{{ $t("general.telemetry.deleteId") }}
				</button>
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
import TelemetryOptions from "../TelemetryOptions.vue";

import { onMounted, ref } from "vue";
import { useTelemetry } from "../../util/useTelemetry";
import { isExtensionIncognito, TELEMETRY_URL } from "@/util/telemetry";
import { PRIVACY_POLICY_URL } from "@/util/versionNotice";

const analyticsDomain = new URL(TELEMETRY_URL).host;
const levelsContainer = ref<HTMLElement | null>(null);
const { previewLevel, snapshot, currentLevel, isIncognito, loadFailed, saving, refreshState, selectLevel } = useTelemetry(levelsContainer);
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

	.identity {
		font-size: 12px;
		code {
			user-select: text;
			overflow-wrap: anywhere;
		}
		div {
			display: flex;
			flex-wrap: wrap;
			gap: 12px;
		}
		button {
			background: none;
			border: 0;
			padding: 0;
			font: inherit;
			color: var(--settings-accent-ink);
			cursor: pointer;
			&:last-child {
				color: var(--settings-warning);
			}
			&:disabled {
				opacity: 0.5;
				cursor: not-allowed;
			}
			&:hover:enabled {
				text-decoration: underline;
			}
		}
	}
}
</style>
