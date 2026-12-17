<template>
	<Modal compact :open="!!item" :title="$t('insights.label.export.title')" :busy="busy" @close="$emit('close')">
		<template v-if="item">
			<div class="form-item">
				<span>{{ $t("insights.label.lists.subtitles") }}</span>
				<b dir="auto">{{ item.title }} {{ item.meta[2] }}</b>
			</div>
			<label v-if="targets.length" class="form-item">
				<span>{{ $t("translate.subtitle.select.mode") }}</span>
				<select v-model="mode" :disabled="busy">
					<option value="original">{{ $t("insights.label.export.original") }}</option>
					<option value="translationOnly">{{ $t("translate.subtitle.select.option.translationOnly") }}</option>
					<option value="bilingual">{{ $t("translate.subtitle.select.option.bilingual") }}</option>
				</select>
			</label>
			<div v-if="mode !== 'original'" class="form-item" :inert="busy">
				<span>{{ $t("comment.context.select.targetLanguage") }}</span>
				<LanguagePicker
					:label="$t('comment.context.select.targetLanguage')"
					:items="targets"
					:selected="target"
					@select="target = $event"
				>
					{{ targets.find((l) => l.code === target)?.name }}
				</LanguagePicker>
			</div>
			<SettingsTabs
				v-model="format"
				:items="mode === 'bilingual' ? (['srt', 'vtt', 'txt'] as const) : (['srt', 'vtt', 'txt', 'ass', 'json3'] as const)"
				:label="$t('insights.label.export.format')"
				:disabled="busy"
				v-slot="{ item }"
				>{{ item.toUpperCase() }}</SettingsTabs
			>
			<small dir="auto" class="filename">{{ filename }}</small>
			<div v-if="busy || feedback" role="status">{{ busy ? $t("insights.label.raw.loading") : feedback }}</div>
		</template>
		<template #actions>
			<button type="button" class="action" :disabled="busy" @click="run(true)">{{ $t("insights.label.export.copy") }}</button>
			<button type="button" class="action primary" :disabled="busy" @click="run(false)">
				{{ $t("insights.label.export.download") }}
			</button>
		</template>
	</Modal>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Modal from "../../components/Modal.vue";
import LanguagePicker from "../../components/LanguagePicker.vue";
import SettingsTabs from "../../components/SettingsTabs.vue";
import { copyText, downloadText } from "../../util/feedback";
import useConfigStore from "../../util/config";
import type { MediaListItem, RequestSubtitles } from "./types";
import type { SubtitleRequest } from "@/util/subtitleExport";
import { captionScript } from "@/util/subtitleTracks";

const props = defineProps<{
	item: MediaListItem | null;
	languages: { code: string; name: string }[];
	videoTitle: string;
	request: RequestSubtitles;
}>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useI18n();
const config = useConfigStore();
const mode = ref<SubtitleRequest["mode"]>("original");
const format = ref<SubtitleRequest["format"]>("srt");
const target = ref("");
const feedback = ref("");
const busy = ref(false);
const targets = computed(() =>
	props.item?.details?.isTranslatable === "true" ? props.languages.filter((l) => l.code !== props.item?.meta[0]) : [],
);
const filename = computed(() => {
	const title = Array.from(
		String(props.videoTitle)
			.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
			.trim(),
	)
		.slice(0, 54)
		.join("");
	return [
		title || "video",
		props.item?.meta[0],
		props.item?.details?.kind === "asr" && "asr",
		mode.value === "bilingual" && "dual",
		mode.value !== "original" && target.value,
		format.value,
	]
		.filter(Boolean)
		.join(".");
});

watch(
	() => props.item,
	(item) => {
		if (!item) return;
		const preferred = config["comment.targetLanguage"] === "auto" ? locale.value : config["comment.targetLanguage"];
		const lang = preferred.replace("_", "-");
		target.value =
			(
				targets.value.find((l) => l.code === lang) ||
				targets.value.find((l) => captionScript(l.code) === captionScript(lang)) ||
				targets.value.find((l) => l.code === lang.split("-")[0]) ||
				targets.value.find((l) => l.code === "en") ||
				targets.value[0]
			)?.code || "";
		mode.value = "original";
		feedback.value = "";
	},
);
watch(mode, () => {
	if (mode.value === "bilingual" && (format.value === "ass" || format.value === "json3")) format.value = "srt";
});
watch([mode, target, format], () => (feedback.value = ""));
let disposed = false;
onBeforeUnmount(() => (disposed = true));
async function run(copy: boolean) {
	const item = props.item;
	if (!item || busy.value) return;
	busy.value = true;
	feedback.value = "";
	try {
		const result = await props.request({
			languageCode: item.meta[0],
			vssId: item.meta[1],
			kind: String(item.details?.kind || ""),
			format: copy ? "txt" : format.value,
			mode: mode.value,
			target: target.value,
		});
		if (disposed || props.item !== item) return;
		if (!result || result.error === "changed") feedback.value = t("insights.label.languageVersions.videoChanged");
		else if (result.error === "limited") feedback.value = t("insights.label.languageVersions.blocked");
		else if (!result.text?.trim()) feedback.value = t("insights.label.export.failed");
		else if (copy)
			feedback.value = t((await copyText(result.text)) ? "insights.label.dashboard.copied" : "insights.label.dashboard.failed");
		else {
			downloadText(filename.value, result.text, format.value === "vtt" ? "text/vtt;charset=utf-8" : "text/plain;charset=utf-8");
			emit("close");
		}
	} catch {
		feedback.value = t("insights.label.export.failed");
	} finally {
		busy.value = false;
	}
}
</script>
<style scoped lang="scss">
.form-item {
	padding: 0;
	min-height: 34px;
	b,
	select,
	button {
		max-width: 62%;
		overflow-wrap: anywhere;
	}
}
.settings-tabs {
	margin: 0;
}
.filename {
	overflow-wrap: anywhere;
	color: var(--settings-muted);
}
[role="status"] {
	font-size: 13px;
}
</style>
