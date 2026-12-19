<template>
	<label class="form-item value-select position-picker">
		<span>{{ label }}</span>
		<select v-model="position" dir="ltr" :disabled="disabled">
			<option
				v-for="item in items"
				:key="item"
				:value="item"
				:title="$t('player.ui.position.' + options[item].label)"
				:aria-label="$t('player.ui.position.' + options[item].label)"
			>
				{{ options[item].arrow }}
			</option>
		</select>
	</label>
</template>

<script setup lang="ts" generic="T extends Config['player.miniPlayer.position'] | Config['other.widgets.club.direction']">
import type { Config } from "@/defaultConfig";
defineProps<{ items: readonly T[]; label: string; disabled?: boolean }>();
const position = defineModel<T>({ required: true });
const options = {
	"top-left": { label: "topLeft", arrow: "↖" },
	"top-center": { label: "topCenter", arrow: "↑" },
	"top-bottom": { label: "topBottom", arrow: "↕" },
	"left-right": { label: "leftRight", arrow: "↔" },
	top: { label: "topCenter", arrow: "↓" },
	"top-right": { label: "topRight", arrow: "↗" },
	left: { label: "left", arrow: "→" },
	right: { label: "right", arrow: "←" },
	"bottom-left": { label: "bottomLeft", arrow: "↙" },
	"bottom-center": { label: "bottomCenter", arrow: "↓" },
	bottom: { label: "bottomCenter", arrow: "↑" },
	"bottom-right": { label: "bottomRight", arrow: "↘" },
};
</script>
<style scoped lang="scss">
.grouped-settings .form-item.position-picker select {
	font-size: 20px;
	line-height: 1;
	width: 58px;
	padding-inline: 6px;
	&::picker-icon {
		font-size: 13px;
	}
	&:open::picker(select) {
		display: grid;
		grid-template-columns: repeat(3, 36px);
		gap: 2px;
	}
	option {
		justify-content: center;
		height: 34px;
		padding: 0;
		font-size: 20px;
	}
}
</style>
