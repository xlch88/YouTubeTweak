<template>
	<section id="player-quality">
		<h2>{{ $t("player.lockQuality.title") }}</h2>
		<div class="card">
			<SettingSwitch
				v-model="config['player.settings.lockQuality']"
				label-key="player.lockQuality.checkbox.enable"
				help="player-quality-auto-switch"
			/>
			<label class="form-item value-select">
				<span>{{ $t("player.lockQuality.preferred") }}</span>
				<select
					aria-describedby="quality-note"
					:disabled="!config['player.settings.lockQuality']"
					v-model="config['player.settings.lockQuality.value']"
				>
					<option v-for="(name, key) of VideoQuality" :value="key" :key="key">
						{{ name }}
					</option>
				</select>
			</label>
		</div>
		<p id="quality-note">{{ $t("player.lockQuality.tips.quality") }}</p>
	</section>
</template>

<script setup lang="ts">
import { VideoQuality } from "@/defaultConfig";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>
