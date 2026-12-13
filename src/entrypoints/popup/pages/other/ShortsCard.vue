<template>
	<div id="other-shorts" class="grouped-settings">
		<SettingsPreview>
			<YouTubePreview class="shorts-preview">
				<div class="layout" :class="{ playback }">
					<div v-if="playback" class="player">
						<VideoThumbnail scene="title" />
						<div class="bar"></div>
						<div class="lines"></div>
					</div>
					<div v-else class="guide">
						<div class="home">
							<svg viewBox="0 0 20 20"><path d="M2 9 10 2l8 7v9h-6v-6H8v6H2Z" /></svg><i />
						</div>
						<Transition name="fold">
							<div v-if="!config['shorts-blocker.enable.menu']" class="entry">
								<PineappleIcon v-if="branding.isSafari" />
								<svg v-else viewBox="0 0 24 24">
									<path :d="logo" fill="none" stroke="currentColor" stroke-width="2" />
									<path d="M10 8.5v7l6-3.5Z" /></svg
								>Shorts
							</div>
						</Transition>
						<div>
							<svg viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.5">
								<path d="M5 2h10M3 5h14M2 8h16v10H2Z" />
								<path d="M9 11v4l4-2Z" fill="currentColor" stroke="none" /></svg
							><i />
						</div>
						<hr />
						<div v-for="i in 5" :key="i"><b /><i /></div>
					</div>
					<div class="content" :key="playback ? 'watch' : 'home'">
						<div v-if="!playback" class="filters"><i v-for="i in 8" :key="i" /></div>
						<Transition name="fold">
							<div class="shelf" v-if="!config[playback ? 'shorts-blocker.enable.watch' : 'shorts-blocker.enable.index']">
								<div class="heading">
									<PineappleIcon v-if="branding.isSafari" />
									<svg v-else viewBox="0 0 24 24">
										<path :d="logo" fill="#ff0033" />
										<path d="M10 8.5v7l6-3.5Z" fill="white" /></svg
									>Shorts<span>⋮</span>
								</div>
								<div class="portraits">
									<div v-for="n in playback ? 3 : 5" :key="n">
										<svg viewBox="0 0 100 150">
											<g v-if="n === 1">
												<rect width="100" height="150" fill="#f9bc91" />
												<circle cx="17" cy="95" r="25" fill="#ffe697" />
												<path fill="#c16b77" d="M0 104 26 96 53 107 86 83 100 93V150H0Z" />
												<path fill="#572e59" d="M0 113 45 128 100 101V150H0Z" />
												<path fill="#bc354b" d="M43 76C37 68 20 50 24 35 30 7 71 6 78 35Q83 50 59 76Z" />
												<path
													fill="#fff2cd"
													d="M46 76C27 40 37 18 51 15 65 18 75 40 56 76H53Q60 34 51 15 42 34 49 76Z"
												/>
												<path fill="#593448" d="M45 80h12l-2 8h-8Z" />
											</g>
											<g v-else-if="n === 2">
												<rect width="100" height="150" fill="#272249" />
												<circle cx="63" cy="60" r="50" fill="#181625" />
												<circle
													v-for="r in [27, 31, 35, 39, 43, 47]"
													:key="r"
													cx="63"
													cy="60"
													:r="r"
													stroke="#373146"
													fill="none"
												/>
												<circle cx="63" cy="60" r="18" fill="#fa7196" />
												<circle cx="63" cy="60" r="4" fill="#272249" />
												<path stroke="#ab8bfa" stroke-width="3" d="M12 25v54l24 12" fill="none" />
												<path
													stroke="#f8a1bb"
													stroke-width="3"
													stroke-linecap="round"
													d="M12 121v6m7-13v20m7-24v28m7-20v12m7-17v22m7-15v8m7-11v14m7-19v24m7-16v8m7-13v18m7-14v10m7-7v4"
												/>
											</g>
											<g v-else-if="n === 3">
												<rect width="100" height="150" fill="#9ed9e2" />
												<circle cx="70" cy="34" r="19" fill="#ffedbd" />
												<path fill="#397389" d="M0 66 36 23 88 88 100 62V150H0Z" />
												<path fill="#fff" d="M14 49 36 23 61 54 39 42 34 52 26 44Z" />
												<path fill="#327572" d="M0 57 61 94 100 63V150H0Z" />
												<path fill="#74c9bf" d="M0 91H100V150H0Z" />
												<path fill="#184751" d="M0 86 20 97 5 105 50 128 100 94V150H0Z" />
												<path stroke="#e0fff3" stroke-width="2" d="M27 97h36m-17 7h24m-40 5h11" />
											</g>
											<g v-else-if="n === 4">
												<rect width="100" height="150" fill="#6453aa" />
												<circle cx="44" cy="55" r="31" fill="#f796a2" />
												<path fill="#372e65" d="M0 48h16v30h12V60h12v33h17V49h14V30h6v19h5v40h18v61H0Z" />
												<path fill="#1b1b41" d="M0 95h18V79h18v40h15V98h18v14h11V62h20v88H0Z" />
												<path
													stroke="#ffce87"
													stroke-dasharray="5 6"
													stroke-width="4"
													d="M6 55v29m55-29v40m8-40v19m-44 13v36m6-25v40m56-70v51m7-40v59"
												/>
											</g>
											<g v-else>
												<rect width="100" height="150" fill="#f7d69f" />
												<path fill="#54c5bf" d="M0 0H100V70Q25 85 0 145Z" />
												<path fill="#188aa5" d="M0 0H100V44Q34 62 0 99Z" />
												<path
													stroke="#fff"
													stroke-width="3"
													fill="none"
													d="M0 139Q30 80 100 68M0 106Q27 65 100 50"
												/>
												<g transform="rotate(22 72 108)">
													<circle cx="72" cy="108" r="21" fill="#fff2de" />
													<path d="M72 108 57 93Q72 78 87 93L57 123Q72 138 87 123Z" fill="#e95d50" />
												</g>
											</g>
										</svg>
										<div class="lines"></div>
									</div>
								</div>
							</div>
						</Transition>
						<div class="regular">
							<div v-for="(scene, i) in scenes" :key="i">
								<VideoThumbnail :scene="scene" />
								<div class="lines"></div>
							</div>
						</div>
					</div>
				</div>
			</YouTubePreview>
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-for="item in controls"
					:key="item.key"
					@mouseenter="playback = item.key === 'watch'"
					@focusin="playback = item.key === 'watch'"
					@change="playback = item.key === 'watch'"
					v-model="config[`shorts-blocker.enable.${item.key}`]"
					:label-key="'other.shorts.checkbox.' + item.label"
					:help="item.anchor"
				/>
			</div>
		</section>
		<section>
			<h2>{{ $t("player.subtitles.title") }}</h2>
			<div class="card">
				<SettingSwitch
					v-model="config['player.settings.shortsCaptionsBottom']"
					label-key="player.subtitles.checkbox.shortsBottom"
				/>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { ref } from "vue";
