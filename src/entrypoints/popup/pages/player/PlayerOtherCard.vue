<template>
	<section id="player-other">
		<div class="card">
			<SettingSwitch
				v-model="config['player.settings.volumeBalance']"
				label-key="player.other.checkbox.volumeBalance"
				help="player-volume-balance"
				described-by="balance-note"
			/>
			<SettingSwitch
				v-model="config['player.settings.nonStop']"
				label-key="player.other.checkbox.nonStop"
				help="player-other-nonstop"
				described-by="nonstop-note"
			/>
		</div>
		<p id="balance-note">{{ $t("player.other.tips.volumeBalance") }}</p>
		<p id="nonstop-note">{{ $t("player.other.tips.nonStop") }}</p>
	</section>
</template>

<script setup lang="ts">
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>
