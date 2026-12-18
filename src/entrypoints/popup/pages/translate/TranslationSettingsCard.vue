<template>
	<div id="translate-settings" class="grouped-settings">
		<section>
			<h2>{{ $t("translate.common.preferences") }}</h2>
			<div class="card">
				<TranslationTarget />
			</div>
			<p>
				{{ $t("translate.common.video") }} · {{ $t("translate.comment.title") }}
				<template v-if="!config['player.settings.subtitleCustom'] && config['player.settings.subtitleTarget'] === 'global'">
					· {{ $t("player.subtitles.title") }}</template
				>
			</p>
		</section>
		<section>
			<h2>{{ $t("comment.context.select.neverTranslate") }}</h2>
			<div class="card">
				<div class="form-item excluded" v-for="{ base, name, native } in excluded" :key="base">
					<span
						>{{ name }} <small v-if="native && native !== name">{{ native }}</small></span
					>
					<RemoveItem :name="name" @click="remove(base)" />
				</div>
				<div class="form-item add">
					<LanguagePicker
						:label="$t('player.subtitles.priority.add')"
						:items="available"
						@select="config['comment.neverTranslateLanguages'] = [...config['comment.neverTranslateLanguages'], $event]"
					>
						<AddIcon />
						<span>{{ $t("player.subtitles.priority.add") }}</span>
					</LanguagePicker>
					<DocsHelpLink anchor="translate-settings-never-translate" />
				</div>
			</div>
			<p>{{ $t("translate.common.skipNote") }}</p>
		</section>
	</div>
</template>
<script setup lang="ts">
import AddIcon from "../../components/AddIcon.vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import RemoveItem from "../../components/RemoveItem.vue";
import LanguagePicker from "../../components/LanguagePicker.vue";
import TranslationTarget from "../../components/TranslationTarget.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import { languages } from "../../util/languages";
import useConfigStore from "../../util/config";
const config = useConfigStore();
const { locale } = useI18n();
const names = computed(() => new Intl.DisplayNames([locale.value], { type: "language" }));
// The injected translator compares only the base language, even for older region-specific preferences.
function baseLanguage(code: string) {
	return code.split(/[-_*]/)[0].toLowerCase();
}
const groups = computed(() => {
	const result = new Map<string, { code: string; name: string; native: string; aliases: string }>();
	for (const [code, native] of Object.entries(languages)) {
		const base = baseLanguage(code);
		const item = result.get(base);
		if (item) {
			item.aliases += " " + code + " " + native + " " + names.value.of(code);
			continue;
		}
		result.set(base, {
			code: languages[base] ? base : code,
			name: names.value.of(base) || base,
			native: new Intl.DisplayNames([base], { type: "language" }).of(base) || native,
			aliases: base + " " + code + " " + native + " " + names.value.of(code),
		});
	}
	return result;
});
const excludedCodes = computed(() => new Set<string>(config["comment.neverTranslateLanguages"].map(baseLanguage)));
const excluded = computed(() =>
	[...excludedCodes.value].map((base) => {
		const item = groups.value.get(base);
		return { base, name: item?.name || base, native: item?.native };
	}),
);
const available = computed(() => [...groups.value.values()].filter((item) => !excludedCodes.value.has(baseLanguage(item.code))));
function remove(base: string) {
	config["comment.neverTranslateLanguages"] = config["comment.neverTranslateLanguages"].filter(
		(code: string) => baseLanguage(code) !== base,
	);
}
</script>
<style scoped lang="scss">
#translate-settings {
	.form-item {
		cursor: default;
	}
	.add :deep(.language-picker) {
		flex: 1;
		color: var(--settings-accent-ink);
		span {
			flex: 1;
			text-align: start;
		}
	}
	.excluded {
		small {
			color: var(--settings-muted);
			font-size: 13px;
			margin-inline-start: 5px;
		}
	}
}
</style>
