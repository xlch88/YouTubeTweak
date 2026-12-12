<template>
	<section id="player-video-zoom">
		<div class="card">
			<SettingSwitch
				v-model="config['player.ui.enableVideoZoom']"
				label-key="player.videoZoom.checkbox.enable"
				help="player-video-zoom-wheel"
			/>
		</div>
		<p>{{ $t("player.videoZoom.tips.enable") }}</p>
	</section>
</template>

<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>
