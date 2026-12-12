<template>
	<div class="grouped-settings interface-settings">
		<SettingsPreview video :hint="tab === 'time' && config['player.ui.progress.enableTag'] ? 'drag' : undefined">
			<PlayerInterfacePreview
				v-model="tab"
				:height="values.height"
				:font-size="values.tagFontSize"
				:offset="values.tagOffset"
				:position="values.tagPosition"
				@move="(position, offset) => stage({ tagPosition: position, tagOffset: offset })"
			/>
		</SettingsPreview>
		<SettingsTabs sliding v-model="tab" :items="tabs" :label="$t('player.ui.title')" v-slot="{ item }">{{
			$t(item === "zoom" ? "player.videoZoom.title" : "player.ui.tabs." + item)
		}}</SettingsTabs>
		<div id="player-ui">
			<Transition :name="direction" @before-leave="(el) => el.setAttribute('inert', '')">
				<VideoZoomCard v-if="tab === 'zoom'" />
				<div v-else :key="tab" class="card">
					<template v-if="tab === 'progress' || tab === 'time'">
						<SettingSwitch
							v-if="tab === 'progress'"
							v-model="config['player.ui.progress.enable']"
							label-key="player.ui.checkbox.progressEnable"
							help="player-ui-progress-bar"
						/>
						<SettingSwitch
							v-else
							v-model="config['player.ui.progress.enableTag']"
							label-key="player.ui.checkbox.progressEnableTag"
							help="player-ui-time-tag"
						/>
						<RangeInput
							v-for="{ key, label, min, max } in ranges[tab]"
							:key="key"
							:id="key"
							:label="$t('player.ui.checkbox.' + label)"
							:min="min"
							:max="max"
							:disabled="disabled"
							:value="values[key]"
							@input="stage({ [key]: $event })"
						/>
						<div v-if="tab === 'time'" class="form-item">
							<span>{{ $t("player.ui.checkbox.progressTagPosition") }}</span>
							<PositionTabs
								:items="positions"
								:label="$t('player.ui.checkbox.progressTagPosition')"
								:disabled="disabled"
								:model-value="values.tagPosition"
								@update:model-value="stage({ tagPosition: $event })"
							/>
						</div>
					</template>
					<template v-else-if="tab === 'network'">
						<label class="form-item value-select" for="network-mode">
							<span>{{ $t("player.ui.networkSpeed.label") }}</span>
							<DocsHelpLink anchor="player-ui-network-speed" />
							<select id="network-mode" v-model="config['other.playerNetworkSpeed.mode']">
								<option v-for="mode in ['off', 'controls', 'both']" :key="mode" :value="mode">
									{{ $t("player.ui.networkSpeed.option." + mode) }}
								</option>
							</select>
						</label>
						<label class="form-item value-select">
							<span>{{ $t("player.ui.networkSpeed.unit.label") }}</span>
							<select
								:disabled="config['other.playerNetworkSpeed.mode'] === 'off'"
								v-model="config['other.playerNetworkSpeed.unit']"
							>
								<option value="mb">{{ $t("player.ui.networkSpeed.unit.option.mb") }}</option>
								<option value="auto">{{ $t("player.ui.networkSpeed.unit.option.auto") }}</option>
							</select>
						</label>
						<SettingSwitch
							v-model="config['other.playerNetworkSpeed.trackPageTraffic']"
							label-key="player.ui.networkSpeed.trackPageTraffic"
							:disabled="config['other.playerNetworkSpeed.mode'] === 'off'"
						/>
					</template>
					<SettingSwitch
						v-else
						v-model="config['player.ui.hideCeElement']"
						label-key="player.ui.checkbox.hideCeElement"
						help="player-ui-ending-overlay"
					/>
				</div>
			</Transition>
		</div>
	</div>
</template>

<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { computed, ref, watch } from "vue";
import RangeInput from "../../components/RangeInput.vue";
import { useDelayedSave } from "../../util/useDelayedSave";
import PositionTabs from "../../components/player/PositionTabs.vue";
import SettingsTabs from "../../components/SettingsTabs.vue";
import { usePanel } from "../../util/navigation";
import PlayerInterfacePreview from "../../components/player/PlayerInterfacePreview.vue";
import VideoZoomCard from "./VideoZoomCard.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const tabs = ["progress", "time", "network", "ending", "zoom"] as const;
const tab = usePanel("player.ui", tabs);
const direction = ref("forward");
watch(tab, (next, previous) => {
	direction.value = tabs.indexOf(next) > tabs.indexOf(previous) ? "forward" : "backward";
});
const positions = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
const ranges = {
	progress: [{ key: "height", label: "progressHeight", min: 1, max: 20 }],
	time: [
		{ key: "tagFontSize", label: "progressTagFontSize", min: 8, max: 48 },
		{ key: "tagOffset", label: "progressTagOffset", min: 0, max: 200 },
	],
} as const;
const disabled = computed(() => !config[tab.value === "progress" ? "player.ui.progress.enable" : "player.ui.progress.enableTag"]);
type Adjustments = { height: number; tagFontSize: number; tagOffset: number; tagPosition: (typeof positions)[number] };
const pending = ref<Partial<Adjustments>>({});
const values = computed<Adjustments>(() => ({
	height: config["player.ui.progress.height"],
	tagFontSize: config["player.ui.progress.tagFontSize"],
	tagOffset: config["player.ui.progress.tagOffset"],
	tagPosition: config["player.ui.progress.tagPosition"],
	...pending.value,
}));
const { schedule } = useDelayedSave(() => {
	const changes = Object.entries(pending.value);
	if (!changes.length) return;
	config.$patch(Object.fromEntries(changes.map(([key, value]) => ["player.ui.progress." + key, value])));
	pending.value = {};
});
function stage(changes: Partial<Adjustments>) {
	Object.assign(pending.value, changes);
	schedule();
}
</script>
<style scoped lang="scss">
.interface-settings {
	> .settings-tabs {
		margin: 0;
	}
	#player-ui {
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

	div.form-item {
		cursor: default;
	}
}
</style>
