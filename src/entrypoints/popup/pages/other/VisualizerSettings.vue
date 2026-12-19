<template>
	<section>
		<h2>{{ $t("other.widgets.club.style") }}</h2>
		<div class="card">
			<SettingsTabs
				v-model="config['other.widgets.club.style']"
				:items="barStyles"
				:label="$t('other.widgets.club.style')"
				:item-label="(style) => $t('other.widgets.club.style') + ' ' + (barStyles.indexOf(style) + 1)"
				sliding
				v-slot="{ item: style }"
			>
				<svg class="spectrum" viewBox="0 0 100 44" aria-hidden="true">
					<path
						v-if="style === 'wave'"
						d="M0 41 0 33 10 28 15 30 25 13 32 20 38 18 50 4 58 16 65 12 76 26 84 19 93 32 100 28V41Z"
						stroke="none"
						fill="currentColor"
					/>
					<g
						v-else
						stroke="currentColor"
						fill="none"
						stroke-width="4"
						:stroke-dasharray="style === 'segments' ? '3 2' : style === 'dots' ? '0.1 5.5' : 'none'"
						:stroke-linecap="style === 'dots' ? 'round' : 'butt'"
					>
						<path :d="preview" />
					</g>
				</svg>
			</SettingsTabs>
		</div>
	</section>
	<section>
		<h2>{{ $t("other.widgets.club.palette") }}</h2>
		<div class="card">
			<SettingsTabs
				v-model="config['other.widgets.club.palette']"
				:items="paletteOptions"
				:label="$t('other.widgets.club.palette')"
				:item-label="
					(key) =>
						key === 'auto'
							? $t('other.widgets.metronome.auto')
							: key === 'invert'
								? $t('other.widgets.club.invert')
								: $t('other.widgets.club.palette') + ' ' + paletteOptions.indexOf(key)
				"
				sliding
				v-slot="{ item }"
			>
				<template v-if="item === 'auto'">{{ $t("other.widgets.metronome.auto") }}</template>
				<span v-else-if="item === 'invert'" class="swatch invert" />
				<span v-else class="swatch" :style="{ background: 'linear-gradient(110deg,' + palettes[item].join(',') + ')' }" />
			</SettingsTabs>
		</div>
	</section>
	<section>
		<div class="card">
			<PositionPicker
				v-model="config['other.widgets.club.direction']"
				:items="directions"
				:label="$t('other.widgets.club.direction')"
			/>
			<RangeInput
				id="club-height"
				:label="$t('other.widgets.club.height') + ' (%)'"
				:min="5"
				:max="100"
				:value="height ?? config['other.widgets.club.height']"
				@input="height = $event"
				@change="
					config['other.widgets.club.height'] = $event;
					height = undefined;
				"
			/>
			<SettingSwitch v-for="effect in effects" :key="effect" v-model="config[effect]" :label-key="effect" />
		</div>
	</section>
</template>

<script setup lang="ts">
import SettingsTabs from "../../components/SettingsTabs.vue";
import { ref } from "vue";
import PositionPicker from "../../components/PositionPicker.vue";
import RangeInput from "../../components/RangeInput.vue";
import { directions, barStyles, palettes, paletteOptions } from "@/util/visualizer";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const height = ref<number>();
const effects = ["other.widgets.club.motion", "other.widgets.club.glow", "other.widgets.club.spots"] as const;
const preview = [8, 14, 10, 18, 27, 20, 24, 36, 31, 22, 29, 16, 22, 10, 14, 8]
	.map((height, i) => "M" + (5 + i * 6) + " 40v-" + height)
	.join("");
</script>

<style scoped lang="scss">
.spectrum,
.swatch {
	display: block;
	width: 100%;
}
.spectrum {
	height: 36px;
}
.swatch {
	height: 20px;
	border-radius: 4px;
	&.invert {
		background: linear-gradient(110deg, #111 50%, white 50%);
		box-shadow: inset 0 0 0 1px var(--settings-border-strong);
	}
}
</style>
