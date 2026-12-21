<template>
	<div class="grouped-settings">
		<SettingsPreview compact :hint="config['player.ui.enableSpeedButtons'] ? 'click' : undefined">
			<PlayerControlsPreview>
				<div
					v-if="config['player.ui.enableSpeedButtons']"
					class="button-group speed-preview"
					:class="{ collapsed: config['player.ui.collapseSpeedButtons'] === 'always' }"
				>
					<button
						v-for="speed in selectedSpeeds"
						:key="speed"
						type="button"
						:aria-label="$t('player.subtitles.priority.remove') + ' ' + speed + '×'"
						:class="{ highlight: highlighted === String(speed), anchor: speed === previewAnchor }"
						v-on="highlightEvents(String(speed))"
						@click="removeSpeed(speed)"
					>
						<i class="icon speed" aria-hidden="true"></i>
						<span>{{ speed }}×</span>
					</button>
					<button
						v-if="config['player.ui.showPitchButton']"
						type="button"
						class="pitch-toggle anchor"
						:title="$t('player.playbackSpeed.followPitch')"
						:aria-label="$t('player.playbackSpeed.followPitch')"
						:aria-pressed="previewPitch"
						@click="previewPitch = !previewPitch"
					></button>
				</div>
			</PlayerControlsPreview>
		</SettingsPreview>
		<section>
			<h2>{{ $t("player.playbackSpeed.tips.controls") }}</h2>
			<div id="player-speed-controls" class="card">
				<SettingSwitch v-model="config['player.ui.enableSpeedButtons']" label-key="player.playbackSpeed.checkbox.enable" />
				<fieldset :disabled="!config['player.ui.enableSpeedButtons']" :aria-label="$t('player.playbackSpeed.tips.controls')">
					<div class="form-item speed-options" role="group" :aria-label="$t('player.playbackSpeed.tips.enabledButtons')">
						<div
							v-for="speed in selectedSpeeds"
							:key="speed"
							class="speed-chip"
							dir="ltr"
							:class="{ highlight: highlighted === String(speed) }"
							v-on="highlightEvents(String(speed))"
						>
							{{ speed }}×
							<RemoveItem :name="speed + '×'" @click="removeSpeed(speed)" />
						</div>
						<select
							v-if="availableSpeeds.length"
							:aria-label="$t('other.shortcuts.button.confirmAdd')"
							@change="addSpeed($event.target as HTMLSelectElement)"
						>
							<option disabled selected value="">＋ {{ $t("other.shortcuts.button.confirmAdd") }}</option>
							<option v-for="speed in availableSpeeds" :key="speed" :value="speed" dir="ltr">{{ speed }}×</option>
						</select>
					</div>
					<ButtonCollapseSelect
						v-model="config['player.ui.collapseSpeedButtons']"
						:label="$t('player.playbackSpeed.checkbox.collapse')"
					/>
					<SettingSwitch
						v-model="config['player.ui.showPitchButton']"
						label-key="player.playbackSpeed.checkbox.showPitchButton"
						help="player-speed-pitch"
					/>
				</fieldset>
			</div>
		</section>
		<section>
			<h2>{{ $t("player.playbackSpeed.tips.save") }}</h2>
			<div class="card">
				<label class="form-item">
					<input type="checkbox" v-model="config['player.settings.keepMusicVideosAtNormalSpeed']" />
					<i18n-t keypath="player.playbackSpeed.checkbox.keepMusicVideosAtNormalSpeed" tag="span">
						<template #speed><bdi dir="ltr">1×</bdi></template>
					</i18n-t>
					<DocsHelpLink anchor="player-speed-button-music" />
				</label>
				<SettingSwitch
					v-model="config['player.settings.autoPitchForMusic']"
					label-key="player.playbackSpeed.checkbox.autoPitchForMusic"
					:disabled="!config['player.ui.enableSpeedButtons'] || !config['player.ui.showPitchButton']"
				/>
			</div>
		</section>
		<section>
			<h2>{{ $t("player.playbackSpeed.sliderTitle") }}</h2>
			<div id="player-speed-slider" class="card">
				<fieldset :disabled="!sliderAvailable" :aria-label="$t('player.playbackSpeed.sliderTitle')">
					<SettingSwitch
						:model-value="sliderAvailable && config['player.ui.enableSpeedSlider']"
						label-key="player.playbackSpeed.checkbox.enableSlider"
						@update:model-value="config['player.ui.enableSpeedSlider'] = $event"
					/>
					<label v-if="sliderAvailable && config['player.ui.enableSpeedSlider']" class="form-item value-select">
						<span>{{ $t("player.playbackSpeed.select.sliderWheelStep") }}</span>
						<select v-if="!showCustomSpeedSliderStepInput" v-model="speedSliderWheelStepSelectValue">
							<option value="speedButtons">{{ $t("player.playbackSpeed.select.sliderWheelStepFollowButtons") }}</option>
							<option v-if="speedSliderWheelStepSelectValue === 'currentCustom'" value="currentCustom">
								{{ config["player.ui.speedSliderStep"] }}
							</option>
							<option v-for="step in speedSliderStepPresets" :value="String(step)" :key="step">{{ step }}</option>
							<option value="custom">{{ $t("player.playbackSpeed.select.sliderWheelStepCustom") }}</option>
						</select>
						<span v-else class="speed-slider-step-custom">
							<input
								type="number"
								min="0.0001"
								max="10"
								step="0.0001"
								v-model.lazy.number="config['player.ui.speedSliderStep']"
							/>
							<button class="btn" type="button" @click="showCustomSpeedSliderStepInput = false">
								{{ $t("player.playbackSpeed.select.sliderWheelStepPresets") }}
							</button>
						</span>
					</label>
				</fieldset>
			</div>
			<p>{{ $t(sliderAvailable ? "player.playbackSpeed.tips.slider" : "player.playbackSpeed.tips.minimum") }}</p>
		</section>
	</div>
