<template>
	<div class="grouped-settings">
		<SettingsPreview compact hint="click">
			<PlayerControlsPreview>
				<template #right>
					<div class="button-group native-controls">
						<button
							v-for="(path, key) in nativeIcons"
							:key="key"
							type="button"
							:class="{ highlight: highlighted === key }"
							:data-mode="config[`player.ui.hideButton.${key}`]"
							:title="$t(`player.hidePlayerButtons.checkbox.${key}`)"
							:aria-label="$t(`player.hidePlayerButtons.checkbox.${key}`)"
							v-on="highlightEvents(key)"
							@click="cycleNativeMode(key)"
						>
							<NativeIcon :path="path" />
						</button>
					</div>
				</template>
			</PlayerControlsPreview>
		</SettingsPreview>
		<section>
			<h2>{{ $t("player.hidePlayerButtons.title") }}</h2>
			<div id="player-button-display" class="card">
				<PlayerButtonGrid native>
					<button
						v-for="(path, key) in nativeIcons"
						:key="key"
						type="button"
						class="form-item button-option"
						:class="{ highlight: highlighted === key }"
						:data-mode="config[`player.ui.hideButton.${key}`]"
						v-on="highlightEvents(key)"
						@click="cycleNativeMode(key)"
					>
						<NativeIcon :path="path" />
						<span>{{ $t(`player.hidePlayerButtons.checkbox.${key}`) }}</span>
						<small class="mode">
							<span
								v-for="mode in ['auto', 'show', 'hide']"
								:key="mode"
								:class="{ current: config[`player.ui.hideButton.${key}`] === mode }"
							>
								{{ $t(`player.hidePlayerButtons.option.${mode}`) }}
							</span>
						</small>
					</button>
				</PlayerButtonGrid>
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { h } from "vue";
import PlayerButtonGrid from "../../components/PlayerButtonGrid.vue";
import { useButtonHighlight } from "../../util/useButtonHighlight";
import PlayerControlsPreview from "../../components/PlayerControlsPreview.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const { highlighted, highlightEvents } = useButtonHighlight();
const nativeIcons = {
	autoplay: "M8 5h8a7 7 0 0 1 0 14H8A7 7 0 0 1 8 5ZM13 9l5 3-5 3Z",
	subtitles: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 11h4m4 0h4M6 15h7m3 0h2",
	settings:
		"M10 3h4l1 2 2 1 2-1 2 4-2 2v2l2 2-2 4-2-1-2 1-1 2h-4l-1-2-2-1-2 1-2-4 2-2v-2L3 9l2-4 2 1 2-1ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
	miniPlayer: "M2 5h20v14H2ZM12 11h7v5h-7Z",
	pip: "M2 5h20v14H2ZM5 8l5 5m-4 0h4V9m3 3h6v4h-6Z",
	size: "M2 6h20v12H2Z",
	remote: "M3 8V5h18v14h-7M3 11a8 8 0 0 1 8 8M3 15a4 4 0 0 1 4 4M3 19h.1",
	fullscreen: "M4 11V4h7M4 4l7 7m9 2v7h-7m7 0-7-7",
};

function NativeIcon({ path }: { path: string }) {
	return h(
		"svg",
		{
			width: 20,
			height: 20,
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			"stroke-width": 1.8,
			"stroke-linecap": "round",
			"stroke-linejoin": "round",
			"aria-hidden": true,
		},
		[h("path", { d: path })],
	);
}

function cycleNativeMode(key: keyof typeof nativeIcons) {
	const setting = `player.ui.hideButton.${key}` as const;
	const mode = config[setting];
	config[setting] = mode === "auto" ? "show" : mode === "show" ? "hide" : "auto";
}
</script>

<style lang="scss" scoped>
.native-controls {
	button[data-mode] {
		&[data-mode="auto"] {
			color: white;
		}

		&[data-mode="hide"] {
			color: #9295a1;
		}

		&[data-mode="show"] {
			color: var(--settings-accent);
		}

		&:is(:hover, :focus-visible, .highlight) {
			background: #ffffff14;
		}
	}
}
</style>
