<template>
	<div id="other-home" class="grouped-settings">
		<SettingsPreview>
			<HomePreview :count="count" />
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-model="config['index.videoPerRow.enable']"
					label-key="other.index.checkbox.videoPerRow"
					help="other-home-video-per-row"
				/>
				<RangeInput
					id="home-count"
					:label="$t('other.index.title')"
					:min="1"
					:max="15"
					:value="count"
					:disabled="!config['index.videoPerRow.enable']"
					@input="pending = $event"
					@change="save"
				/>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import RangeInput from "../../components/RangeInput.vue";
import { computed, ref } from "vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import HomePreview from "../../components/HomePreview.vue";
import useConfigStore from "../../util/config";
const config = useConfigStore();
const pending = ref<number>();
const count = computed(() => pending.value ?? Math.min(15, Math.max(1, Math.round(config["index.videoPerRow.count"]) || 4)));
function save(next: number) {
	pending.value = undefined;
	config["index.videoPerRow.count"] = next as (typeof config)["index.videoPerRow.count"];
}
</script>
