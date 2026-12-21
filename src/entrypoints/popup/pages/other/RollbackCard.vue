<template>
	<div id="other-rollback" class="grouped-settings">
		<SettingsPreview>
			<YouTubePreview>
				<div
					class="layout"
					:class="{ classic: config['rollback.description'], compact: config['rollback.compactList'] }"
					:style="fixedGap ? { '--preview-gap': bottomGap * 0.5 + 'px' } : undefined"
				>
					<div class="primary">
						<div class="player">
							<VideoThumbnail scene="title" />
							<div class="progress"></div>
						</div>
						<div class="title">
							<strong :class="{ condensed: !config['rollback.titleFont'] }">Sunset by the lake</strong>
							<small v-if="!config['rollback.description']">{{ stats }}</small>
						</div>
						<div class="owner">
							<i /> Slow Trails
							<b>{{ $t("translate.watch.subscribe") }}</b>
							<span>•••</span>
						</div>
						<div class="description">
							<small>{{ stats }}</small>
							<div>The sun is slowly setting.</div>
						</div>
						<div class="comment">
							<i />
							<div class="lines" />
						</div>
					</div>
					<div class="related">
						<div v-for="(scene, index) in scenes" :key="index">
							<VideoThumbnail :scene="scene" />
							<div class="lines" />
						</div>
					</div>
					<div class="menu">
						<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z M10 9l5 3-5 3Z" /></svg>
						<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
						<svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-6 4Z M7 9h10M7 13h6" /></svg>
					</div>
				</div>
			</YouTubePreview>
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-for="(date, key) in {
						description: '2026-12-12',
						compactList: '2026-06-12',
						titleFont: '2026-12-13',
						sidebar: '2026-12-20',
					}"
					:key="key"
					v-model="config[`rollback.${key}`]"
					:label-key="'other.rollback.checkbox.' + key"
					:help="key === 'sidebar' ? 'other-rollback-sidebar' : 'other-rollback-player-layout'"
				>
					<time :datetime="date">{{ date }}</time>
				</SettingSwitch>
			</div>
		</section>
		<section v-if="layoutEnabled">
			<div class="card">
				<label class="form-item value-select">
					<span>{{ $t("other.rollback.spacing") }}</span>
					<select v-model="config['rollback.playerSpacing']">
						<option value="avatar">{{ $t("other.rollback.avatar") }}</option>
						<option value="fixed">{{ $t("other.rollback.fixed") }}</option>
					</select>
				</label>
				<RangeInput
					v-if="fixedGap"
					id="rollback-bottom-gap"
					:label="$t('other.rollback.bottomGap')"
					:min="0"
					:max="1000"
					:value="bottomGap"
					@input="pendingGap = $event"
					@change="setBottomGap"
				/>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import RangeInput from "../../components/RangeInput.vue";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { compactNumbers, relativeTime } from "../../util/i18n";
