<template>
	<div class="settings-preview" :class="{ compact, collapsed, pinned }">
		<button v-if="!pinned" type="button" class="preview-toggle" :aria-expanded="!collapsed" @click="toggle">
			<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
				<rect x="2.5" y="4" width="19" height="14" rx="2.5" />
				<path d="M8 21h8M12 18v3m-2-13 5 3-5 3z" />
			</svg>
			<strong>{{ $t("preview.title") }}</strong>
			<span v-if="hint && !collapsed" class="hint">{{ $t("preview." + hint) }}</span>
			<span class="action">{{ $t(collapsed ? "preview.expand" : "preview.collapse") }}</span>
			<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10 5-5 5 5" /></svg>
		</button>
		<Transition name="disclosure">
			<div v-show="!collapsed" :inert="collapsed" class="preview-body">
				<div
					class="preview-stage"
					:class="{ video }"
					:role="pinned ? 'group' : undefined"
					:aria-label="pinned ? $t('preview.title') : undefined"
				>
					<slot />
				</div>
			</div>
		</Transition>
	</div>
</template>

<script lang="ts">
import { ref } from "vue";

const previewCollapsed = ref(localStorage.getItem("previewCollapsed") === "1");
</script>

<script setup lang="ts">
import { computed } from "vue";
const props = defineProps<{ compact?: boolean; video?: boolean; pinned?: boolean; hint?: "click" | "drag" }>();
const collapsed = computed(() => !props.pinned && previewCollapsed.value);

function toggle() {
	previewCollapsed.value = !previewCollapsed.value;
	localStorage.setItem("previewCollapsed", previewCollapsed.value ? "1" : "0");
}
</script>

<style lang="scss">
main:has(> .grouped-settings > .settings-preview) {
	--preview-size: clamp(120px, var(--settings-height) - 112px, 240px);
	--preview-min: 120px;
	--preview-shrink: clamp(0px, var(--panel-scroll, 0px), var(--preview-size) - var(--preview-min));
	--preview-height: calc(var(--preview-size) - var(--preview-shrink));
	scroll-padding-top: calc(48px + var(--preview-height));
	overflow-anchor: none;

	> .grouped-settings {
		gap: 12px;
		padding-bottom: 8px;
	}
	&:has(.settings-preview.compact) {
		--preview-size: 96px;
		--preview-min: 72px;
		&:has(.player-preview) {
			--preview-size: 64px;
			--preview-min: var(--preview-size);
			&:has(.controls.below) {
				--preview-size: 108px;
			}
		}
	}
	&:has(.settings-preview.collapsed) {
		scroll-padding-top: 42px;
	}
	@media (max-height: 260px) {
		--preview-shrink: 0px;
		scroll-padding-top: 0;
	}
}
</style>

<style lang="scss" scoped>
.settings-preview {
	position: sticky;
	top: 0;
	z-index: 2;
	margin: -14px -14px -10px;
	padding: 8px 14px 10px;
	background: var(--settings-bg);
	@media (max-height: 260px) {
		&:not(.pinned) {
			position: relative;
		}
	}

	// Give the space taken off the preview back to the scroll range.
	&:not(.collapsed),
	&:has(> .disclosure-leave-from) {
		margin-bottom: calc(var(--preview-shrink) - 10px);
	}
	@media (prefers-reduced-motion: no-preference) {
		&:has(> .disclosure-enter-active, > .disclosure-leave-active) {
			transition: margin-bottom 180ms ease;
		}
	}

	.preview-toggle {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 12px;
		border: 0;
		border-radius: 8px;
		font: inherit;
		font-size: 12px;
		line-height: 18px;
		color: var(--settings-muted);
		background: transparent;
		cursor: pointer;
		strong {
			font-weight: 600;
		}
		svg {
			flex: none;
			fill: none;
			stroke: currentColor;
			stroke-width: 1.7;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		.hint {
			text-align: start;
			overflow-wrap: anywhere;
			&::before {
				content: "·";
				margin-inline-end: 6px;
			}
		}
		.action {
			margin-inline-start: auto;
		}
		&:hover,
		&:focus-visible {
			background: var(--settings-hover);
			color: var(--settings-text);
		}
		&[aria-expanded="false"] svg:last-child {
			transform: rotate(180deg);
		}
	}
	.preview-body {
		padding-top: 2px;
	}
	.preview-stage {
		container: preview / size;
		position: relative;
		height: var(--preview-height);
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		align-items: center;
		overflow: clip;
		border-radius: 14px;
		background: var(--settings-surface);
		&.video {
			background: var(--settings-control);
			> :slotted(*) {
				width: min(100%, calc(100cqh * 16 / 9));
				aspect-ratio: 16 / 9;
				margin-inline: auto;
			}
		}
		&::after {
			content: "";
			position: absolute;
			inset: 0;
			border-radius: inherit;
			border: 1px solid var(--settings-hover);
			pointer-events: none;
		}
	}
}
</style>
