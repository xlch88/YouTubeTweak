<template>
	<div class="video-title">
		<div dir="auto">{{ example.source[text] }}</div>
		<div v-if="translated" :lang="example.lang" dir="auto">{{ example.translated[text] }}</div>
	</div>
</template>
<script setup lang="ts">
import { useTranslationPreview } from "./preview";
withDefaults(defineProps<{ translated: boolean; text?: "title" | "lake" | "sunset" }>(), { text: "title" });
const example = useTranslationPreview();
</script>
<style scoped lang="scss">
.video-title {
	color: #0f0f0f;
	font-weight: 600;
	line-height: 1.4;
	div {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		overflow: hidden;
		& + div {
			width: fit-content;
			max-width: 100%;
			text-decoration-skip-ink: none;
			text-decoration: underline dashed #c4c4c4 1px;
			text-underline-offset: 3px;
		}
	}
}
</style>
