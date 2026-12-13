<template>
	<div class="grouped-settings">
		<SettingsPreview compact hint="click">
			<PlayerControlsPreview>
				<template v-for="(items, position) in groups" :key="position" #[position]>
					<div
						class="button-group"
						:class="{ collapsed: position === 'left' && config['player.ui.functionButtons.collapseButtons'] === 'always' }"
					>
						<button
							v-for="item in items"
							:key="item.key"
							type="button"
							:class="{ highlight: highlighted === item.icon }"
							:title="$t(item.label)"
							:aria-label="$t(item.label)"
							:aria-pressed="config[item.key]"
							v-on="highlightEvents(item.icon)"
							@click="config[item.key] = !config[item.key]"
						>
							<i class="icon" :class="item.icon" aria-hidden="true"></i>
						</button>
					</div>
				</template>
			</PlayerControlsPreview>
		</SettingsPreview>
		<section>
			<h2>{{ $t("player.functionButtons.extension") }}</h2>
			<div id="player-function-buttons" class="card">
				<PlayerButtonGrid>
					<label
						v-for="item in buttons"
						:key="item.key"
						:for="item.key"
						class="form-item button-option"
						:class="{ highlight: highlighted === item.icon }"
						v-on="highlightEvents(item.icon)"
					>
						<i class="icon" :class="item.icon" aria-hidden="true"></i>
						<span>{{ $t(item.label) }}</span>
						<DocsHelpLink
							:anchor="item.icon === 'volume-booster' ? 'player-volume-booster-gain' : 'player-function-buttons-' + item.icon"
						/>
						<input :id="item.key" type="checkbox" v-model="config[item.key]" />
					</label>
				</PlayerButtonGrid>
				<ButtonCollapseSelect
					v-model="config['player.ui.functionButtons.collapseButtons']"
					:label="$t('player.functionButtons.checkbox.collapse')"
				/>
			</div>
		</section>
		<section>
			<h2>{{ $t("player.volumeBooster.title") }}</h2>
			<div id="player-volume-booster" class="card">
				<SettingSwitch
					v-model="config['player.settings.volumeBooster']"
					label-key="player.volumeBooster.checkbox.enableByDefault"
				/>
				<SettingSwitch
					:model-value="config['player.settings.allowVolumeReduction']"
					label-key="player.volumeBooster.checkbox.allowReduction"
					@update:model-value="setVolumeReduction"
				/>
				<label class="form-item value-select">
					<span>{{ $t("player.volumeBooster.select.multiplier") }}</span>
					<select v-model.number="config['player.settings.volumeBoosterMultiplier']">
						<option v-for="option in multiplierOptions" :key="option" :value="option">{{ option }}x</option>
					</select>
				</label>
			</div>
			<p>{{ $t("player.volumeBooster.tips.control") }}</p>
		</section>
		<section>
			<div id="player-other-max-volume" class="card">
				<SettingSwitch v-model="config['player.settings.maxVolume']" label-key="player.volumeBooster.checkbox.maxVolume" />
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { volumeMultipliers } from "@/util/volumeBooster";
import SettingsPreview from "../../components/SettingsPreview.vue";
import ButtonCollapseSelect from "../../components/player/ButtonCollapseSelect.vue";
import PlayerButtonGrid from "../../components/PlayerButtonGrid.vue";
import { useButtonHighlight } from "../../util/useButtonHighlight";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import PlayerControlsPreview from "../../components/PlayerControlsPreview.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const { highlighted, highlightEvents } = useButtonHighlight();
const multiplierOptions = computed(() => volumeMultipliers.filter((value) => config["player.settings.allowVolumeReduction"] || value > 1));

function setVolumeReduction(enabled: boolean) {
	if (!enabled && config["player.settings.volumeBoosterMultiplier"] < 1) {
		config.$patch({
			"player.settings.allowVolumeReduction": false,
			"player.settings.volumeBooster": false,
			"player.settings.volumeBoosterMultiplier": 1.25,
		});
	} else config["player.settings.allowVolumeReduction"] = enabled;
}

const groups = {
	left: [
		{
			icon: "rotate",
			key: "player.ui.functionButtons.enableRotateButton",
			label: "player.functionButtons.checkbox.enableRotateButton",
		},
		{
			icon: "mirror",
			key: "player.ui.functionButtons.enableMirrorButton",
			label: "player.functionButtons.checkbox.enableMirrorButton",
		},
		{
			icon: "screenshot",
			key: "player.ui.functionButtons.enableScreenshotButton",
			label: "player.functionButtons.checkbox.enableScreenshotButton",
		},
		{
			icon: "volume-booster",
			key: "player.ui.enableVolumeBooster",
			label: "player.volumeBooster.checkbox.showControl",
		},
	],
	beforeFullscreen: [
		{ icon: "in-page-fullscreen", key: "player.ui.inPageFullscreen", label: "player.functionButtons.checkbox.inPageFullscreen" },
	],
} as const;
const buttons = [...groups.left, ...groups.beforeFullscreen];
</script>

<style lang="scss" scoped>
@use "../../../../assets/player-icons" as icons;
.button-group {
	.in-page-fullscreen {
		width: 24px;
	}

	&.collapsed:has([aria-pressed="true"]):not(:hover, :focus-within, :has(.highlight)) {
		button[aria-pressed="false"],
		button[aria-pressed="true"] ~ button {
			display: none;
		}
	}
}
.icon {
	flex: none;
	width: 20px;
	height: 20px;
	background: currentColor;
	mask: center / contain no-repeat;

	@each $name, $image in icons.$function-buttons {
		&.#{$name} {
			mask-image: $image;
		}
	}

	&.in-page-fullscreen {
		mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 20' fill='none' stroke='white' stroke-width='2'%3E%3Crect x='1' y='1' width='22' height='18' rx='1'/%3E%3Cpath transform='translate(4 2) scale(.66667)' stroke-linecap='round' d='M4 10V4h6M4 4l6 6m10 4v6h-6m6 0-6-6'/%3E%3C/svg%3E");
	}
}
</style>