import YouTubePreview from "../../components/YouTubePreview.vue";
import PineappleIcon from "../../components/PineappleIcon.vue";
import { branding } from "../../util/popup";
import VideoThumbnail from "../../components/VideoThumbnail.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
const config = useConfigStore();
const playback = ref(false);
const logo = "M14.5 1.8a4.2 4.2 0 0 1 4 7.4L16.8 10a4.2 4.2 0 0 1 .5 7.7l-8 4.5a4.2 4.2 0 0 1-4-7.4L7 14a4.2 4.2 0 0 1-.5-7.7Z";
const scenes = ["title", "lake", "sunset", "lake", "sunset", "title", "sunset", "title", "lake"] as const;
const controls = [
	{ key: "index", label: "enableIndex", anchor: "other-shorts-home-search" },
	{ key: "watch", label: "enableWatch", anchor: "other-shorts-watch" },
	{ key: "menu", label: "enableMenu", anchor: "other-shorts-menu" },
] as const;
</script>
<style scoped lang="scss">
.shorts-preview {
	color: #111;
	.layout {
		display: grid;
		max-width: 200cqh;
		margin-inline: auto;
		grid-template-columns: 84px minmax(0, 1fr);
		gap: 14px;
	}
	.guide {
		font-size: 10px;
		> div {
			display: flex;
			gap: 7px;
			align-items: center;
			height: 26px;
			padding: 0 6px;
			border-radius: 6px;
		}
		svg,
		b {
			width: 14px;
			height: 14px;
		}
		.home {
			background: #f1f1f1;
			i {
				background: #84848d;
			}
		}
		hr {
			border: 0;
			border-top: 1px solid #eee;
			margin: 8px 0;
		}
		i,
		b {
			background: #dddde4;
			border-radius: 6px;
		}
		i {
			width: 38px;
			height: 5px;
		}
		b {
			border-radius: 50%;
		}
	}
	.filters {
		display: flex;
		gap: 6px;
		margin: 2px 0 6px;
		i {
			flex: 1;
			background: #eee;
			height: 17px;
			border-radius: 5px;
			&:first-child {
				background: #171717;
				flex: 0.6;
			}
			&:nth-child(3n) {
				flex: 1.5;
			}
		}
	}
	.heading {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 14px;
		font-weight: 700;
		margin-bottom: 6px;
		svg {
			width: 18px;
			height: 18px;
		}
		span {
			margin-inline-start: auto;
		}
	}
	.portraits,
	.regular {
		display: grid;
		gap: 6px;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		:deep(svg) {
			width: 100%;
			display: block;
			border-radius: 6px;
		}
	}
	.portraits {
		padding-bottom: 16px;
	}
	.lines {
		margin: 6px 0;
		height: 14px;
		&::before,
		&::after {
			content: "";
			display: block;
			width: 86%;
			background: #bbbcc6;
			border-radius: 4px;
			height: 5px;
		}
		&::after {
			margin-top: 4px;
			width: 51%;
			background: #e1e1e7;
		}
	}
	.regular {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		> div:nth-child(n + 4) {
			filter: hue-rotate(125deg);
		}
	}
	.playback {
		grid-template-columns: minmax(0, 1fr) 35%;
		.player {
			position: relative;
			align-self: start;
			:deep(svg) {
				display: block;
				width: 100%;
				border-radius: 8px;
			}
			.bar {
				height: 3px;
				background: linear-gradient(to right, #ff0033 42%, #fff6 42%);
				margin: -12px 10px 20px;
				position: relative;
			}
			.lines {
				height: 30px;
				&::before {
					height: 8px;
				}
				&::after {
					margin-top: 9px;
				}
			}
		}
		.portraits {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.regular {
			grid-template-columns: 1fr;
			> div {
				display: grid;
				grid-template-columns: 44% 1fr;
				gap: 6px;
			}
		}
	}
	@container preview (height < 190px) {
		.filters {
			display: none;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.fold-enter-active,
		.fold-leave-active {
			overflow: hidden;
			max-height: var(--shelf-height, 250px);
			transition:
				max-height 0.22s ease,
				opacity 0.2s;
			&.entry {
				--shelf-height: 26px;
			}
		}
		.fold-enter-from,
		.fold-leave-to {
			max-height: 0;
			opacity: 0;
		}
	}
}
</style>
