<template>
	<div class="media-panel" :class="'media-panel-' + section.key">
		<div
			v-if="loading || error"
			class="media-request-state"
			:class="{ 'media-request-state-error': error && !loading }"
			aria-live="polite"
		>
			<span v-if="loading" class="request-dot"></span>
			<svg v-else viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
				<circle cx="8" cy="8" r="5.5" />
				<path d="M8 5v3.5m0 2.2v.1" />
			</svg>
			<span>
				{{ $t(loading ? "insights.label.lists.loadingFormats" : "insights.label.lists.loadFormatsFailed") }}
			</span>
		</div>
		<slot><MediaItems :section="section" /></slot>
	</div>
</template>
<script setup lang="ts">
import { onActivated } from "vue";
import MediaItems from "./MediaItems.vue";
import type { MediaSection } from "./types";
const emit = defineEmits<{ request: [] }>();
defineProps<{ section: MediaSection; loading?: boolean; error?: string | null }>();
onActivated(() => emit("request"));
</script>
<style scoped lang="scss">
.media-panel {
	&.media-panel-languageVersions {
		height: 100%;
	}
	.media-request-state {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 8px 16px;
		font-size: 12px;
		color: var(--settings-accent-ink);
		background: var(--settings-accent-soft);
		.request-dot {
			width: 6px;
			height: 6px;
			border-radius: 50%;
			background: currentColor;
		}
		&.media-request-state-error {
			color: var(--settings-danger);
			background: var(--settings-danger-soft);
			svg {
				width: 16px;
				height: 16px;
			}
		}
	}
}
</style>
