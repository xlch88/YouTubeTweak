<template>
	<svg
		class="interface-preview"
		viewBox="0 0 854 480"
		preserveAspectRatio="xMidYMid slice"
		:class="{ 'has-progress': config['player.ui.progress.enable'] }"
		@pointerenter="hover = true"
		@pointerleave="hover = false"
	>
		<foreignObject width="854" height="480">
			<div class="screen" dir="ltr">
				<svg
					class="scene"
					viewBox="0 0 864 486"
					preserveAspectRatio="xMidYMid slice"
					aria-hidden="true"
					:style="{ transform: `translate(${panX}px, ${panY}px) scale(${zoom})` }"
					><PlayerLandscape
				/></svg>
				<div
					v-if="zoomEnabled"
					class="zoom-area"
					:class="{ zoomed: zoom > 1 }"
					@wheel="zoomScene"
					@pointerdown="startPan"
					@pointermove="pan"
					@lostpointercapture="panStart = undefined"
				/>
				<div v-if="tab === 'ending'" class="ending" :class="{ faded: config['player.ui.hideCeElement'] }">
					<button type="button" :aria-label="$t('player.ui.tabs.ending')" @click="tab = 'ending'">
						<svg viewBox="0 0 864 486" aria-hidden="true"><PlayerLandscape /></svg>
						<span>12:45</span>
					</button>
					<button type="button" :aria-label="$t('player.ui.tabs.ending')" @click="tab = 'ending'">
						<svg viewBox="0 0 48 48" fill="white" aria-hidden="true">
							<path d="M13 13Q13 9 17 9H31Q35 9 35 13V35Q35 39 31 39H17Q13 39 13 35Z" opacity=".2" />
							<path d="M20 16V32L32 24Z" />
						</svg>
					</button>
				</div>
				<button
					v-if="config['player.ui.progress.enable'] && !controls"
					type="button"
					class="progress"
					:class="{ active: tab === 'progress' }"
					:style="{ '--height': height + 'px' }"
					:aria-label="$t('player.ui.tabs.progress')"
					@click="tab = 'progress'"
				></button>
				<PlayerControlsPreview v-if="controls" class="overlay">
					<template #time>08:38 / 23:14</template>
					<span class="control-speed">{{ networkText }}</span>
				</PlayerControlsPreview>
				<button
					v-else-if="config['other.playerNetworkSpeed.mode'] === 'both'"
					type="button"
					class="network"
					:class="{ active: tab === 'network' }"
					:style="{
						bottom:
							config['player.ui.progress.enableTag'] && position === 'bottom-right' && offset < 34
								? offset + fontSize * 1.2 + 12 + 'px'
								: undefined,
					}"
					:aria-label="$t('player.ui.tabs.network')"
					@click="tab = 'network'"
				>
					{{ networkText }}
				</button>
				<button
					v-if="config['player.ui.progress.enableTag'] && !controls"
					type="button"
					class="time"
					:class="[position, { active: tab === 'time' }]"
					:aria-label="$t('player.ui.tabs.time')"
					:style="{ fontSize: fontSize + 'px', '--offset': offset + 'px' }"
					@click="tab = 'time'"
					@pointerdown="startDrag"
					@pointermove="move"
					@lostpointercapture="drag = undefined"
				>
					08:38/23:14
				</button>
			</div>
		</foreignObject>
	</svg>
