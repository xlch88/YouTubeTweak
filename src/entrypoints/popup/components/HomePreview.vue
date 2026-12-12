<template>
	<YouTubePreview>
		<component
			:is="$slots.default ? TransitionGroup : 'div'"
			:tag="$slots.default ? 'div' : undefined"
			class="feed"
			:style="{ '--columns': count }"
		>
			<aside v-if="advert" key="sponsor"><slot /></aside>
			<article v-for="i in count * Math.ceil(count * 0.72)" :key="i">
				<div class="cover">
					<VideoThumbnail :scene="scenes[(i - 1) % scenes.length]" />
					<small>{{ durations[(i - 1) % durations.length] }}</small>
				</div>
				<div class="metadata">
					<i></i>
					<div></div>
				</div>
			</article>
		</component>
	</YouTubePreview>
</template>
<script setup lang="ts">
import { TransitionGroup } from "vue";
import YouTubePreview from "./YouTubePreview.vue";
import VideoThumbnail from "./VideoThumbnail.vue";
defineProps<{ count: number; advert?: boolean }>();
const scenes = ["title", "lake", "sunset"] as const;
const durations = ["4:18", "12:06", "8:32", "21:09", "5:44", "16:25", "9:11"];
</script>
<style scoped lang="scss">
.feed {
	display: grid;
	grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	gap: clamp(3px, calc(36px / var(--columns)), 10px);
	aside {
		grid-column: 2;
		grid-row: 1;
		min-width: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.v-move {
			transition: transform 0.25s ease;
		}
		.v-enter-active {
			transition: opacity 0.22s ease;
		}
		.v-enter-from {
			opacity: 0;
		}
	}
	article {
		container-type: inline-size;
		--avatar: #8c73bc;
		&:nth-of-type(3n + 2) {
			--avatar: #eea35e;
		}
		&:nth-of-type(3n) {
			--avatar: #537da7;
		}
		&:nth-of-type(5n + 4),
		&:nth-of-type(5n) {
			filter: hue-rotate(144deg);
		}
		&:nth-of-type(7n),
		&:nth-of-type(7n + 1):not(:first-of-type) {
			filter: hue-rotate(260deg);
		}
	}
	.cover {
		position: relative;
		overflow: hidden;
		border-radius: min(6cqw, 10px);
		aspect-ratio: 16/9;
		:deep(svg) {
			display: block;
			width: 100%;
		}
		small {
			position: absolute;
			bottom: 4px;
			right: 4px;
			font-size: clamp(8px, 7cqw, 12px);
			padding: 1px 3px;
			border-radius: 3px;
			color: white;
			background: #000b;
		}
	}
	.metadata {
		display: flex;
		gap: 4cqw;
		margin: 5cqw 0;
		align-items: start;
		i {
			width: min(15cqw, 30px);
			aspect-ratio: 1;
			border-radius: 50%;
			background: var(--avatar);
		}
		div {
			flex: 1;
			&::before,
			&::after {
				content: "";
				display: block;
				height: min(4cqw, 8px);
				border-radius: 4px;
				background: #c6c8cf;
				width: 88%;
			}
			&::after {
				margin-top: min(4cqw, 8px);
				width: 55%;
				background: #e3e4e9;
			}
		}
	}
	@container (width < 84px) {
		.cover small {
			display: none;
		}
	}
}
</style>
