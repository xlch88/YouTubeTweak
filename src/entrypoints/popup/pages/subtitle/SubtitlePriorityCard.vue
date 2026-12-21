<template>
	<div class="grouped-settings">
		<div class="mode-tabs">
			<SettingsTabs v-model="mode" :items="tabs" :label="$t('player.subtitles.priority.title')" sliding v-slot="{ item }">
				{{ $t("player.subtitles.priority." + item) }}
			</SettingsTabs>
		</div>
		<SettingsPanels :index="tabs.indexOf(mode)">
			<section v-if="mode === 'simple'">
				<div class="card">
					<SettingSwitch
						v-model="config['player.settings.subtitleTranslation']"
						label-key="player.subtitles.priority.title"
						help="player-subtitle-mode"
					/>
					<template v-if="config['player.settings.subtitleTranslation']">
						<div class="form-item mode">
							<span>{{ $t("translate.subtitle.select.mode") }}</span>
							<SettingsTabs
								v-model="displayMode"
								:items="['bilingual', 'translationOnly']"
								:label="$t('translate.subtitle.select.mode')"
								sliding
								v-slot="{ item }"
							>
								{{ $t("translate.subtitle.select.option." + item) }}
							</SettingsTabs>
						</div>
						<TranslationTarget subtitle />
						<SettingSwitch
							v-model="config['player.settings.subtitlePreferNative']"
							label-key="player.subtitles.priority.preferNative"
						/>
					</template>
				</div>
				<h2>{{ $t("player.subtitles.priority.languages") }}</h2>
				<div class="card">
					<SubtitleLanguages setting="player.settings.subtitleSourceLanguages" :choices="choices" />
				</div>
			</section>
			<section v-else>
				<div class="card">
					<SettingSwitch
						v-model="config['player.settings.secondaryEnabled']"
						label-key="player.subtitles.priority.enableSecondary"
					/>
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
		</SettingsPanels>
	</div>
</template>

<script setup lang="ts">
import SubtitleLanguages from "../../components/player/SubtitleLanguages.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import SettingsPanels from "../../components/SettingsPanels.vue";
import SettingsTabs from "../../components/SettingsTabs.vue";
import TranslationTarget from "../../components/TranslationTarget.vue";
import useConfigStore from "../../util/config";
import { computed, onActivated, shallowRef } from "vue";
import { getActiveTab, watchVideoId } from "../../util/popup";
import { subtitleChoices } from "../../util/subtitleLanguages";

const config = useConfigStore();
const tabs = ["simple", "advanced"] as const;
const mode = computed({
	get: () => (config["player.settings.subtitleCustom"] ? "advanced" : "simple"),
	set: (value: (typeof tabs)[number]) => (config["player.settings.subtitleCustom"] = value === "advanced"),
});
const displayMode = computed({
	get: () => (config["player.settings.subtitleBilingual"] ? "bilingual" : "translationOnly"),
	set: (value: string) => (config["player.settings.subtitleBilingual"] = value === "bilingual"),
});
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
.settings-tabs {
	margin: 0;
}
.mode-tabs {
	position: sticky;
	top: 0;
	z-index: 2;
	margin-block: -14px -10px;
	padding-block: 10px;
	background: var(--settings-bg);
}
section > .card + h2 {
	margin-top: 18px;
}
.mode {
	cursor: default;
	.settings-tabs {
		width: 55%;
	}
}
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
