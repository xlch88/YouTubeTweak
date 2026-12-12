<template>
	<Modal :open="open" compact :title="title" @close="$emit('close')">
		<slot />
		<template #actions>
			<button type="button" class="action" @click="$emit('close')">{{ $t("general.config.button.cancel") }}</button>
			<button type="button" class="action" :class="danger ? 'danger' : 'primary'" @click="$emit('confirm')">{{ title }}</button>
		</template>
	</Modal>
</template>
<script setup lang="ts">
import Modal from "./Modal.vue";
defineProps<{ open: boolean; title: string; danger?: boolean }>();
defineEmits<{ close: []; confirm: [] }>();
</script>
