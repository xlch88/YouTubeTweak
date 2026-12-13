<template>
	<td @click.stop>
		<label class="form-item" :title="$t('other.shortcuts.list.toggle')">
			<input
				type="checkbox"
				:aria-label="$t('other.shortcuts.list.toggle') + ' · ' + name"
				:checked="enabled"
				@click.prevent="$emit('toggle')"
			/>
		</label>
	</td>
	<td>
		<div class="controls">
			<button
				type="button"
				:title="$t('other.shortcuts.list.edit')"
				:aria-label="$t('other.shortcuts.list.edit')"
				@click.stop="$emit('edit')"
			>
				<svg viewBox="0 0 20 20"><path d="M3 13 13.5 2.5a2.83 2.83 0 0 1 4 4L7 17l-5 1zM11.5 4.5l4 4" /></svg>
			</button>
			<button
				type="button"
				class="remove"
				:title="$t('other.shortcuts.list.remove')"
				:aria-label="$t('other.shortcuts.list.remove')"
				@click.stop="$emit('remove')"
			>
				<svg viewBox="0 0 20 20"><path d="M2 5h16M7 5V2h6v3M4 5l1 13h10l1-13M8 8v7m4-7v7" /></svg>
			</button>
		</div>
	</td>
</template>
<script setup lang="ts">
defineProps<{ enabled: boolean; name: string }>();
defineEmits<{ toggle: []; edit: []; remove: [] }>();
</script>
