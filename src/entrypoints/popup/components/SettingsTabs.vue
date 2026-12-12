<template>
	<div
		class="settings-tabs"
		:class="{ sliding }"
		:style="sliding ? { '--index': items.indexOf(selected), '--count': items.length } : undefined"
		role="group"
		:aria-label="label"
	>
		<button
			type="button"
			v-for="key in items"
			:key="key"
			:disabled="disabled"
			:title="itemLabel?.(key)"
			:aria-label="itemLabel?.(key)"
			:aria-pressed="key === selected"
			@click="selected = key"
		>
			<slot :item="key" />
		</button>
	</div>
</template>
<script setup lang="ts" generic="T extends string">
defineProps<{ items: readonly T[]; label: string; sliding?: boolean; disabled?: boolean; itemLabel?: (key: T) => string }>();
const selected = defineModel<T>({ required: true });
</script>
<style scoped lang="scss">
.settings-tabs {
	display: grid;
	grid-auto-flow: column;
	grid-auto-columns: minmax(0, 1fr);
	margin: 10px;
	padding: 3px;
	gap: 3px;
	border-radius: 9px;
	background: var(--settings-control);
	&.sliding {
		position: relative;
		&::before {
			content: "";
			position: absolute;
			inset-block: 3px;
			inset-inline-start: calc(3px + (100% - 3px) * var(--index) / var(--count));
			width: calc((100% - 3px) / var(--count) - 3px);
			border-radius: 6px;
			background: var(--settings-surface);
			pointer-events: none;
			@media (prefers-reduced-motion: no-preference) {
				transition: inset-inline-start 180ms ease;
			}
		}
		button {
			position: relative;
			&[aria-pressed="true"] {
				background: transparent;
			}
		}
	}
	button {
		min-height: 30px;
		border: 0;
		background: transparent;
		border-radius: 6px;
		color: var(--settings-text);
		font: inherit;
		padding: 4px 6px;
		overflow-wrap: anywhere;
		cursor: pointer;
		&:disabled {
			opacity: 0.45;
			cursor: not-allowed;
		}
		&:hover:not(:disabled) {
			background: color-mix(in srgb, var(--settings-surface) 50%, transparent);
		}
		&[aria-pressed="true"] {
			background: var(--settings-surface);
			color: var(--settings-tab-active);
			font-weight: 600;
		}
	}
}
</style>
