<template>
	<section class="lyrics">
		<div class="toolbar">
			<select v-model="mode" :disabled="busy || !original" :aria-label="$t('translate.subtitle.select.mode')" @change="load">
				<option value="original">{{ $t("insights.label.export.original") }}</option>
				<option value="translationOnly">{{ $t("translate.subtitle.select.option.translationOnly") }}</option>
				<option value="bilingual">{{ $t("translate.subtitle.select.option.bilingual") }}</option>
			</select>
			<button type="button" :disabled="!text || busy" @click="copy">{{ $t("insights.label.export.copy") }}</button>
			<button type="button" :disabled="!text || busy" @click="downloadText(filename, text, 'text/plain;charset=utf-8')">
				{{ $t("insights.label.export.download") }} TXT
			</button>
		</div>
		<small v-if="source">{{ source }}</small>
		<p role="status" v-if="busy || message || !text">
			{{
				busy
					? $t("insights.label.raw.loading")
					: message || $t(failed ? "insights.label.dashboard.unavailable" : "insights.label.export.noLyrics")
			}}
		</p>
		<div class="lines" v-if="text && !busy" dir="auto">{{ text }}</div>
	</section>
</template>
<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { copyText, downloadText, useFeedback } from "../../util/feedback";
const props = defineProps<{ tabId: number; videoId: string; title: string }>();
const { t } = useI18n();
const mode = ref("original");
const busy = ref(false);
const failed = ref(false);
const original = ref("");
const source = ref("");
const translated = ref<string[]>([]);
const { message, show } = useFeedback(2400);
const filename = computed(
	() =>
		Array.from(props.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_"))
			.slice(0, 54)
			.join("") +
		"." +
		props.videoId +
		"." +
		mode.value +
		".txt",
);
const text = computed(() => {
	if (mode.value === "original") return original.value;
	if (!translated.value.length) return "";
	if (mode.value === "translationOnly") return translated.value.join("\n");
	return original.value
		.split("\n")
		.map((line, i) => (line.trim() && line.trim() !== translated.value[i]?.trim() ? line + "\n" + translated.value[i] : line))
		.join("\n");
});
async function copy() {
	show(t((await copyText(text.value)) ? "insights.label.dashboard.copied" : "insights.label.dashboard.failed"));
}
async function load() {
	if (original.value && (mode.value === "original" || translated.value.length)) return;
	failed.value = false;
	busy.value = true;
	try {
		const result = await browser.tabs.sendMessage(props.tabId, {
			action: "getInsightsLyrics",
			payload: { videoId: props.videoId, translate: mode.value !== "original" },
		});
		if (result?.videoId !== props.videoId || result.error) throw new Error("Lyrics unavailable");
		original.value = result.original;
		source.value = result.source || "";
		translated.value = result.translated || [];
	} catch {
		failed.value = true;
	} finally {
		busy.value = false;
	}
}
onMounted(load);
</script>
<style scoped lang="scss">
.lyrics {
	padding: 14px;
	.toolbar {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		align-items: center;
		margin-bottom: 12px;
		select,
		button {
			border-radius: 8px;
			border: 1px solid var(--settings-divider);
			background: var(--settings-surface);
			color: var(--settings-text);
			padding: 7px 10px;
			font: inherit;
			cursor: pointer;
			&:disabled {
				opacity: 0.5;
				cursor: default;
			}
			&:hover:not(:disabled) {
				background: var(--settings-hover);
			}
		}
		select {
			margin-inline-end: auto;
		}
	}
	small {
		color: var(--settings-muted);
	}
	.lines {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		line-height: 1.75;
		margin-top: 14px;
		unicode-bidi: plaintext;
	}
}
</style>
