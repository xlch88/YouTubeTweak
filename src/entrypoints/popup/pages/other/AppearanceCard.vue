<template>
	<div id="other-appearance" class="grouped-settings">
		<SettingsPreview compact>
			<div class="logo-preview" aria-hidden="true" dir="ltr">
				<div v-for="theme in ['light', 'dark']" :key="theme" :class="theme">
					<svg :viewBox="'0 0 ' + (iconWidth + (premium ? 120 : 102)) + ' 34'" height="34">
						<PineappleIcon v-if="branding.isSafari" :width="iconWidth" height="34" />
						<template v-else>
							<rect width="48" height="34" rx="10" fill="#ff0033" />
							<path d="M19 9v16l14-8Z" fill="white" />
						</template>
						<text
							:x="iconWidth + 5"
							y="30"
							:textLength="premium ? 114 : 96"
							lengthAdjust="spacingAndGlyphs"
							fill="currentColor"
						>
							{{ premium ? "Premium" : branding.siteName }}
						</text>
					</svg>
					<bdi>{{ countryCode }}</bdi>
				</div>
			</div>
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-model="config['other.premiumLogo.enable']"
					label-key="other.appearance.checkbox.premiumLogo"
					help="other-appearance-premium-logo"
				/>
				<label class="form-item">
					<span>{{ $t("other.appearance.logoCountryCode") }}</span>
					<DocsHelpLink anchor="other-appearance-logo-country-code" />
					<input
						type="text"
						placeholder="Pirates"
						spellcheck="false"
						dir="auto"
						:value="countryCode"
						@input="pending = ($event.target as HTMLInputElement).value"
						@change="config['other.logoCountryCode'] = countryCode"
						@blur="pending = undefined"
					/>
				</label>
			</div>
			<p>{{ $t("other.appearance.hint") }}</p>
		</section>
		<section>
			<div class="card">
				<SettingSwitch v-model="config['other.multiSave']" label-key="other.appearance.multiSave" help="other-multi-save" />
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { computed, ref } from "vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import PineappleIcon from "../../components/PineappleIcon.vue";
import useConfigStore from "../../util/config";
import { branding } from "../../util/popup";

const config = useConfigStore();
const iconWidth = branding.isSafari ? 34 : 48;
const premium = computed(() => config["other.premiumLogo.enable"]);
const pending = ref<string>();
const countryCode = computed(() => pending.value ?? config["other.logoCountryCode"]);
</script>

<style scoped lang="scss">
.logo-preview {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	height: 100%;
	border-radius: 14px;
	overflow: hidden;
	> div {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
		background: white;
		color: #0f0f0f;
		&.dark {
			background: #0f0f0f;
			color: white;
		}
		svg {
			flex: none;
			max-width: 78%;
			text {
				font:
					700 36px Arial,
					sans-serif;
				letter-spacing: -1.8px;
			}
		}
		bdi {
			align-self: center;
			transform: translateY(-16px);
			font-size: 12px;
			margin-left: 4px;
			color: inherit;
			opacity: 0.66;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
			&:empty {
				display: none;
			}
		}
	}
}
.form-item input[type="text"] {
	width: 36%;
	min-width: 0;
	min-height: 28px;
	border: 1px solid transparent;
	background: var(--settings-bg);
	text-align: center;
	font: inherit;
	padding: 3px 8px;
	&:focus {
		background: var(--settings-surface);
		border-color: var(--settings-accent);
	}
}
</style>
