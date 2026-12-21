<template>
	<div class="grouped-settings">
		<QualityCard />
		<PlaybackSpeedCard />
		<PlayerOtherCard />
		<section id="music-playback">
			<h2>YouTube Music</h2>
			<div class="card">
				<SettingSwitch v-model="config['music.speed']" label-key="player.music.speed" help="player-music-controls" />
				<SettingSwitch
					v-model="config['music.showPitchButton']"
					label-key="player.playbackSpeed.checkbox.showPitchButton"
					:disabled="!config['music.speed']"
				/>
				<SettingSwitch v-model="config['music.saveSpeed']" label-key="player.playbackSpeed.checkbox.save" />
				<SettingSwitch v-model="config['music.wheel']" label-key="player.music.wheel" />
				<SettingSwitch v-model="config['music.saveVolume']" label-key="player.music.saveVolume" />
				<SettingSwitch v-model="config['music.gain']" label-key="player.volumeBooster.checkbox.showControl" />
				<SettingSwitch v-model="config['music.saveGain']" label-key="player.music.saveGain" />
				<SettingSwitch v-model="config['music.disableLeavePrompt']" label-key="player.music.disableLeavePrompt" />
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import QualityCard from "./QualityCard.vue";
import PlaybackSpeedCard from "./PlaybackSpeedCard.vue";
import PlayerOtherCard from "./PlayerOtherCard.vue";

const config = useConfigStore();
</script>
