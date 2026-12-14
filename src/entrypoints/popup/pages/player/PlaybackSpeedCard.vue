<template>
	<section id="player-speed-button">
		<h2>{{ $t("player.playbackSpeed.title") }}</h2>
		<div class="card">
			<SettingSwitch
				v-model="config['player.settings.saveSpeed']"
				label-key="player.playbackSpeed.checkbox.save"
				help="player-speed-button-save"
			/>
			<SettingSwitch v-model="config['player.settings.saveSpeedByChannel']" label-key="player.playbackSpeed.checkbox.saveByChannel" />
			<label class="form-item">
				<input type="checkbox" v-model="config['player.settings.keepMusicVideosAtNormalSpeed']" />
				<i18n-t keypath="player.playbackSpeed.checkbox.keepMusicVideosAtNormalSpeed" tag="span">
					<template #speed><bdi dir="ltr">1×</bdi></template>
				</i18n-t>
				<DocsHelpLink anchor="player-speed-button-music" />
			</label>
			<SettingSwitch
				v-model="config['player.settings.autoPitchForMusic']"
				label-key="player.playbackSpeed.checkbox.autoPitchForMusic"
				:disabled="!config['player.ui.enableSpeedButtons'] || !config['player.ui.showPitchButton']"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>
