<template>
	<MediaPanel :section="section">
		<p v-if="loading && !section.items.length" role="status">{{ $t("insights.label.raw.loading") }}</p>
		<MediaItems v-else :section="section">
			<template #action="{ item }">
				<button
					type="button"
					class="export"
					:aria-label="$t('insights.label.export.title') + ' · ' + item.title"
					:title="$t('insights.label.export.title')"
					@click="selected = item"
				>
					<svg
						width="18"
						height="18"
						viewBox="0 0 24 24"
						stroke="currentColor"
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="1.8"
						fill="none"
						aria-hidden="true"
					>
						<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
					</svg>
				</button>
			</template>
		</MediaItems>
		<Teleport to="body">
			<SubtitleExportModal
				:item="selected"
				:languages="languages"
				:video-title="videoTitle"
				:request="request"
				@close="selected = null"
			/>
		</Teleport>
		<details v-if="languages.length" class="targets">
			<summary>{{ $t("insights.label.dashboard.targets") }} · {{ languages.length }}</summary>
			<FilterBar v-model="query" :label="$t('insights.label.dashboard.searchLanguage')">
				<span>{{ matches.length }} / {{ languages.length }}</span>
			</FilterBar>
			<ul class="insights-code-grid">
				<li v-for="language in matches" :key="language.code">
					<b>{{ language.code }}</b>{{ language.name }}
				</li>
			</ul>
		</details>
	</MediaPanel>
</template>
<script setup lang="ts">
import SubtitleExportModal from "./SubtitleExportModal.vue";
import { computed, ref, shallowRef, onDeactivated } from "vue";
import FilterBar from "./FilterBar.vue";
import MediaPanel from "./MediaPanel.vue";
import MediaItems from "./MediaItems.vue";

import type { MediaSection, MediaListItem, RequestSubtitles } from "./types";
const props = defineProps<{
	section: MediaSection;
	loading: boolean;
	videoTitle: string;
	request: RequestSubtitles;
	languages: { code: string; name: string }[];
}>();
const selected = shallowRef<MediaListItem | null>(null);
onDeactivated(() => (selected.value = null));
const query = ref("");
const matches = computed(() => {
	const term = query.value.toLowerCase();
	return props.languages.filter((l) => (l.code + " " + l.name).toLowerCase().includes(term));
});
</script>
<style lang="scss" scoped>
.export {
	display: grid;
	place-items: center;
	padding: 5px;
	border: 0;
	background: transparent;
	border-radius: 6px;
	color: var(--settings-muted);
	cursor: pointer;
	&:hover,
	&:focus-visible {
		background: var(--settings-accent-soft);
		color: var(--settings-accent-ink);
	}
}
.targets {
	font-size: 12px;
	summary {
		padding: 12px 18px;
		cursor: pointer;
		font-weight: 600;
		color: var(--settings-accent-ink);
		background: var(--settings-subtle);
	}
	.filter-bar {
		padding: 10px 18px;
		color: var(--settings-muted);
	}
	ul {
		padding: 0 18px 14px;
	}
	li {
		padding: 6px 0;
	}
	b {
		background: var(--settings-bg);
	}
}
</style>
