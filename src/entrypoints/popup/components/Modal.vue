<template>
	<Transition :css="false" appear @enter="(el) => (el as HTMLDialogElement).showModal()" @leave="leave">
		<dialog
			v-if="open"
			v-bind="$attrs"
			:class="{ compact }"
			:aria-label="title"
			@cancel.prevent="!busy && (back ? $emit('back') : $emit('close'))"
			@pointerdown.capture="backdropPress = $event.target === $event.currentTarget"
			@pointerup.capture="backdropPress = backdropPress && $event.target === $event.currentTarget"
			@click.self="backdropPress && !busy && $emit('close')"
		>
			<div class="shell">
				<div class="heading">
					<button v-if="back" class="back" type="button" :aria-label="back" @click="$emit('back')">‹</button>
					<h2>{{ title }}</h2>
					<slot name="heading" /><button
						type="button"
						:aria-label="$t('general.changelog.buttons.close')"
						:disabled="busy"
						@click="$emit('close')"
					>
						×
					</button>
				</div>
				<div class="content"><slot /></div>
				<div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
			</div>
		</dialog>
	</Transition>
</template>
<script setup lang="ts">
import { ref } from "vue";

defineOptions({ inheritAttrs: false });
defineProps<{ open: boolean; title: string; back?: string; compact?: boolean; busy?: boolean }>();
defineEmits<{ back: []; close: [] }>();

// A selection dragged out of the dialog also fires a click on the dialog itself.
const backdropPress = ref(false);

async function leave(element: Element, done: () => void) {
	const dialog = element as HTMLDialogElement;
	dialog.inert = true;
	await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
	dialog.close();
	done();
}
</script>
<style scoped lang="scss">
dialog {
	width: min(92vw, 860px);
	height: fit-content;
	margin: auto;
	max-height: min(var(--settings-height) * 0.95, 720px);
	max-width: 96vw;
	padding: 0;
	border: 0;
	border-radius: 16px;
	color: var(--settings-text);
	box-shadow: 0 12px 52px var(--settings-shadow);
	&::backdrop {
		background: var(--settings-overlay);
	}
	@media (prefers-reduced-motion: no-preference) {
		transition:
			opacity 140ms ease,
			scale 140ms ease;

		&::backdrop {
			transition: opacity 140ms ease;
		}

		&[inert] {
			opacity: 0;
			scale: 0.975;

			&::backdrop {
				opacity: 0;
			}
		}

		@starting-style {
			opacity: 0;
			scale: 0.975;

			&::backdrop {
				opacity: 0;
			}
		}
	}
	&.compact {
		width: min(90vw, 390px);
	}
	.shell {
		height: var(--modal-height, auto);
		display: flex;
		flex-direction: column;
		max-height: inherit;
	}
	.heading,
	.actions {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		padding: 12px 18px;
	}
	.heading {
		border-bottom: 1px solid var(--settings-divider);
		h2 {
			font-size: 16px;
			margin: 0;
		}
		button {
			&.back {
				margin-inline-start: 0;
			}
			margin-inline-start: auto;
			background: var(--settings-bg);
			border-radius: 50%;
			border: 0;
			width: 28px;
			height: 28px;
			padding: 0;
			font: 20px/1 Arial;
			color: var(--settings-text);
			cursor: pointer;
			&:focus-visible {
				outline: 2px solid var(--settings-accent);
				outline-offset: 2px;
			}
			&:hover {
				background: var(--settings-control);
			}
		}
	}
	.content {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		overflow: auto;
		padding: var(--modal-padding, 14px 18px);
		gap: var(--modal-gap, 10px);
	}
	.actions {
		justify-content: flex-end;
		border-top: 1px solid var(--settings-divider);
	}
	:deep(.action) {
		border: 0;
		border-radius: 8px;
		padding: 8px 15px;
		font: inherit;
		background: var(--settings-bg);
		color: var(--settings-text);
		cursor: pointer;
		&.primary {
			background: var(--settings-accent-ink);
			color: var(--settings-surface);
		}
		&.danger {
			background: var(--settings-danger);
			color: var(--settings-surface);
		}
		&:hover {
			filter: brightness(0.96);
		}
		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
	}
}
</style>