</template>

<script setup lang="ts">
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import SettingsPreview from "../../components/SettingsPreview.vue";
import { computed, ref } from "vue";
import { speedOptions as speeds } from "@/defaultConfig";
import ButtonCollapseSelect from "../../components/player/ButtonCollapseSelect.vue";
import RemoveItem from "../../components/RemoveItem.vue";
import { useButtonHighlight } from "../../util/useButtonHighlight";
import PlayerControlsPreview from "../../components/PlayerControlsPreview.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const previewPitch = ref(false);
const { highlighted, highlightEvents } = useButtonHighlight();
const selectedSpeeds = computed(() => speeds.filter((speed) => config["player.ui.speedButtons"].includes(speed)));
const sliderAvailable = computed(() => config["player.ui.enableSpeedButtons"] && selectedSpeeds.value.length > 1);
const availableSpeeds = computed(() => speeds.filter((speed) => !selectedSpeeds.value.includes(speed)));
const previewAnchor = computed(() => (selectedSpeeds.value.includes(1) ? 1 : selectedSpeeds.value[0]));

function addSpeed(select: HTMLSelectElement) {
	const value = Number(select.value);
	config["player.ui.speedButtons"] = speeds.filter((speed) => speed === value || selectedSpeeds.value.includes(speed));
	select.value = "";
}

function removeSpeed(speed: (typeof speeds)[number]) {
	highlighted.value = "";
	config["player.ui.speedButtons"] = selectedSpeeds.value.filter((value) => value !== speed);
}

const speedSliderStepPresets = [0.0625, 0.125, 0.25, 0.5, 1];
const showCustomSpeedSliderStepInput = ref(false);
const speedSliderWheelStepSelectValue = computed({
	get() {
		if (config["player.ui.speedSliderWheelMode"] === "speedButtons") return "speedButtons";
		return speedSliderStepPresets.includes(Number(config["player.ui.speedSliderStep"]))
			? String(config["player.ui.speedSliderStep"])
			: "currentCustom";
	},
	set(value) {
		if (value === "currentCustom") return;
		if (value === "speedButtons") {
			config["player.ui.speedSliderWheelMode"] = "speedButtons";
			showCustomSpeedSliderStepInput.value = false;
			return;
		}

		config["player.ui.speedSliderWheelMode"] = "custom";
		showCustomSpeedSliderStepInput.value = value === "custom";
		if (value !== "custom") {
			config["player.ui.speedSliderStep"] = Number(value);
		}
	},
});
</script>

<style lang="scss" scoped>
@use "../../../../assets/player-icons" as icons;
@use "../../style/selection";

.speed-options.form-item {
	flex-wrap: wrap;
	gap: 10px;
	padding-block: 12px;
	cursor: default;
	&:hover {
		background: transparent;
	}
	.speed-chip,
	select {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 30px;
		border: 1px solid transparent;
		border-radius: 8px;
		font-size: 13px;
	}
	.speed-chip {
		position: relative;
		justify-content: center;
		flex: 0 0 56px;
		font-variant-numeric: tabular-nums;
		@include selection.active;

		button {
			position: absolute;
			top: -7px;
			right: -6px;
			width: 17px;
			height: 17px;
			border: 1px solid var(--settings-surface);
			background: var(--settings-accent-pressed);
			color: var(--settings-surface);
			transition:
				opacity 0.12s,
				background-color 0.12s;

			&:hover {
				background: var(--settings-danger);
			}
		}
		@media (hover: hover) {
			&:not(:hover, :focus-within) button {
				pointer-events: none;
				opacity: 0;
			}
		}
		&:has(button:disabled) button {
			visibility: hidden;
		}
	}
	select {
		padding: 3px 8px;
		max-width: 100%;
		background: var(--settings-bg);
		color: var(--settings-highlight);
		&:is(:hover, :focus-visible) {
			background: var(--settings-accent-soft);
		}
	}
}
.speed-preview {
	margin-left: auto;
	overflow-x: auto;
	justify-content: safe flex-end;
	font-variant-numeric: tabular-nums;

	&:empty {
		display: none;
	}

	button {
		position: relative;
		width: clamp(36px, 8cqw, 42px);
		padding: 0;
		font:
			10px/1 Arial,
			sans-serif;

		&.pitch-toggle {
			@include icons.pitch-icon;
			&[aria-pressed="true"] {
				@include icons.active-control;
			}
		}

		.icon {
			margin: 7px 9px 0 0;
			width: 16px;
			height: 16px;
		}

		span {
			position: absolute;
			top: 2px;
			right: 3px;
		}
	}

	&.collapsed:not(:hover, :focus-within, :has(.highlight)) button:not(.anchor) {
		display: none;
	}
}

.icon.speed {
	flex: none;
	background: currentColor;
	mask: icons.$speed center / contain no-repeat;
}

fieldset {
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	transition: opacity 0.15s;

	&:disabled {
		opacity: 0.55;
	}
}

.form-item > .speed-slider-step-custom {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	gap: 6px;

	input[type="number"] {
		width: 84px;
	}

	.btn {
		flex: 0 0 auto;
	}
}
</style>
