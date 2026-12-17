<template>
	<div class="grouped-settings">
		<section>
			<h2>{{ $t("player.subtitles.priority.title") }}</h2>
			<div class="card">
				<SettingSwitch v-model="config['player.settings.secondaryEnabled']" label-key="player.subtitles.priority.enableSecondary" />
			</div>
			<div class="priority-columns">
				<div class="card">
					<div class="form-item heading">{{ $t("player.subtitles.style.primary") }}</div>
					<SubtitleLanguages setting="player.settings.subtitleLanguages" :choices="choices" />
				</div>
				<div v-if="config['player.settings.secondaryEnabled']" class="card">
					<div class="form-item heading">{{ $t("player.subtitles.style.secondary") }}</div>
					<SubtitleLanguages setting="player.settings.secondaryLanguages" :choices="choices" />
				</div>
			</div>
		</section>
	</div>
</template>

<script setup lang="ts">
import SubtitleLanguages from "../../components/player/SubtitleLanguages.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import { onActivated, shallowRef } from "vue";
import { getActiveTab, watchVideoId } from "../../util/popup";
import { subtitleChoices } from "../../util/subtitleLanguages";

const config = useConfigStore();
const choices = shallowRef(subtitleChoices());
onActivated(async () => {
	if (import.meta.env.MODE === "demo") return;
	const tab = await getActiveTab().catch(() => undefined);
	if (!tab?.id || !watchVideoId(tab.url)) return;
	const captions = await browser.tabs.sendMessage(tab.id, { action: "getInsightsCaptions" }).catch(() => null);
	choices.value = subtitleChoices(captions?.playerCaptionsTracklistRenderer);
});
</script>

<style scoped lang="scss">
.priority-columns {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
	align-items: start;
	gap: 12px;
	margin-top: 12px;

	.heading {
		cursor: default;
	}
	.subtitle-languages {
		border-top: 1px solid var(--settings-hover);
	}
}
</style>
