<template>
	<MediaPanel :section="section">
		<LanguageVersions :video-id="activeVideoId" :tab-id="activeTabId" @update:count="emit('update:count', $event)" />
	</MediaPanel>
</template>
<script setup lang="ts">
import MediaPanel from "./MediaPanel.vue";

import LanguageVersions from "../../components/insights/LanguageVersions.vue";
import type { MediaSection } from "./types";
defineProps<{ section: MediaSection; activeVideoId: string; activeTabId: number | null }>();
const emit = defineEmits<{ "update:count": [count: number] }>();
</script>