</template>
<script setup lang="ts">
import { computed, onActivated, onDeactivated, ref, watch } from "vue";
import useConfigStore from "../../util/config";
import PlayerControlsPreview from "../PlayerControlsPreview.vue";
import PlayerLandscape from "./PlayerLandscape.vue";
import type { Config } from "@/defaultConfig";
type Position = Config["player.ui.progress.tagPosition"];
const config = useConfigStore();
const tab = defineModel<"progress" | "time" | "network" | "ending" | "zoom">({ required: true });
defineProps<{ height: number; fontSize: number; offset: number; position: Position }>();
const emit = defineEmits<{ move: [position: Position, offset: number] }>();
const hover = ref(false);
const controls = computed(
	() =>
		tab.value === "network" &&
		(config["other.playerNetworkSpeed.mode"] === "controls" || (hover.value && config["other.playerNetworkSpeed.mode"] === "both")),
);
const speed = ref(0.75);
const traffic = ref(128);
const networkText = computed(() => {
	const rate =
		config["other.playerNetworkSpeed.unit"] === "auto" ? (speed.value * 1024).toFixed(2) + " KB/s" : speed.value.toFixed(2) + " MB/s";
	return config["other.playerNetworkSpeed.trackPageTraffic"] ? rate + " " + traffic.value.toFixed(2) + " MB" : rate;
});
let timer: number;
onActivated(() => {
	timer = window.setInterval(() => {
		if (config["other.playerNetworkSpeed.mode"] === "off") return;
		speed.value = 0.2 + Math.random() * 0.78;
		traffic.value += speed.value;
	}, 1200);
});
onDeactivated(() => {
	window.clearInterval(timer);
	resetZoom();
});

const zoomEnabled = computed(() => tab.value === "zoom" && config["player.ui.enableVideoZoom"]);
const zoom = ref(1);
const panX = ref(0);
const panY = ref(0);
let panStart: { x: number; y: number } | undefined;
watch(zoomEnabled, resetZoom);

function resetZoom() {
	zoom.value = 1;
	panX.value = panY.value = 0;
	panStart = undefined;
}

function setPan(x: number, y: number) {
	const maxX = (854 * (zoom.value - 1)) / 2;
	const maxY = (480 * (zoom.value - 1)) / 2;
	panX.value = Math.max(-maxX, Math.min(maxX, x));
	panY.value = Math.max(-maxY, Math.min(maxY, y));
}

function zoomScene(event: WheelEvent) {
	if (!event.deltaY || event.ctrlKey) return;
	event.preventDefault();
	const next = Math.max(1, Math.min(4, zoom.value - Math.sign(event.deltaY) * 0.125));
	if (next === zoom.value) return;
	const screen = (event.currentTarget as HTMLElement).parentElement!;
	const bounds = screen.getBoundingClientRect();
	const focalX = ((event.clientX - bounds.left) / bounds.width - 0.5) * screen.clientWidth;
	const focalY = ((event.clientY - bounds.top) / bounds.height - 0.5) * screen.clientHeight;
	const ratio = next / zoom.value;
	zoom.value = next;
	setPan(panX.value * ratio + focalX * (1 - ratio), panY.value * ratio + focalY * (1 - ratio));
}

function startPan(event: PointerEvent) {
	if (zoom.value === 1 || !event.isPrimary || event.button !== 0) return;
	const area = event.currentTarget as HTMLElement;
	const scale = area.getBoundingClientRect().width / area.clientWidth;
	panStart = { x: event.clientX / scale - panX.value, y: event.clientY / scale - panY.value };
	area.setPointerCapture(event.pointerId);
}

function pan(event: PointerEvent) {
	const area = event.currentTarget as HTMLElement;
	if (!panStart || !area.hasPointerCapture(event.pointerId)) return;
	const scale = area.getBoundingClientRect().width / area.clientWidth;
	setPan(event.clientX / scale - panStart.x, event.clientY / scale - panStart.y);
}

let drag: { x: number; y: number; startX: number; startY: number } | undefined;
function startDrag(event: PointerEvent) {
	if (!event.isPrimary || event.button !== 0) return;
	const button = event.currentTarget as HTMLElement;
	const rect = button.getBoundingClientRect();
	drag = { x: event.clientX - rect.left, y: event.clientY - rect.top, startX: event.clientX, startY: event.clientY };
	button.setPointerCapture(event.pointerId);
	tab.value = "time";
}
function move(event: PointerEvent) {
	const button = event.currentTarget as HTMLElement;
	if (!drag || !button.hasPointerCapture(event.pointerId) || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4)
		return;
	const screen = button.parentElement!;
	const bounds = screen.getBoundingClientRect();
	const scale = bounds.width / screen.clientWidth;
	const left = (event.clientX - bounds.left - drag.x) / scale;
	const top = (event.clientY - bounds.top - drag.y) / scale;
	const right = screen.clientWidth - left - button.offsetWidth;
	const bottom = screen.clientHeight - top - button.offsetHeight;
	// The player uses one inset for both axes. Project the drag onto the nearest corner's diagonal.
	const offset = (Math.min(left, right) + Math.min(top, bottom)) / 2;
	emit("move", `${top < bottom ? "top" : "bottom"}-${left < right ? "left" : "right"}`, Math.max(0, Math.min(200, Math.round(offset))));
}
</script>
<style scoped lang="scss">
@use "../../../../assets/player-icons" as icons;

