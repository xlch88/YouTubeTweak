<template>
	<div id="other-anti-ad" class="grouped-settings">
		<SettingsPreview>
			<HomePreview v-if="!merch" class="ad-preview" :count="4" :advert="!config['other.antiAD.enable']">
				<div class="sponsor">
					<svg viewBox="0 0 160 90" aria-hidden="true">
						<rect width="160" height="90" rx="9" fill="#b2e9e0" />
						<circle cx="114" cy="42" r="38" fill="#d4fff3" />
						<g transform="rotate(19 110 44)">
							<path d="M83 54V40a27 27 0 1 1 54 0v14" stroke="#204e58" fill="none" stroke-width="6" />
							<path d="M89 26q21-25 42 0" stroke="#336771" fill="none" stroke-width="9" stroke-linecap="round" />
							<rect x="78" y="44" width="16" height="28" rx="8" fill="#204e58" />
							<rect x="126" y="44" width="16" height="28" rx="8" fill="#204e58" />
							<rect x="87" y="41" width="9" height="34" rx="4" fill="#41717b" />
							<rect x="124" y="41" width="9" height="34" rx="4" fill="#41717b" />
						</g>
						<text x="12" y="36" font-size="15" fill="#164653" font-weight="700">WAVE</text>
						<text x="12" y="52" font-size="12" fill="#164653">Air 2</text>
					</svg>
					<div>
						<strong>{{ $t("other.antiAD.preview.sponsored") }}</strong><span>{{ $t("other.antiAD.preview.visit") }} ↗</span>
					</div>
				</div>
			</HomePreview>
			<div v-else class="watch-preview" aria-hidden="true">
				<svg class="player" viewBox="0 0 864 486" preserveAspectRatio="xMidYMid slice"><PlayerLandscape /></svg>
				<div class="channel"><i />Slow Trails</div>
				<Transition name="shelf">
					<div v-if="!config['other.antiAD.enableMerch']" class="products">
						<div v-for="(price, product) in { shirt: 24, mug: 12, cap: 18 }" :key="product">
							<svg viewBox="0 0 60 60">
								<ellipse cx="30" cy="52" rx="19" ry="2.5" fill="#0001" />
								<g v-if="product === 'shirt'">
									<path fill="#365b5d" d="M20 8 7 15 2 27l11 5 3-6-1 25h30l-1-25 3 6 11-5-5-12-13-7q-10 10-20 0" />
									<path fill="none" stroke="#254145" stroke-width="2" d="M20 9q10 13 20 0M16 48h28M4 25l10 4m32 0 10-4" />
								</g>
								<g v-else-if="product === 'mug'">
									<path d="M44 22q19-1 7 16l-9 3" stroke="#a45538" stroke-width="5" fill="none" />
									<path fill="#cc7751" d="M11 15h35l-2 31q-15 7-31 0Z" />
									<ellipse cx="28.5" cy="15" rx="17" ry="4" fill="#86452d" stroke="#eaa176" stroke-width="2" />
								</g>
								<g v-else>
									<path d="M9 39V30a20 20 0 0 1 40 0l1 9Z" fill="#394770" />
									<path d="M9 39q12-8 41-2l8 8q-11 8-34-1Z" fill="#222d4a" />
									<path d="M29 10q-9 5-9 25" stroke="#222d4a" fill="none" />
								</g>
								<path fill="#fff2da" d="M23 32l6-7 3 4 2-2 4 5Z" />
							</svg>
							<span
								>{{ $t("other.antiAD.preview." + product) }}<b>${{ price }}</b></span
							>
						</div>
					</div>
				</Transition>
				<div class="lines">
					<i />
					<div />
				</div>
			</div>
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-for="item in controls"
					:key="item.key"
					@mouseenter="merch = item.key === 'enableMerch'"
					@focusin="merch = item.key === 'enableMerch'"
					@change="merch = item.key === 'enableMerch'"
					v-model="config[`other.antiAD.${item.key}`]"
					:label-key="'other.antiAD.checkbox.' + item.key"
					:help="item.anchor"
				/>
			</div>
			<p>{{ $t("other.antiAD.tips.enable") }}</p>
		</section>
		<section>
			<h2>{{ $t("other.antiAD.extensions") }}</h2>
			<div class="card">
				<a
					class="form-item extension"
					v-for="ext in extensions"
					:key="ext.key"
					:href="ext.url"
					target="_blank"
					rel="noopener noreferrer"
				>
					<span
						>{{ ext.name }}<small>{{ $t("other.antiAD.tips." + ext.key) }}</small></span
					>
					<svg
						width="17"
						height="17"
						viewBox="0 0 20 20"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
						fill="none"
						aria-hidden="true"
					>
						<path d="M8 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4M11 3h6v6M17 3l-8 8" />
					</svg>
				</a>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { ref } from "vue";
