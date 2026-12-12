<template>
	<label class="form-item value-select">
		<span>{{ label }}</span>
		<select v-model="mode">
			<option v-for="item in ['never', 'always', 'auto']" :key="item" :value="item">
				{{ $t("player.buttonCollapse.option." + item) }}
			</option>
		</select>
	</label>
</template>

<script setup lang="ts">
import type { PlayerButtonCollapseMode } from "@/defaultConfig";

defineProps<{ label: string }>();
const mode = defineModel<PlayerButtonCollapseMode>({ required: true });
</script>