.interface-preview {
	display: block;
	isolation: isolate;
	overflow: hidden;
	border-radius: 9px;
	background: #211f42;
	user-select: none;
	&.has-progress {
		border-radius: 9px 9px 0 0;
	}
	.screen {
		position: relative;
		width: 100%;
		height: 100%;
	}
	.scene {
		position: absolute;
		transform-origin: center;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.zoom-area {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 200px;
		height: 200px;
		display: grid;
		place-items: center;
		background: #ffffff30;
		border-radius: 8px;
		cursor: zoom-in;
		&:not(.zoomed)::before {
			content: "";
			width: 64px;
			height: 64px;
			background: icons.$video-zoom center / contain no-repeat;
			opacity: 0.58;
		}
		&:hover {
			background: #ffffff48;
		}
		&.zoomed {
			width: 100%;
			height: 100%;
			background: transparent;
			touch-action: none;
			cursor: grab;
			&:active {
				cursor: grabbing;
			}
		}
	}
	button {
		border: 0;
		padding: 0;
		background: none;
		color: white;
		cursor: pointer;
		&:focus-visible {
			outline: 2px solid white;
			outline-offset: -2px;
		}
	}
	.time,
	.network {
		position: absolute;
		font:
			13px/1.2 "Courier New",
			monospace;
		text-shadow: 0 1px 3px #000;
		border-radius: 5px;
		padding: 4px 6px;
		white-space: nowrap;
		&:hover,
		&.active {
			outline: 2px solid #ecd3ff;
			outline-offset: -2px;
			background: #24183b99;
		}
	}
	.time {
		touch-action: none;
		cursor: grab;
		background: #0005;
		max-width: 100%;
		&:active {
			cursor: grabbing;
		}
		&.top-left,
		&.top-right {
			top: var(--offset);
		}
		&.bottom-left,
		&.bottom-right {
			bottom: var(--offset);
		}
		&.top-left,
		&.bottom-left {
			left: var(--offset);
		}
		&.top-right,
		&.bottom-right {
			right: var(--offset);
		}
	}
	.network {
		right: 8px;
		bottom: 8px;
	}
	.control-speed {
		margin-left: auto;
		font:
			12px "Courier New",
			monospace;
	}
	.progress {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: max(24px, var(--height));
		display: flex;
		align-items: flex-end;
		&::before {
			content: "";
			width: 37%;
			height: var(--height);
			background: linear-gradient(to right, #f03 80%, #ff2791);
			border-radius: 0 10px 10px 0;
		}
		&:hover::before,
		&.active::before {
			box-shadow: 0 0 8px #ff4a88;
		}
	}
	.ending {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12%;
		pointer-events: none;
		button {
			pointer-events: auto;
			position: relative;
			width: 28%;
			max-width: 190px;
			overflow: hidden;
			border-radius: 8px;
			outline: 2px solid #fff9;
			transition: opacity 0.2s;
			svg {
				display: block;
				width: 100%;
			}
			span {
				position: absolute;
				right: 5px;
				bottom: 5px;
				background: #000b;
				padding: 2px 4px;
				border-radius: 3px;
				font-size: 11px;
			}
			&:first-child svg {
				transform: scaleX(-1);
				filter: hue-rotate(150deg);
			}
			&:last-child {
				width: 68px;
				border-radius: 50%;
				background: linear-gradient(135deg, #ff927a, #e81c63);
			}
		}
		&.faded button:not(:hover):not(:focus-visible) {
			opacity: 0.3;
		}
	}
}
</style>
