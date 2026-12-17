<template>
	<div class="settings-panels">
		<Transition :name="direction" @before-leave="(el) => el.setAttribute('inert', '')">
			<slot />
		</Transition>
	</div>
</template>
<script setup lang="ts">
import { ref, watch } from "vue";
const props = defineProps<{ index: number }>();
const direction = ref("forward");
watch(
	() => props.index,
	(next, previous) => {
		direction.value = next > previous ? "forward" : "backward";
	},
);
</script>
<style lang="scss">
.settings-panels {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	align-items: start;
	overflow: clip;

	> * {
		grid-area: 1 / 1;
	}

	@media (prefers-reduced-motion: no-preference) {
		--slide: calc(100% + 12px);
		&:dir(rtl) {
			--slide: calc(-100% - 12px);
		}

		.forward-enter-active,
		.forward-leave-active,
		.backward-enter-active,
		.backward-leave-active {
			transition:
				transform 200ms ease,
				opacity 200ms ease;
		}
		.forward-enter-from,
		.backward-leave-to {
			opacity: 0;
			transform: translateX(var(--slide));
		}
		.backward-enter-from,
		.forward-leave-to {
			opacity: 0;
			transform: translateX(calc(-1 * var(--slide)));
		}
	}
}
</style>
