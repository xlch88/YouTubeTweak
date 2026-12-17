<template>
	<div class="grouped-settings">
		<SettingsPreview video hint="drag">
			<MiniPlayerPreview :placement="pending" @move="previewMove" />
		</SettingsPreview>
		<div id="player-mini-player" class="card">
			<SettingSwitch
				v-model="config['player.miniPlayer.enable']"
				label-key="player.miniPlayer.checkbox.enable"
				help="player-mini-player-scroll"
			/>
			<SettingSwitch
				v-model="config['player.miniPlayer.showReturnButton']"
				label-key="player.miniPlayer.checkbox.showReturnButton"
				:disabled="!config['player.miniPlayer.enable']"
			/>

			<label class="form-item">
				<span>{{ $t("player.miniPlayer.select.triggerOffset") }}</span>
				<input
					type="number"
					min="0"
					max="400"
					:disabled="!config['player.miniPlayer.enable']"
					v-model.lazy.number="config['player.miniPlayer.triggerOffset']"
				/>
			</label>
		</div>
		<section id="player-mini-player-layout">
			<h2>{{ $t("player.miniPlayer.layoutTitle") }}</h2>
			<div class="card">
				<label class="form-item value-select">
					<span>{{ $t("player.miniPlayer.select.size") }}</span>
					<select dir="ltr" :disabled="!config['player.miniPlayer.enable']" v-model="config['player.miniPlayer.size']">
						<option v-if="!sizeOptions.includes(config['player.miniPlayer.size'])" :value="config['player.miniPlayer.size']">
							{{ config["player.miniPlayer.size"].replace("x", "×") }}
						</option>
						<option v-for="option in sizeOptions" :key="option" :value="option">
							{{ option.replace("x", "×") }}
						</option>
					</select>
				</label>

				<div class="form-item mini-player-position">
					<span>{{ $t("player.miniPlayer.select.position") }}</span>
					<PositionTabs
						v-model="position"
						:items="positionOptions"
						:disabled="!config['player.miniPlayer.enable']"
						:label="$t('player.miniPlayer.select.position')"
					/>
				</div>

				<div class="form-item mini-player-offsets">
					<span>{{ $t("player.miniPlayer.select.offset") }}</span>
					<div class="offset-inputs" dir="ltr">
						<label v-for="axis in ['x', 'y'] as const" :key="axis">
							<span>{{ axis.toUpperCase() }}</span>
							<input
								type="number"
								min="0"
								step="1"
								:disabled="!config['player.miniPlayer.enable']"
								:value="offset[axis]"
								:aria-label="`${$t('player.miniPlayer.select.offset')} ${axis.toUpperCase()} (px)`"
								@change="setOffset(axis, ($event.target as HTMLInputElement).value)"
							/>
						</label>
					</div>
				</div>
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { computed, ref } from "vue";
import { useDelayedSave } from "../../util/useDelayedSave";
import PositionTabs from "../../components/player/PositionTabs.vue";
import type { getMiniPlayerPlacement } from "@/util/miniPlayerPlacement";
import MiniPlayerPreview from "../../components/player/MiniPlayerPreview.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
type Placement = ReturnType<typeof getMiniPlayerPlacement>;
const pending = ref<Placement>();
const { schedule, flush: savePlacement } = useDelayedSave(() => {
	if (!pending.value) return;
	config.$patch(pending.value);
	pending.value = undefined;
});

function previewMove(placement: Placement) {
	pending.value = placement;
	schedule();
}

const position = computed<(typeof positionOptions)[number]>({
	get: () => pending.value?.["player.miniPlayer.position"] ?? config["player.miniPlayer.position"],
	set(value) {
		savePlacement();
		config["player.miniPlayer.position"] = value;
	},
});
const offset = computed(() => {
	const value = pending.value?.["player.miniPlayer.offset"] ?? config["player.miniPlayer.offset"];
	return typeof value === "number" ? { x: value, y: value } : value;
});

function setOffset(axis: "x" | "y", value: string) {
	if (!value.trim() || !Number.isFinite(Number(value))) return;
	savePlacement();
	config["player.miniPlayer.offset"] = { ...offset.value, [axis]: Math.max(0, Math.round(Number(value))) };
}

const sizeOptions = ["360x203", "420x236", "480x270", "560x315", "640x360", "720x405"];

const positionOptions = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;
</script>

<style lang="scss" scoped>
.mini-player-position,
.mini-player-offsets {
	cursor: default;
	flex-wrap: wrap;
}

.mini-player-offsets {
	.offset-inputs {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-inline-start: auto;
		color: var(--settings-muted);
		label {
			display: flex;
			align-items: center;
			gap: 6px;
		}
	}
}
</style>
