<template>
	<div class="mini-preview" :class="{ playing, paused }" :style="{ '--trigger': layout.trigger }">
		<svg viewBox="0 0 1920 1080" aria-hidden="true">
			<defs>
				<clipPath id="mini-frame"><rect width="864" height="486" rx="20" /></clipPath>
				<g id="mini-video" clip-path="url(#mini-frame)">
					<PlayerLandscape />
					<path stroke="#ffffff55" stroke-width="6" d="M24 420h816" />
					<path class="progress" stroke="#ff355d" stroke-width="7" d="M24 420h816" />
					<path fill="white" d="M33 438h7v25h-7Zm13 0h7v25h-7Zm36 7h7l11-8v26l-11-8h-7Z" />
					<path stroke="white" stroke-width="5" fill="none" d="M800 448v-10h10m17 0h10v10m0 6v10h-10m-17 0h-10v-10" />
				</g>
				<g id="mini-caption">
					<rect width="254" height="15" rx="7" fill="#89899e" />
					<rect y="32" width="183" height="11" rx="5" fill="#515164" />
				</g>
			</defs>

			<rect width="1920" height="1080" fill="#20212b" />
			<g class="page" @animationend="playing = false">
				<use href="#mini-video" x="228" y="96" />
				<rect x="228" y="610" width="670" height="25" rx="12" fill="#aaaabc" />
				<circle cx="257" cy="692" r="29" fill="#9e89d8" />
				<use href="#mini-caption" x="308" y="670" />
				<rect x="896" y="667" width="196" height="50" rx="25" fill="#66647e" />
				<rect x="228" y="750" width="864" height="123" rx="18" fill="#373845" />
				<path stroke="#68697b" stroke-linecap="round" stroke-width="14" d="M261 789h755m-755 40h495" />
				<g v-for="n in 12" :key="n" :transform="'translate(228 ' + (n * 136 + 806) + ')'">
					<circle cx="25" cy="24" r="25" :fill="n % 2 ? '#72748c' : '#987ea9'" />
					<rect x="78" y="4" width="170" height="14" rx="7" fill="#9697ac" />
					<path
						stroke="#555669"
						stroke-linecap="round"
						stroke-width="12"
						:d="'M84 47h' + (n % 3 === 0 ? 515 : 727) + 'M84 76h' + (n % 2 ? 315 : 445)"
					/>
				</g>
				<g v-for="n in 14" :key="'side-' + n" :transform="'translate(1140 ' + (96 + (n - 1) * 171) + ')'">
					<rect width="260" height="146" rx="14" :fill="['#48465e', '#534566', '#3e5066'][n % 3]" />
					<path fill="#ffffff45" d="M114 49v48l40-24Z" />
					<use href="#mini-caption" x="282" y="16" />
				</g>
			</g>
			<rect width="1920" height="70" fill="#2a2b38" />
			<PineappleIcon v-if="branding.isSafari" x="57" y="6" width="58" height="58" />
			<template v-else>
				<rect x="48" y="16" width="58" height="38" rx="11" fill="#ff355d" />
				<path fill="white" d="M71 25v20l17-10Z" />
			</template>
			<rect x="123" y="26" width="110" height="18" rx="9" fill="#9293a7" />
			<rect x="671" y="13" width="578" height="44" rx="22" fill="#181922" />
			<circle cx="1845" cy="35" r="21" fill="#ad8be3" />
			<rect class="scroll-thumb" x="1901" y="86" width="8" height="128" rx="4" fill="#88899c" />
			<g
				class="dock"
				:transform="layout.transform"
				@pointerdown="startDrag"
				@pointermove="move"
				@pointerup="endDrag"
				@pointercancel="endDrag"
				@lostpointercapture="endDrag"
			>
				<g class="floating">
					<rect x="-4" y="-4" width="872" height="494" rx="23" fill="#bda8e8" />
					<use href="#mini-video" />
					<g transform="translate(18 18) scale(2.25)" fill="white">
						<circle cx="12" cy="12" r="12" fill="#0e0e10bb" />
						<path :d="closeIcon" transform="translate(5 5) scale(.58)" />
						<g v-if="config['player.miniPlayer.showReturnButton']" transform="translate(344 0)">
							<circle cx="12" cy="12" r="12" fill="#0e0e10bb" />
							<path :d="returnIcon" transform="translate(5 5) scale(.58)" />
						</g>
					</g>
				</g>
			</g>
		</svg>

		<button
			type="button"
			class="play-toggle"
			:aria-label="$t('player.miniPlayer.title') + ' · ' + $t('other.shortcuts.native.togglePlay')"
			:title="$t('other.shortcuts.native.togglePlay')"
			@click="togglePlayback"
		>
			<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
				<path :d="!playing || paused ? 'M7 4v16l13-8Z' : 'M6 5h4v14H6Zm8 0h4v14h-4Z'" />
			</svg>
		</button>
	</div>
</template>

<script setup lang="ts">
import PlayerLandscape from "./PlayerLandscape.vue";
import PineappleIcon from "../PineappleIcon.vue";
import { branding } from "../../util/popup";
import { computed, onActivated, onDeactivated, ref } from "vue";
import { closeIcon, returnIcon } from "@/util/miniPlayerIcons";
import { getMiniPlayerPlacement } from "@/util/miniPlayerPlacement";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const props = defineProps<{ placement?: ReturnType<typeof getMiniPlayerPlacement> }>();
const emit = defineEmits<{ move: [placement: ReturnType<typeof getMiniPlayerPlacement>] }>();
const playing = ref(false);
const paused = ref(false);

