<template>
	<div class="grouped-settings">
		<SettingsPreview video>
			<div class="caption-preview">
				<svg viewBox="0 0 864 486" aria-hidden="true"><PlayerLandscape /></svg>
				<div class="captions">
					<span v-if="config['translate.enable.timedtext']" :lang="example.lang" dir="auto">{{ example.translated.sunset }}</span>
					<span v-if="!config['translate.enable.timedtext'] || config['translate.timedtext.mode'] === 'bilingual'" dir="auto">{{
						example.source.sunset
					}}</span>
				</div>
			</div>
		</SettingsPreview>
		<section>
			<h2>{{ $t("translate.subtitle.title") }}</h2>
			<div id="translate-subtitle" class="card">
				<SettingSwitch
					v-model="config['translate.enable.timedtext']"
					label-key="translate.subtitle.checkbox.timedtext"
					help="translate-subtitle-enable"
				/>
				<div class="form-item mode">
					<span>{{ $t("translate.subtitle.select.mode") }}</span>
					<SettingsTabs
						v-model="config['translate.timedtext.mode']"
						:items="['bilingual', 'translationOnly']"
						:disabled="!config['translate.enable.timedtext']"
						:label="$t('translate.subtitle.select.mode')"
						v-slot="{ item }"
						>{{ $t("translate.subtitle.select.option." + item) }}</SettingsTabs
					>
				</div>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import PlayerLandscape from "../../components/player/PlayerLandscape.vue";
import SettingsTabs from "../../components/SettingsTabs.vue";
import useConfigStore from "../../util/config";
import { useTranslationPreview } from "./preview";
const config = useConfigStore();
const example = useTranslationPreview();
</script>
<style scoped lang="scss">
.caption-preview {
	position: relative;
	border-radius: 10px;
	overflow: hidden;
	svg {
		width: 100%;
		display: block;
	}
	.captions {
		position: absolute;
		inset: auto 5% 9%;
		display: grid;
		justify-items: center;
		gap: 2px;
		span {
			background: #000b;
			color: white;
			border-radius: 3px;
			padding: 2px 6px;
			text-align: center;
			font-size: clamp(11px, 6.25cqh, 15px);
			line-height: 1.4;
			overflow-wrap: anywhere;
		}
	}
}
.form-item.mode {
	cursor: default;
	.settings-tabs {
		margin: 0;
		width: 52%;
		font-size: 13px;
	}
}
</style>
