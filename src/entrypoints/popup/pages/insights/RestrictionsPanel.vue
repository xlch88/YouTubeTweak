<template>
	<div class="overview">
		<div v-if="alerts.length" class="alerts" role="status">
			<span v-for="flag in alerts" :key="flag.key" :title="$t('insights.label.flags.' + flag.key + '.description')">{{
				$t("insights.label.flags." + flag.key + ".name")
			}}</span>
		</div>
		<div class="highlights">
			<button
				v-for="item in highlights"
				:key="item.key"
				type="button"
				@click="$emit('navigate', item.panel)"
				:title="$t('insights.label.lists.' + item.panel)"
			>
				<span
					><svg viewBox="0 0 20 20" aria-hidden="true"><path :d="item.path" /></svg
					>{{ $t("insights.label.metadata." + item.key).replace(/[:：]\s*$/, "") }}</span
				>
				<strong>{{ item.value }}</strong>
			</button>
		</div>
		<h3>{{ $t("insights.label.dashboard.basic") }}</h3>
		<dl>
			<div v-for="item in details" :key="item.key">
				<dt>{{ $t("insights.label.metadata." + item.key).replace(/[:：]\s*$/, "") }}</dt>
				<dd>
					<button
						v-if="item.key.endsWith('Id') && item.value !== '—'"
						type="button"
						:title="$t('insights.label.dashboard.copy')"
						@click="copy(item.value)"
					>
						<bdi>{{ item.value }}</bdi>
						<svg viewBox="0 0 16 16">
							<rect x="5" y="5" width="9" height="9" rx="2" />
							<path d="M10 3V2H2v8h1" />
						</svg>
					</button>
					<span v-else :title="item.title ?? item.value">{{ item.value }}</span>
				</dd>
			</div>
		</dl>
		<h3>{{ $t("insights.label.dashboard.features") }}</h3>
		<div class="flags">
			<div
				v-for="flag in features"
				:key="flag.key"
				:title="$t('insights.label.flags.' + flag.key + '.description')"
				:class="{ positive: flag.active, negative: flag.key === 'global' && flag.active === false }"
			>
				<b>{{ flag.loading ? "…" : flag.active === null ? "?" : flag.active ? "✓" : "–" }}</b>
				<span>{{ $t("insights.label.flags." + flag.key + ".name") }}</span>
				<small v-if="flag.key === 'comment' && flag.value">{{ flag.value }}</small>
			</div>
		</div>
		<details v-if="tags.length" open>
			<summary>{{ $t("insights.label.metadata.tags").replace(/[:：]\s*$/, "") }} · {{ tags.length }}</summary>
			<div class="tags">
				<button
					type="button"
					v-for="(tag, index) in tags"
					:key="index"
					:title="$t('insights.label.dashboard.copy')"
					@click="copy(tag)"
					dir="auto"
				>
					{{ tag }}
				</button>
			</div>
		</details>
		<details v-if="description">
			<summary>{{ $t("insights.label.metadata.description") }}</summary>
			<p dir="auto">{{ description }}</p>
		</details>
	</div>
