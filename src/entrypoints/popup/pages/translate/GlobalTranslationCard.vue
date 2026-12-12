<template>
	<div class="grouped-settings">
		<SettingsPreview>
			<div class="list-preview">
				<article v-for="video in videos" :key="video.text">
					<div class="thumbnail">
						<VideoThumbnail :scene="video.text" />
						<strong>{{ video.duration }}</strong>
					</div>
					<div>
						<VideoPreviewTitle :text="video.text" :translated="config['translate.enable.videoListTitle']" />
						<div>{{ video.channel }}</div>
						<div class="stats">
							<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
								<path d="M2 1.5 10 6l-8 4.5Z" fill="none" stroke="currentColor" stroke-linejoin="round" />
							</svg>
							{{ compactNumbers.format(video.views) }}
							<span>{{ relativeTime.format(-video.months, "month") }}</span>
						</div>
					</div>
				</article>
			</div>
		</SettingsPreview>
		<section id="translate-global">
			<h2>{{ $t("translate.global.title") }}</h2>
			<div class="card">
				<SettingSwitch
					v-model="config['translate.enable.videoListTitle']"
					label-key="translate.global.checkbox.videoListTitle"
					help="translate-global-video-list-title"
				/>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { compactNumbers, relativeTime } from "../../util/i18n";
import VideoThumbnail from "../../components/VideoThumbnail.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import VideoPreviewTitle from "./VideoPreviewTitle.vue";
const config = useConfigStore();
const videos = [
	{ text: "title", duration: "4:18", channel: "Slow Trails", views: 220000, months: 9 },
	{ text: "lake", duration: "12:06", channel: "Golden Hour", views: 83000, months: 3 },
	{ text: "sunset", duration: "1:30:00", channel: "Nightfall Radio", views: 1560000, months: 1 },
] as const;
</script>
<style scoped lang="scss">
.list-preview {
	display: grid;
	article {
		display: flex;
		align-items: flex-start;
		gap: 9px;
		> div:last-child {
			min-width: 0;
		}
	}
	gap: 6px;
	padding: 10px 14px;
	background: white;
	border-radius: 14px;
	color: #606060;
	font-size: 11px;
	line-height: 1.5;
	.thumbnail {
		position: relative;
		flex: 0 0 min(36%, 120px);
		:deep(svg) {
			display: block;
			width: 100%;
			border-radius: 8px;
		}
		strong {
			position: absolute;
			bottom: 4px;
			right: 4px;
			color: white;
			background: #000b;
			padding: 0 4px;
			border-radius: 4px;
		}
	}
	.video-title {
		font-size: 12px;
		margin-bottom: 2px;
		:deep(div) {
			-webkit-line-clamp: 1;
		}
	}
	.stats {
		display: flex;
		align-items: center;
		gap: 2px;
		span {
			margin-inline-start: 6px;
		}
	}
	@container preview (height < 238px) {
		article:nth-child(3) {
			display: none;
		}
	}
	@container preview (height < 164px) {
		article:nth-child(2) {
			display: none;
		}
	}
}
</style>