import HomePreview from "../../components/HomePreview.vue";
import PlayerLandscape from "../../components/player/PlayerLandscape.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
const config = useConfigStore();
const merch = ref(false);
const controls = [
	{ key: "enable", anchor: "other-anti-ad-image" },
	{ key: "enableMerch", anchor: "other-anti-ad-merch" },
] as const;
const extensions = [
	{ name: "uBlock Origin", key: "uBlockOrigin", url: "https://ublockorigin.com/" },
	{ name: "SponsorBlock", key: "sponsorBlock", url: "https://sponsor.ajay.app/" },
];
</script>
<style scoped lang="scss">
#other-anti-ad {
	@container preview (height < 168px) {
		.ad-preview {
			:deep(.toolbar) {
				display: none;
			}
			:deep(.feed) {
				max-width: 360cqh;
				margin-inline: auto;
				padding-top: 6px;
			}
		}
	}
	.sponsor {
		svg {
			display: block;
			width: 100%;
		}
		div {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 4px;
			margin-top: 6px;
			font-size: 10px;
			line-height: 1.25;
			color: #161616;
			overflow-wrap: anywhere;
		}
		span {
			color: #075fa5;
			background: #e5f1ff;
			padding: 4px 6px;
			border-radius: 10px;
			text-align: center;
		}
	}
	.watch-preview {
		height: 100%;
		border-radius: 14px;
		background: white;
		padding: 12px 14px;
		overflow: hidden;
		.player {
			display: block;
			width: 100%;
			height: max(0px, 100cqh - 138px);
			border-radius: 8px;
		}
		i {
			display: block;
			width: 24px;
			height: 24px;
			border-radius: 50%;
			background: #457877;
		}
		.channel,
		.lines {
			display: flex;
			align-items: center;
			gap: 8px;
			font-weight: 600;
			margin: 9px 0;
		}
		.products {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 8px;
			> div {
				background: #f6f6f8;
				display: flex;
				align-items: center;
				gap: 8px;
				border-radius: 9px;
				padding: 6px;
				color: #171717;
				font-size: 12px;
				overflow-wrap: anywhere;
			}
			svg {
				width: min(54px, 34cqh);
				flex: none;
			}
			b {
				display: block;
				margin-top: 4px;
			}
		}
		.lines {
			margin-top: 14px;
			i {
				background: #afa1d1;
			}
			div {
				width: 62%;
				height: 6px;
				background: #cacbd1;
				border-radius: 4px;
				box-shadow: 0 11px #ebebee;
			}
		}
		@media (prefers-reduced-motion: no-preference) {
			.shelf-enter-active,
			.shelf-leave-active {
				overflow: hidden;
				max-height: 82px;
				transition:
					max-height 0.22s ease,
					opacity 0.18s;
			}
			.shelf-enter-from,
			.shelf-leave-to {
				max-height: 0;
				opacity: 0;
			}
		}
	}
	.extension {
		text-decoration: none;
		span {
			font-weight: 500;
		}
		small {
			display: block;
			font-weight: 400;
			color: var(--settings-muted);
			font-size: 12px;
		}
		svg {
			color: var(--settings-muted);
		}
	}
}
</style>
