<template>
	<div class="grouped-settings">
		<SettingsPreview compact hint="drag">
			<PlayerControlsPreview :below="config['player.ui.buttonsBelowPlayer']">
				<template v-for="(items, position) in groups" :key="position" #[position]>
					<div
						class="button-group"
						:class="{
							collapsed:
								!config['player.ui.buttonsBelowPlayer'] &&
								position === 'left' &&
								config['player.ui.functionButtons.collapseButtons'] === 'always',
						}"
					>
						<button
							v-for="item in items"
							:key="item.key"
							type="button"
							:title="$t(item.label)"
							:aria-label="$t(item.label)"
							:aria-pressed="config[item.key]"
							v-on="buttonEvents(item.icon)"
							:draggable="item.icon !== 'in-page-fullscreen'"
							:class="{
								highlight: highlighted === item.icon,
								dragging: dragging === item.icon,
								target: target === item.icon,
							}"
							@click="config[item.key] = !config[item.key]"
						>
							<svg v-if="'path' in item" class="widget-icon" viewBox="0 0 24 24" aria-hidden="true">
								<path :d="item.path" />
							</svg>
							<i v-else class="icon" :class="item.icon" aria-hidden="true"></i>
						</button>
					</div>
				</template>
			</PlayerControlsPreview>
		</SettingsPreview>
		<section>
			<h2>{{ $t("player.functionButtons.position") }}</h2>
			<div class="card">
				<SettingSwitch v-model="config['player.ui.buttonsBelowPlayer']" label-key="player.functionButtons.checkbox.belowPlayer" />
			</div>
		</section>
		<section>
			<h2>{{ $t("player.functionButtons.extension") }}</h2>
			<div id="player-function-buttons" class="card">
				<PlayerButtonGrid>
					<label
						v-for="item in buttons"
						:key="item.key"
						:for="item.key"
						class="form-item button-option"
						v-on="buttonEvents(item.icon)"
						:draggable="item.icon !== 'in-page-fullscreen'"
						:class="{ highlight: highlighted === item.icon, dragging: dragging === item.icon, target: target === item.icon }"
					>
						<svg v-if="'path' in item" class="widget-icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="item.path" /></svg>
						<i v-else class="icon" :class="item.icon" aria-hidden="true"></i>
						<span>{{ $t(item.label) }}</span>
						<DocsHelpLink
							v-if="!('path' in item)"
							:anchor="item.icon === 'volume-booster' ? 'player-volume-booster-gain' : 'player-function-buttons-' + item.icon"
						/>
						<svg v-if="item.icon !== 'in-page-fullscreen'" class="grip" viewBox="0 0 10 16" aria-hidden="true">
							<path d="M3 3h.1M7 3h.1M3 8h.1M7 8h.1M3 13h.1M7 13h.1" />
						</svg>
						<input :id="item.key" type="checkbox" v-model="config[item.key]" />
					</label>
				</PlayerButtonGrid>
				<ButtonCollapseSelect
					v-if="!config['player.ui.buttonsBelowPlayer']"
					v-model="config['player.ui.functionButtons.collapseButtons']"
					:label="$t('player.functionButtons.checkbox.collapse')"
				/>
			</div>
		</section>
		<section v-if="config['player.ui.enableVolumeBooster']">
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
	</div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { buttonOrder, functionButtons, type ButtonId } from "@/util/functionButtons";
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

const dragging = ref<ButtonId>();
const target = ref<ButtonId>();
const order = computed(() => buttonOrder(config["player.ui.functionButtons.order"]));
const groups = computed(
	() =>
		({
			left: order.value.map((id) => functionButtons.find((item) => item.icon === id)!),
			beforeFullscreen: [
				{
					icon: "in-page-fullscreen",
					key: "player.ui.inPageFullscreen",
					label: "player.functionButtons.checkbox.inPageFullscreen",
				},
			],
		}) as const,
);
const buttons = computed(() => [...groups.value.left, ...groups.value.beforeFullscreen]);

function buttonEvents(id: ButtonId | "in-page-fullscreen") {
	const events = highlightEvents(id);
	if (id === "in-page-fullscreen") return events;
	return {
		...events,
		dragstart(event: DragEvent) {
			if (!event.dataTransfer) return;
			event.dataTransfer.effectAllowed = "move";
			event.dataTransfer.setData("text/plain", id);
			dragging.value = id;
		},
		dragover(event: DragEvent) {
			if (!dragging.value) return;
			event.preventDefault();
			target.value = id === dragging.value ? undefined : id;
		},
		drop(event: DragEvent) {
			if (!dragging.value || dragging.value === id) return;
			event.preventDefault();
			const next = order.value.filter((item) => item !== dragging.value);
			next.splice(order.value.indexOf(id), 0, dragging.value);
			config["player.ui.functionButtons.order"] = next;
			dragging.value = target.value = undefined;
		},
		dragend() {
			dragging.value = target.value = undefined;
		},
	};
}
</script>

<style lang="scss" scoped>
@use "../../../../assets/player-icons" as icons;
.widget-icon,
.grip {
	width: 20px;
	height: 20px;
	fill: none;
	stroke: currentColor;
	stroke-linecap: round;
	stroke-linejoin: round;
	stroke-width: 2;
}
.grip {
	position: absolute;
	inset-inline-start: 6px;
	top: 8px;
	width: 10px;
	height: 16px;
	opacity: 0.55;
}
[draggable="true"] {
	cursor: grab;
	&.dragging {
		opacity: 0.4;
	}
	&.target {
		outline: 2px solid var(--settings-accent);
		outline-offset: -2px;
	}
}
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
