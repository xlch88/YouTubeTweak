<template>
	<div class="grouped-settings">
		<SettingsPreview>
			<div class="watch-preview">
				<VideoPreviewTitle :translated="config['translate.enable.videoTitle']" />
				<div class="channel">
					<svg viewBox="189 0 486 486" aria-hidden="true"><PlayerLandscape /></svg>
					<div class="owner">
						Slow Trails<small>{{ $t("translate.watch.subscribers", { count: compactNumbers.format(433000) }) }}</small>
					</div>
					<span class="subscribe">{{ $t("translate.watch.subscribe") }}</span>
					<span>
						<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path :d="thumbPath" /></svg>
						393<i></i>
						<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
							<path transform="rotate(180 12 12)" :d="thumbPath" />
						</svg>
					</span>
					<b>
						<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
							<path d="M13 4l9 8-9 8v-5Q6 15 2 20 3 9 13 9Z" />
						</svg>
					</b>
					<b>•••</b>
				</div>
				<div class="description">
					<strong
						>{{ $t("translate.watch.views", { count: compactNumbers.format(220000) }) }}　{{
							relativeTime.format(-3, "year")
						}}　<small>#Sunset #4K</small></strong
					>
					<div class="snippet" :class="{ expanded }">
						<div dir="auto">
							{{ example.source.sunset }} <template v-if="expanded">{{ example.source.lake }}</template>
						</div>
						<div class="translation" dir="auto" :lang="example.lang" v-if="config['translate.enable.videoDescription']">
							{{ example.translated.sunset }} <template v-if="expanded">{{ example.translated.lake }}</template>
						</div>
						<button type="button" :aria-expanded="expanded" @click="expanded = !expanded">
							{{ $t(expanded ? "translate.watch.less" : "translate.watch.more") }}
						</button>
					</div>
					<Transition name="disclosure"
						><details v-if="expanded" open>
							<summary>
								<strong>✦ {{ $t("translate.watch.summary") }}</strong>
								<span v-if="config['translate.enable.videoSummary']" dir="auto" :lang="example.lang">{{
									example.translated.lake
								}}</span>
							</summary>
							<div dir="auto">{{ example.source.lake }}</div>
							<div class="translation" v-if="config['translate.enable.videoSummary']" :lang="example.lang" dir="auto">
								{{ example.translated.lake }}
							</div>
						</details></Transition
					>
				</div>
			</div>
		</SettingsPreview>
		<section id="translate-watch">
			<h2>{{ $t("translate.watch.title") }}</h2>
			<div class="card">
				<SettingSwitch
					v-for="(anchor, key) in anchors"
					:key="key"
					v-model="config[`translate.enable.${key}`]"
					:label-key="'translate.watch.checkbox.' + key"
					:help="anchor"
					@change="key === 'videoSummary' && (expanded = true)"
				/>
			</div>
		</section>
		<section>
			<h2>YouTube Music</h2>
			<div class="card">
				<SettingSwitch v-model="config['translate.enable.lyrics']" label-key="translate.watch.checkbox.lyrics" />
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { ref } from "vue";
import { compactNumbers, relativeTime } from "../../util/i18n";
import PlayerLandscape from "../../components/player/PlayerLandscape.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import VideoPreviewTitle from "./VideoPreviewTitle.vue";
import { useTranslationPreview } from "./preview";
const config = useConfigStore();
const expanded = ref(false);
const thumbPath = "M3 10h4v11H3zM7 10l6-8c3 1 2 4 1 7h6q2 0 1 4l-2 6q-.5 2-3 2H7Z";
const example = useTranslationPreview();
const anchors = {
	videoTitle: "translate-watch-video-title",
	videoDescription: "translate-watch-video-description",
	videoSummary: "translate-watch-video-summary",
};
</script>
<style scoped lang="scss">
.watch-preview {
	background: white;
	padding: 12px;
	border-radius: 14px;
	color: #0f0f0f;
	font-size: 13px;
	line-height: 18px;
	.video-title {
		font-size: 18px;
		:deep(div + div) {
			line-height: 1em;
			padding-bottom: 1px;
		}
	}
	.channel {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 8px 0 12px;
		min-height: 43px;
		> svg {
			flex: none;
			width: 40px;
			height: 40px;
			border-radius: 50%;
			margin-inline-end: 4px;
		}
		.owner {
			min-width: 0;
			white-space: nowrap;
			font-size: 16px;
			line-height: 22px;
			font-weight: 500;
			small {
				display: block;
				overflow: hidden;
				text-overflow: ellipsis;
				color: #606060;
				font-size: 12px;
				line-height: 18px;
				font-weight: 400;
			}
		}
		span,
		b {
			flex: none;
			display: flex;
			align-items: center;
			justify-content: center;
			background: #f2f2f2;
			height: 36px;
			svg {
				fill: none;
				stroke: currentColor;
				stroke-width: 1.6;
			}
		}
		span {
			border-radius: 18px;
			padding: 0 14px;
			gap: 8px;
			font-weight: 500;
			i {
				height: 24px;
				width: 1px;
				background: #ccc;
			}
			&.subscribe {
				background: #0f0f0f;
				color: white;
				margin-inline: 8px auto;
				padding: 0 16px;
			}
		}
		b {
			width: 36px;
			border-radius: 50%;
		}
	}
	.description {
		background: #f2f2f2;
		border-radius: 12px;
		padding: 12px;
		strong {
			font-weight: 500;
			small {
				color: #606060;
				font-size: inherit;
			}
		}
		.snippet {
			position: relative;
			> div:last-of-type {
				padding-inline-end: min(40%, 12em);
			}
			button {
				position: absolute;
				inset-inline-end: 0;
				bottom: 0;
				border: 0;
				background: none;
				padding: 0;
				font: inherit;
				font-weight: 500;
				color: inherit;
				cursor: pointer;
				&:hover {
					text-decoration: underline;
				}
			}
			.translation + button {
				inset-inline-end: 7px;
				bottom: 7px;
			}
		}
		.translation {
			margin-top: 5px;
			padding: 5px;
			border-radius: 10px;
			border: 2px dashed #c4c4c4;
		}
		details {
			border-top: 1px solid #ddd;
			margin-top: 4px;
			padding-top: 2px;
			summary {
				cursor: pointer;
				list-style: none;
				position: relative;
				padding-inline-end: 22px;
				&::after {
					content: "";
					position: absolute;
					inset-inline-end: 5px;
					top: 4px;
					width: 7px;
					height: 7px;
					border: solid currentColor;
					border-width: 0 1.5px 1.5px 0;
					transform: rotate(45deg);
				}
				span {
					display: block;
					margin-inline-start: 8px;
					border-bottom: 1px dashed #c4c4c4;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}
			}
			&[open] summary {
				margin-bottom: 4px;
				span {
					display: none;
				}
				&::after {
					transform: rotate(225deg);
					top: 8px;
				}
			}
		}
	}
	@mixin compact-watch {
		padding-block: 4px;
		.channel {
			margin: 4px 0 6px;
			min-height: 40px;
		}
		.description {
			padding: 6px 10px;
			font-size: 12px;
			line-height: 16px;
			> strong {
				display: none;
			}
			.translation {
				padding: 1px 4px;
				margin-top: 2px;
			}
			.snippet .translation + button {
				bottom: 3px;
			}
		}
	}
	&:has(details) {
		@include compact-watch;
	}
	@container preview (height < 230px) or (width < 480px) {
		@include compact-watch;
		.video-title {
			font-size: 14px;
		}
	}
	@container preview (width < 560px) {
		.channel b {
			display: none;
		}
	}
	@container preview (width < 480px) {
		.channel span:not(.subscribe) {
			display: none;
		}
		.description .snippet > div {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			overflow: hidden;
		}
	}
	@container preview (height < 230px) {
		.channel {
			display: none;
		}
	}
	@container preview (height < 202px) {
		&:has(details) .video-title {
			display: none;
		}
		.description .snippet.expanded {
			> div {
				display: none;
			}
			button {
				position: static;
			}
		}
	}
}
</style>
