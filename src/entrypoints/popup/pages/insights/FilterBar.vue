<template>
	<div class="filter-bar"><input type="search" v-model.trim="query" :placeholder="label" :aria-label="label" /><slot /></div>
</template>
<script setup lang="ts">
defineProps<{ label: string }>();
const query = defineModel<string>({ required: true });
</script>
<style scoped lang="scss">
.filter-bar {
	position: sticky;
	top: 0;
	display: flex;
	align-items: center;
	gap: 12px;
	background: var(--settings-surface);
	padding: 12px 0;
	input {
		width: min(340px, 70%);
	}
}
</style>
