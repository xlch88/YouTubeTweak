<template>
	<SettingsTabs
		v-model="position"
		class="position-tabs"
		dir="ltr"
		:style="{ width: items.length * 40 + 'px' }"
		:items="items"
		:label="label"
		:disabled="disabled"
		:item-label="(item) => $t('player.ui.position.' + directions[item].label)"
		v-slot="{ item }"
	>
		<svg
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M15 15 5 5m0 9V5h9" :transform="'rotate(' + directions[item].angle + ' 10 10)'" />
		</svg>
	</SettingsTabs>
</template>

<script setup lang="ts" generic="T extends Config['player.miniPlayer.position']">
import type { Config } from "@/defaultConfig";
import SettingsTabs from "../SettingsTabs.vue";

defineProps<{ items: readonly T[]; label: string; disabled: boolean }>();
const position = defineModel<T>({ required: true });
const directions = {
	"top-left": { label: "topLeft", angle: 0 },
	"top-center": { label: "topCenter", angle: 45 },
	"top-right": { label: "topRight", angle: 90 },
	"bottom-left": { label: "bottomLeft", angle: 270 },
	"bottom-center": { label: "bottomCenter", angle: 225 },
	"bottom-right": { label: "bottomRight", angle: 180 },
};
</script>

<style scoped lang="scss">
.position-tabs {
	margin: 0;
	background: var(--settings-bg);
	svg {
		width: 18px;
		height: 18px;
		vertical-align: middle;
	}
}
</style>