onActivated(() => {
	playing.value = !matchMedia("(prefers-reduced-motion: reduce)").matches;
	paused.value = false;
});
onDeactivated(() => {
	playing.value = false;
	drag = undefined;
});

function togglePlayback() {
	if (playing.value) paused.value = !paused.value;
	else {
		paused.value = false;
		playing.value = true;
	}
}

// The 16:9 video ends at y = 582 in the simulated 1920 × 1080 viewport.
const layout = computed(() => {
	const [w, h] = config["player.miniPlayer.size"].split("x").map(Number);
	const offset = props.placement?.["player.miniPlayer.offset"] ?? config["player.miniPlayer.offset"];
	const legacy = typeof offset === "number";
	const x = legacy ? offset : offset.x;
	const y = legacy ? offset : offset.y;
	const position = props.placement?.["player.miniPlayer.position"] ?? config["player.miniPlayer.position"];
	const scale = Math.min(w / 864, h / 486, (1920 - (legacy ? 2 * x : 0)) / 864, (1080 - (legacy ? 2 * y : 0)) / 486);
	const width = Math.max(1, Math.floor(864 * scale));
	const height = (width * 9) / 16;
	const freeX = 1920 - width;
	const freeY = 1080 - height;
	const left = position.endsWith("center")
		? Math.round(freeX / 2)
		: position.endsWith("left")
			? Math.min(x, freeX)
			: Math.max(0, freeX - x);
	const top = position.startsWith("top") ? Math.min(y + (legacy ? 70 : 0), freeY) : Math.max(0, freeY - y);
	return {
		left,
		top,
		width,
		height,
		transform: `translate(${left} ${top}) scale(${width / 864})`,
		trigger: -(582 + Math.min(400, Math.max(0, Number(config["player.miniPlayer.triggerOffset"]) || 0))) + "px",
	};
});

let drag: { id: number; x: number; y: number; scale: number; start: typeof layout.value; moved: boolean } | undefined;

function startDrag(event: PointerEvent) {
	if (event.button !== 0 || drag) return;
	const dock = event.currentTarget as SVGGElement;
	const svg = dock.ownerSVGElement!;
	dock.setPointerCapture(event.pointerId);
	drag = {
		id: event.pointerId,
		x: event.clientX,
		y: event.clientY,
		scale: 1920 / svg.getBoundingClientRect().width,
		start: layout.value,
		moved: false,
	};
}

function move(event: PointerEvent) {
	if (!drag || drag.id !== event.pointerId) return;
	const dx = event.clientX - drag.x;
	const dy = event.clientY - drag.y;
	if (!drag.moved && Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
	drag.moved = true;
	const { left, top, width, height } = drag.start;
	emit(
		"move",
		getMiniPlayerPlacement(
			{
				left: Math.max(0, Math.min(1920 - width, left + dx * drag.scale)),
				top: Math.max(0, Math.min(1080 - height, top + dy * drag.scale)),
				width,
				height,
			},
			1920,
			1080,
		),
	);
}

function endDrag(event: PointerEvent) {
	if (drag?.id === event.pointerId) drag = undefined;
}
</script>

<style lang="scss" scoped>
.mini-preview {
	position: relative;
	border-radius: 9px;
	overflow: hidden;
	background: #20212b;

	> svg {
		display: block;
		width: 100%;
	}

	.play-toggle {
		position: absolute;
		bottom: 6px;
		left: 6px;
		width: 24px;
		height: 24px;
		padding: 4px;
		border: 0;
		border-radius: 50%;
		color: white;
		background: #14121dc9;
		cursor: pointer;

		&:focus-visible {
			outline: 2px solid var(--settings-accent);
		}
	}

	.dock {
		cursor: grab;
		touch-action: none;
		&:active {
			cursor: grabbing;
		}
	}

	.page {
		transform: translateY(calc(var(--trigger) - 365px));
	}
	.scroll-thumb {
		transform: translateY(820px);
	}
	.floating {
		transform-origin: 432px 243px;
	}
	.progress {
		stroke-dasharray: 816;
		stroke-dashoffset: 345;
	}

	&.playing {
		.page {
			animation: scroll-page 4s ease-in-out both;
		}
		.scroll-thumb {
			animation: scroll-thumb 4s ease-in-out both;
		}
		.floating {
			animation: float-video 4s ease-in-out both;
		}
		:deep(.birds) {
			animation: fly 4s linear both;
		}
		.progress {
			animation: progress 4s linear both;
		}

		&.paused :deep(*) {
			animation-play-state: paused;
		}
	}
}

@keyframes scroll-page {
	0%,
	18% {
		transform: translateY(0);
	}
	65% {
		transform: translateY(var(--trigger));
	}
}
@keyframes scroll-thumb {
	0%,
	18% {
		transform: translateY(0);
	}
}
@keyframes float-video {
	0%,
	65% {
		opacity: 0;
		transform: scale(0.84);
		visibility: hidden;
	}
	75%,
	100% {
		opacity: 1;
		transform: scale(1);
		visibility: visible;
	}
}
@keyframes fly {
	from {
		transform: translateX(-125px);
	}
	to {
		transform: translateX(0);
	}
}
@keyframes progress {
	from {
		stroke-dashoffset: 650;
	}
}
</style>
