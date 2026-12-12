<template>
	<button type="button" :aria-label="$t('player.subtitles.priority.remove') + ' ' + name">
		<svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
			<path d="M3 8h10" />
		</svg>
	</button>
</template>
<script setup lang="ts">
defineProps<{ name: string }>();
</script>
<style scoped lang="scss">
button {
	display: grid;
	place-items: center;
	padding: 0;
	width: 24px;
	height: 24px;
	border: 0;
	border-radius: 50%;
	color: var(--settings-muted);
	background: var(--settings-bg);
	cursor: pointer;
	&:hover {
		color: var(--settings-danger);
		background: var(--settings-danger-soft);
	}
}
</style>
