<template>
	<div class="player-preview" :class="{ separated: below }" dir="ltr">
		<div class="timeline" aria-hidden="true"></div>
		<div class="controls">
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l13-8Z" /></svg>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l11-7ZM17 5h2v14h-2Z" /></svg>
			<slot v-if="!below" name="left" />
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M2 9h4l5-4v14l-5-4H2Z" />
				<path fill="none" stroke="currentColor" stroke-width="2" d="M14 8a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14" />
			</svg>
			<span aria-hidden="true"><slot name="time">1:24 / 4:00</slot></span>
			<div class="center"><slot v-if="!below" /></div>
			<slot name="right">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path
						fill-rule="evenodd"
						d="M10 2h4l.7 2.4 2 .9 2.3-1.1 2.8 3.7-1.7 2v4.2l1.7 2-2.8 3.7-2.3-1.1-2 .9L14 22h-4l-.7-2.4-2-.9L5 19.8l-2.8-3.7 1.7-2V9.9l-1.7-2L5 4.2l2.3 1.1 2-.9ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0"
					/>
				</svg>
				<slot v-if="!below" name="beforeFullscreen" />
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path fill="none" stroke="currentColor" stroke-width="2" d="M4 11V4h7M4 4l7 7m9 2v7h-7m7 0-7-7" />
				</svg>
			</slot>
		</div>
		<div v-if="below" class="controls below">
			<slot name="left" />
			<slot />
			<slot name="beforeFullscreen" />
		</div>
	</div>
</template>

<script setup lang="ts">
defineProps<{ below?: boolean }>();
</script>

<style lang="scss" scoped>
.player-preview {
	background: linear-gradient(160deg, #454659, #1c1d26 85%);
	border-radius: 14px;
	color: white;
	overflow-x: auto;

	&:not(.overlay) {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		height: 100%;
		padding: 4px 14px;
		&.separated {
			--bar-height: 44px;
			background-size: 100% calc(100% - var(--bar-height));
			background-repeat: no-repeat;
			padding-bottom: 0;
		}
		@container preview (height < 90px) {
			.timeline {
				margin-bottom: 6px;
			}
			.controls :deep(.button-group button) {
				height: 25px;
			}
		}
		@container preview (width < 560px) {
			.controls {
				gap: 6px;
				> span,
				> svg:nth-child(2) {
					display: none;
				}
			}
		}
		@container preview (width < 430px) {
			.controls {
				> svg {
					display: none;
				}
			}
		}
	}

	&.separated {
		.timeline {
			margin-bottom: 6px;
		}
		.controls.below {
			flex: 0 0 var(--bar-height);
			margin: 4px -14px 0;
			padding-inline: 8px;
			justify-content: space-between;
			overflow-x: auto;
			background: #f7f5fa;
			color: #0f0f0f;

			:deep(.button-group) {
				background: #ebe6f2;
				border-radius: 20px;
				padding: 3px 4px;
				gap: 2px;
			}
			:deep(button) {
				height: 30px;
				border-radius: 16px;
				color: inherit;
				&[aria-pressed="false"] {
					color: #938d9b;
				}
				&:is(:hover, :focus-visible, .highlight) {
					color: var(--settings-highlight);
					background: var(--settings-accent-soft);
				}
			}
		}
	}

	&.overlay {
		position: absolute;
		inset: auto 0 0;
		padding: 24px 12px 6px;
		border-radius: 0;
		background: linear-gradient(transparent, #000b);

		.timeline {
			margin-bottom: 4px;
		}

		.controls {
			gap: 9px;
		}
	}

	.timeline {
		flex: none;
		height: 3px;
		background: linear-gradient(to right, #ff315c 35%, #ffffff50 35%);
		margin-bottom: 10px;
		border-radius: 2px;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 36px;
		font:
			12px Arial,
			sans-serif;
		white-space: nowrap;

		> svg {
			width: 19px;
			flex: none;
			fill: currentColor;
		}

		.center {
			flex: 1;
			display: flex;
			justify-content: center;
			overflow-x: auto;
		}

		:deep(.button-group) {
			display: flex;
			align-items: center;
			padding: 2px;
			border-radius: 8px;
			background: #ffffff14;
		}

		:deep(button) {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			min-width: 36px;
			height: 32px;
			border: 0;
			border-radius: 6px;
			background: transparent;
			color: white;

			&:enabled {
				cursor: pointer;
			}

			&[aria-pressed="false"] {
				color: #ffffff75;
			}

			&:hover,
			&:focus-visible,
			&.highlight {
				color: var(--settings-accent-ink);
				background: var(--settings-accent-soft);
			}
		}
	}
}
</style>