</template>
<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import { toastKey, copyText } from "../../util/feedback";
import type { InsightFlag } from "./types";
defineEmits<{ navigate: [panel: string] }>();
const props = defineProps<{
	flags: InsightFlag[];
	details: { key: string; value: string; title?: string }[];
	highlights: { key: string; panel: string; value: string; path: string }[];
	tags: string[];
	description: string;
}>();
const alerts = computed(() => props.flags.filter((flag) => flag.danger && flag.active && !flag.loading));
const features = computed(() => props.flags.filter((flag) => !flag.danger));
const { t } = useI18n();
const toast = inject(toastKey)!;
async function copy(value: string) {
	toast(t((await copyText(value)) ? "insights.label.dashboard.copied" : "insights.label.dashboard.failed"));
}
</script>
<style scoped lang="scss">
.overview {
	background: var(--settings-bg);
	padding: 12px 14px 16px;
	min-height: 100%;
	font-size: 12px;
	.alerts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 10px;
		span {
			padding: 5px 10px;
			color: var(--settings-danger);
			background: var(--settings-danger-soft);
			border-radius: 6px;
		}
	}
	.highlights {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 8px;
		margin-bottom: 14px;
		button {
			background: var(--settings-surface);
			border: none;
			border-radius: 12px;
			text-align: start;
			padding: 11px 14px;
			cursor: pointer;
			&:hover {
				background: var(--settings-accent-soft);
			}
			span {
				display: flex;
				gap: 6px;
				align-items: center;
				color: var(--settings-muted);
				font-size: 12px;
			}
			svg {
				width: 16px;
				flex: none;
				fill: none;
				stroke: var(--settings-insight-action);
				stroke-width: 1.6;
				stroke-linejoin: round;
				stroke-linecap: round;
			}
			strong {
				display: block;
				font-size: 17px;
				margin-top: 5px;
				color: var(--settings-text);
				font-variant-numeric: tabular-nums;
			}
		}
	}
	details {
		margin-top: 10px;
		background: var(--settings-surface);
		border-radius: 12px;
		padding: 0 14px;
		summary {
			cursor: pointer;
			padding: 10px 0;
			font-weight: 600;
			color: var(--settings-text);
		}
		p {
			margin: 0;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
			user-select: text;
			line-height: 1.7;
			padding-bottom: 12px;
		}
		.tags {
			display: flex;
			flex-wrap: wrap;
			gap: 6px;
			padding-bottom: 12px;
			button {
				border: 0;
				border-radius: 6px;
				font-size: 12px;
				color: var(--settings-text);
				background: var(--settings-bg);
				padding: 4px 8px;
				cursor: pointer;
				overflow-wrap: anywhere;
				&:hover {
					background: var(--settings-accent-soft);
					color: var(--settings-accent-ink);
				}
			}
		}
	}
	h3 {
		margin: 0 12px 6px;
		font-size: 12px;
		color: var(--settings-muted);
	}
	dl,
	.flags {
		display: grid;
		background: var(--settings-surface);
		border-radius: 12px;
		padding: 2px 14px;
	}
	dl {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin: 0 0 14px;
		column-gap: 32px;
		> div {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 12px;
			min-height: 31px;
			&:nth-child(n + 3) {
				border-top: 1px solid var(--settings-divider);
			}
		}
		dt {
			color: var(--settings-muted);
			flex: none;
		}
		dd {
			margin: 0;
			min-width: 0;
			span,
			bdi {
				display: block;
				white-space: nowrap;
				text-overflow: ellipsis;
				overflow: hidden;
				user-select: text;
			}
			button {
				display: flex;
				align-items: center;
				gap: 6px;
				max-width: 100%;
				border: 0;
				background: none;
				padding: 0;
				color: var(--settings-insight-action);
				cursor: pointer;
				font:
					12px Consolas,
					monospace;
				&:hover {
					text-decoration: underline;
				}
				svg {
					width: 14px;
					height: 14px;
					fill: none;
					stroke: currentColor;
					stroke-width: 1.4;
					flex: none;
				}
			}
		}
	}
	.flags {
		grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
		padding-block: 6px;
		> div {
			display: flex;
			align-items: center;
			gap: 6px;
			min-height: 32px;
			color: var(--settings-muted);
			b {
				display: grid;
				place-items: center;
				width: 17px;
				height: 17px;
				border-radius: 50%;
				background: var(--settings-bg);
				flex: none;
			}
			&.positive {
				color: var(--settings-text);
				b {
					background: var(--settings-success-soft);
					color: var(--settings-success);
				}
			}
			&.negative {
				color: var(--settings-danger);
			}
			small {
				color: var(--settings-muted);
			}
		}
	}
}
</style>
