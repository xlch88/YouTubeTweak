<template>
	<div v-if="section.columns" class="regions">
		<FilterBar v-model="query" :label="$t('insights.label.dashboard.search')">
			<span v-if="section.message">{{ section.message }}</span>
		</FilterBar>
		<section v-for="column in columns" :key="column.key" :class="{ restricted: column.key === 'unavailableRegions' }">
			<h3>{{ $t("insights.label.lists." + column.key) }} · {{ column.items.length }}</h3>
			<ul class="insights-code-grid">
				<li v-for="item in column.items" :key="item.key">
					<b>{{ item.meta[0] }}</b>{{ item.title }}
				</li>
			</ul>
		</section>
		<p v-if="!columns.length">{{ $t("insights.label.dashboard.empty") }}</p>
	</div>
	<p v-else>{{ $t("insights.label.dashboard.empty") }}</p>
</template>
<script setup lang="ts">
import FilterBar from "./FilterBar.vue";
import { computed, ref } from "vue";
import type { MediaSection } from "./types";
const props = defineProps<{ section: MediaSection }>();
const query = ref("");
const columns = computed(() => {
	const term = query.value.toLowerCase();
	return (
		props.section.columns
			?.map((column) => ({
				...column,
				items: column.items.filter((item) => (item.meta[0] + " " + item.title).toLowerCase().includes(term)),
			}))
			.filter((column) => column.items.length)
			.reverse() ?? []
	);
});
</script>
<style scoped lang="scss">
.regions {
	padding: 0 16px 12px;
	.filter-bar {
		color: var(--settings-success);
	}
	section {
		h3 {
			margin: 0;
			padding: 7px 10px;
			background: var(--settings-bg);
			color: var(--settings-muted);
			font-size: 12px;
			border-radius: 6px;
		}
		ul {
			margin: 6px 0 12px;
		}
		li {
			padding: 6px;
		}
		b {
			font-weight: 600;
			color: var(--settings-success);
			background: var(--settings-success-soft);
		}
		&.restricted b {
			color: var(--settings-danger);
			background: var(--settings-danger-soft);
		}
	}
}
p {
	text-align: center;
	color: var(--settings-muted);
	margin: 48px 0;
}
</style>
