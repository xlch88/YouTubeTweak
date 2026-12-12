<template>
	<div ref="buttonGrid" class="function-buttons" :class="{ 'native-grid': native, 'speed-options': speed }">
		<slot />
	</div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ native?: boolean; speed?: boolean }>();
const buttonGrid = ref<HTMLElement>();
const { locale } = useI18n();

watch(
	[buttonGrid, locale],
	([grid]) => {
		if (!grid || !props.native) return;
		grid.classList.add("measuring");
		const widths = Array.from(grid.querySelectorAll(".button-option"), (item) => item.getBoundingClientRect().width);
		grid.classList.remove("measuring");
		grid.style.setProperty("--option-width", Math.ceil(Math.max(...widths)) + "px");
	},
	{ flush: "post" },
);
</script>

<style lang="scss">
@use "../style/selection";

.function-buttons {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 104px), 1fr));
	grid-auto-rows: 1fr;
	gap: 8px;
	padding: 16px;

	&.speed-options {
		display: flex;
		max-width: 836px;
		overflow-x: auto;
		gap: 3px;
		padding-block: 6px 14px;
		font-variant-numeric: tabular-nums;

		.button-option {
			flex: 1 0 0;
			min-width: max-content;
			min-height: 32px;
			padding: 0 4px;
			justify-content: center;
			border-radius: 7px;
			white-space: nowrap;

			> span {
				font-size: 11.5px;

				small {
					font-size: 10px;
				}
			}

			&:has(input:disabled) {
				cursor: not-allowed;
			}
		}
	}

	&.native-grid {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 128px, var(--option-width, 64px)), 1fr));
		gap: 6px;
		padding-block: 12px;

		.button-option {
			min-width: 64px;
			padding: 7px 1px 6px;
			gap: 2px;
			border-radius: 8px;

			> span {
				font-size: 11.5px;
			}

			svg {
				width: 17px;
				height: 17px;
			}
		}
	}

	&.measuring .button-option {
		width: max-content;
		max-width: none;
	}

	.button-option {
		position: relative;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		max-width: 100%;
		padding: 10px 6px 8px;
		gap: 6px;
		line-height: 1.35;
		text-align: center;
		border: 1px solid transparent;
		border-radius: 10px;
		background: var(--settings-bg);
		color: var(--settings-text);
		cursor: pointer;

		&:is(:hover, .highlight) {
			border-color: var(--settings-accent);
			background: var(--settings-hover);
		}

		> span {
			font-size: 12px;
			overflow-wrap: anywhere;
			text-wrap: balance;
			align-content: center;
			flex: auto;
			max-width: 100%;
		}

		> input {
			position: absolute;
			clip-path: inset(50%);
		}

		> .docs-help-link {
			position: absolute;
			top: -10px;
			inset-inline-end: 0;
		}

		.icon {
			width: 20px;
			height: 20px;
		}

		&:where(button) {
			font-family: inherit;
			justify-content: flex-start;
			overflow-wrap: anywhere;
		}

		.mode {
			display: grid;
			max-width: 100%;
			font-size: 10px;
			line-height: 1.3;

			> span {
				grid-area: 1 / 1;
				visibility: hidden;

				&.current {
					visibility: visible;
				}
			}
		}

		&[data-mode="hide"] {
			border-color: color-mix(in srgb, var(--settings-danger) 40%, var(--settings-danger-soft));
			background-color: var(--settings-danger-soft);
			color: var(--settings-danger);

			&:is(:hover, .highlight) {
				background-color: color-mix(in srgb, var(--settings-danger) 10%, var(--settings-danger-soft));
			}
		}

		&[data-mode="show"],
		&:has(input:checked) {
			@include selection.active;
		}

		&:focus-visible,
		&:has(input:focus-visible) {
			outline: 2px solid var(--settings-accent-ink);
			outline-offset: 2px;
		}
	}
}
</style>
