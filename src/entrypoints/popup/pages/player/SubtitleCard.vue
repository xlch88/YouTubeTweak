<template>
	<div id="player-subtitle" class="grouped-settings">
		<section>
			<h2>{{ $t("player.subtitles.title") }}</h2>
			<div class="card">
				<SettingSwitch
					v-model="config['player.settings.saveSubtitleStatus']"
					label-key="player.subtitles.checkbox.save"
					help="player-subtitle-save-status"
				/>
				<SettingSwitch
					v-model="config['player.settings.saveSubtitleStatusByChannel']"
					label-key="player.subtitles.checkbox.saveByChannel"
				/>
				<SettingSwitch
					v-model="config['player.settings.saveSubtitleLanguageByVideo']"
					label-key="player.subtitles.checkbox.saveLanguageByVideo"
					help="player-subtitle-save-language"
				/>
			</div>
		</section>
		<section>
			<h2>{{ $t("player.subtitles.priority.title") }}</h2>
			<div class="card"><SubtitleLanguages /></div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import SubtitleLanguages from "../../components/player/SubtitleLanguages.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>
