<template>
	<div class="form-item numeric">
		<span :id="id">{{ label }}</span>
		<input
			type="range"
			:style="{ '--filled': ((value - min) / (max - min)) * 100 + '%' }"
			:min="min"
			:max="max"
			:aria-labelledby="id"
			:value="value"
			:disabled="disabled"
			@input="emit('input', ($event.target as HTMLInputElement).valueAsNumber)"
			@change="commit"
		/>
		<input type="number" :min="min" :max="max" :aria-labelledby="id" :value="value" :disabled="disabled" @change="commit" />
	</div>
</template>
<script setup lang="ts">
const props = defineProps<{ id: string; label: string; min: number; max: number; value: number; disabled?: boolean }>();
const emit = defineEmits<{ input: [value: number]; change: [value: number] }>();
function commit(event: Event) {
	const input = event.target as HTMLInputElement;
	const next = Number.isFinite(input.valueAsNumber)
		? Math.max(props.min, Math.min(props.max, Math.round(input.valueAsNumber)))
		: props.value;
	input.value = String(next);
	if (next !== props.value) emit("input", next);
	emit("change", next);
}
</script>