import SettingSwitch from "../../components/SettingSwitch.vue";
import VideoThumbnail from "../../components/VideoThumbnail.vue";
import YouTubePreview from "../../components/YouTubePreview.vue";
import useConfigStore from "../../util/config";
const config = useConfigStore();
const layoutEnabled = computed(() => config["rollback.description"] || config["rollback.compactList"]);
const fixedGap = computed(() => layoutEnabled.value && config["rollback.playerSpacing"] === "fixed");
const pendingGap = ref<number>();
const bottomGap = computed(() => pendingGap.value ?? config["rollback.bottomGap"]);
function setBottomGap(value: number) {
	pendingGap.value = undefined;
	config["rollback.bottomGap"] = value;
}
const { t } = useI18n();
const stats = computed(
	() => t("translate.watch.views", { count: compactNumbers.value.format(220000) }) + " · " + relativeTime.value.format(-3, "year"),
);
const scenes = ["lake", "sunset", "title", "sunset", "lake", "title", "lake", "sunset", "title", "sunset", "lake"] as const;
</script>
<style scoped lang="scss">
#other-rollback {
	time {
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		color: var(--settings-muted);
	}
}
.layout {
	display: flex;
	max-width: 570px;
	margin: auto;
	color: #111;
	font-size: 11px;
	.primary {
		flex: 1;
		min-width: 0;
		margin-inline-end: 10px;
	}
	.player {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: center;
		height: max(40px, 100cqh - clamp(28px, 16cqh, 38px) - var(--preview-gap, 116px));
		border-radius: 8px;
		overflow: hidden;
		:deep(svg) {
			display: block;
			flex: none;
			width: 100%;
			border-radius: 8px;
		}
		.progress {
			position: absolute;
			inset: auto 10px 10px;
			height: 3px;
			background: linear-gradient(to right, #ff0033 36%, #fff6 36%);
		}
	}
	.title,
	.owner,
	.comment {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 7px 0;
	}
	@container preview (height < 165px) {
		.player,
		.owner,
		.comment {
			display: none;
		}
		.title {
			margin: 3px 0;
		}
	}
	.title {
		justify-content: space-between;
		strong {
			font-size: 13px;
			font-family: Roboto, Arial, sans-serif;
			flex: none;
			transform-origin: left;
			&:dir(rtl) {
				transform-origin: right;
			}
			&.condensed {
				font-weight: 600;
				transform: scaleX(0.9);
			}
		}
	}
	small {
		font-size: 10px;
		font-weight: 500;
	}
	.title small {
		color: #606060;
		text-align: end;
	}
	.owner {
		font-weight: 600;
		i {
			background: linear-gradient(140deg, #ffbf93, #7e5097);
		}
		b {
			font-size: 10px;
			font-weight: 500;
			background: #111;
			color: white;
		}
		span,
		b {
			padding: 4px 9px;
			border-radius: 16px;
		}
		span {
			background: #f2f2f2;
			margin-inline-start: auto;
		}
	}
	i {
		width: 23px;
		height: 23px;
		border-radius: 50%;
		background: #ccc8dd;
	}
	.description {
		background: #f2f2f2;
		border-radius: 7px;
		line-height: 16px;
		max-height: 0;
		overflow: hidden;
		opacity: 0;
		padding: 0 8px;
	}
	.comment {
		padding-top: 7px;
		border-top: 1px solid #eee;
	}
	.lines {
		flex: 1;
		min-width: 0;
		&::before,
		&::after {
			content: "";
			display: block;
			height: 5px;
			border-radius: 4px;
			background: #c4c6d0;
			width: 92%;
		}
		&::after {
			margin-top: 5px;
			background: #e2e2e8;
			width: 65%;
		}
	}
	.related {
		width: 29%;
		> div {
			display: flex;
			align-items: flex-start;
			gap: 6px;
			margin-bottom: 6px;
			:deep(svg) {
				width: 62.5%;
				border-radius: 5px;
			}
			&:nth-child(n + 4) {
				filter: hue-rotate(125deg);
			}
			&:nth-child(n + 7) {
				filter: hue-rotate(240deg);
			}
			.lines {
				margin-top: 3px;
			}
		}
	}
	.menu {
		width: 28px;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		padding-top: 6px;
		svg {
			width: 16px;
			fill: none;
			stroke: currentColor;
			stroke-width: 1.8;
			stroke-linejoin: round;
			stroke-linecap: round;
			&:first-child {
				background: #eee;
				border-radius: 4px;
			}
		}
	}
	&.classic {
		.menu {
			width: 0;
			opacity: 0;
		}
		.description {
			opacity: 1;
			max-height: 60px;
			padding: 6px 8px;
		}
		.related {
			width: 32%;
		}
	}
	&.compact .related {
		width: 22%;
		:deep(svg) {
			width: 42%;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.title strong {
			transition: transform 0.2s ease;
		}
		.related,
		.related :deep(svg),
		.menu,
		.description {
			transition:
				width 0.25s ease,
				opacity 0.2s,
				max-height 0.25s ease,
				padding 0.25s ease;
		}
	}
}
</style>
