<template>
	<label class="form-item">
		<input type="checkbox" v-model="checked" :disabled="disabled" :aria-describedby="describedBy" />
		<span>{{ $t(labelKey) }}</span>
		<DocsHelpLink v-if="help" :anchor="help" />
		<slot />
	</label>
</template>

<script setup lang="ts">
import DocsHelpLink from "./DocsHelpLink.vue";

defineProps<{ labelKey: string; help?: string; disabled?: boolean; describedBy?: string }>();
const checked = defineModel<boolean>({ required: true });
</script>
