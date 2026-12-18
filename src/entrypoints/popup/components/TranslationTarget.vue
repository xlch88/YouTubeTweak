<template>
	<div class="form-item target">
		<span>{{ $t("comment.context.select.targetLanguage") }}</span>
		<DocsHelpLink v-if="!subtitle" anchor="translate-settings-target-language" />
		<LanguagePicker
			:label="$t('comment.context.select.targetLanguage')"
			:items="targets"
			:selected="selected"
			@select="selected = $event"
		>
			{{ targets.find((item) => item.code === selected)?.name || selected }}
		</LanguagePicker>
	</div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import DocsHelpLink from "./DocsHelpLink.vue";
import LanguagePicker from "./LanguagePicker.vue";
import { languages } from "../util/languages";
import useConfigStore from "../util/config";

const props = defineProps<{ subtitle?: boolean }>();
const config = useConfigStore();
const { locale, t } = useI18n();
const key = computed(() => (props.subtitle ? "player.settings.subtitleTarget" : "comment.targetLanguage"));
const selected = computed({ get: () => config[key.value], set: (code: string) => (config[key.value] = code) });
const targets = computed(() => {
	const names = new Intl.DisplayNames([locale.value], { type: "language" });
	const choices = Object.entries(languages).map(([code, native]) => ({
		code,
		native,
		name: names.of(code === "zh-CN" ? "zh-Hans" : code === "zh-TW" ? "zh-Hant" : code) || native,
	}));
	const auto = t("comment.context.select.option.auto");
	if (!props.subtitle) return [{ code: "auto", name: auto }, ...choices];
	const target = config["comment.targetLanguage"];
	const name = target === "auto" ? auto : (choices.find((item) => item.code === target)?.name ?? target);
	return [{ code: "global", name: t("player.subtitles.priority.follow", { language: name }) }, ...choices];
});
</script>
<style scoped lang="scss">
.target {
	cursor: default;
	:deep(.language-picker) {
		color: var(--settings-muted);
		max-width: 60%;
	}
}
</style>
