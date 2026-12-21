<template>
	<div class="grouped-settings">
		<div class="card rules-workspace widget-heading">
			<button type="button" @click="$emit('back')">
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
				{{ $t("other.shortcuts.editor.back") }}
			</button>
			<strong>{{ $t(widget + ".name") }}</strong>
			<label class="form-item"><input type="checkbox" v-model="config[widget]" :aria-label="$t(widget + '.name')" /></label>
		</div>
		<section>
			<div class="card">
				<SettingSwitch v-model="config[musicOnly]" label-key="other.widgets.musicOnly" help="other-widgets" />
			</div>
		</section>
		<VisualizerSettings v-if="widget === 'other.widgets.club'" />
	</div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { WidgetKey } from "@/defaultConfig";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import VisualizerSettings from "./VisualizerSettings.vue";

const props = defineProps<{ widget: WidgetKey }>();
defineEmits<{ back: [] }>();
const config = useConfigStore();
const musicOnly = computed(() => `${props.widget}.musicOnly` as const);
</script>

<style scoped lang="scss">
.widget-heading {
	display: grid;
	grid-template-columns: 1fr auto 1fr;
	align-items: center;
	min-height: 44px;
	padding-inline: 6px;
	gap: 8px;
	.form-item {
		justify-self: end;
		padding-inline: 10px;
	}
	button {
		justify-self: start;
	}
	&:dir(rtl) svg {
		transform: scaleX(-1);
	}
}
</style>
