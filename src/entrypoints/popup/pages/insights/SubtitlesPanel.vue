<template>
	<MediaPanel :section="section">
		<MediaItems :section="section" />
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
import { computed, ref } from "vue";
import FilterBar from "./FilterBar.vue";
import MediaPanel from "./MediaPanel.vue";
import MediaItems from "./MediaItems.vue";
import type { MediaSection } from "./types";
const props = defineProps<{ section: MediaSection; languages: { code: string; name: string }[] }>();
const query = ref("");
const matches = computed(() => {
	const term = query.value.toLowerCase();
	return props.languages.filter((l) => (l.code + " " + l.name).toLowerCase().includes(term));
});
</script>
<style lang="scss" scoped>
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
