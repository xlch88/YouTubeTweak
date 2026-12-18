<template>
	<button type="button" class="language-picker" :aria-label="label" aria-haspopup="dialog" @click="open">
		<slot />
		<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
			<path d="m3 6 5 5 5-5" />
		</svg>
	</button>
	<Modal :open="opened" class="picker" :title="label" @close="opened = false">
		<input
			class="picker-search"
			ref="search"
			v-model="query"
			type="search"
			autofocus
			:placeholder="searchLabel || $t('translate.common.search')"
			:aria-label="searchLabel || $t('translate.common.search')"
			@keydown.down.prevent="list?.querySelector('button')?.focus()"
			@keydown.enter.prevent="!$event.isComposing && list?.querySelector('button')?.click()"
		/>
		<div ref="list" class="results" @keydown="navigate">
			<button
				v-for="item in filtered"
				:key="item.code"
				type="button"
				:aria-pressed="item.code === selected"
				@click="
					opened = false;
					emit('select', item.code);
				"
			>
				<slot name="option" :item="item">
					<span
						>{{ item.name }} <small v-if="item.native && item.native !== item.name" dir="auto">{{ item.native }}</small></span
					>
					<small v-if="item.code !== 'auto' && item.code !== 'global'">{{ item.code }}</small>
				</slot>
			</button>
			<p v-if="!filtered.length" role="status">{{ emptyLabel || $t("translate.common.empty") }}</p>
		</div>
		<slot name="footer" />
	</Modal>
</template>
<script setup lang="ts">
import Modal from "./Modal.vue";
import { computed, ref, nextTick, onDeactivated, watch } from "vue";
const props = defineProps<{
	label: string;
	searchLabel?: string;
	emptyLabel?: string;
	selected?: string;
	items: { code: string; name: string; native?: string; aliases?: string }[];
}>();
const emit = defineEmits<{ open: []; select: [code: string] }>();
const opened = ref(false);
const list = ref<HTMLElement>();
const search = ref<HTMLInputElement>();
const query = ref("");
const filtered = computed(() => {
	const term = query.value.trim().toLowerCase().replaceAll("_", "-");
	if (!term) return props.items;
	const matches = props.items.filter((item) =>
		[item.code, item.name, item.native, item.aliases].some((value) => value?.toLowerCase().includes(term)),
	);
	const exact = matches.findIndex((item) => item.code.toLowerCase() === term);
	if (exact > 0) matches.unshift(...matches.splice(exact, 1));
	return matches;
});
watch(query, () => list.value?.scrollTo(0, 0));
onDeactivated(() => (opened.value = false));
async function open() {
	query.value = "";
	opened.value = true;
	emit("open");
	await nextTick();
	search.value?.focus();
	list.value?.scrollTo(0, 0);
	list.value?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
}
function navigate(event: KeyboardEvent) {
	if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
	event.preventDefault();
	const target = event.target as HTMLButtonElement;
	if (event.key === "ArrowUp") ((target.previousElementSibling as HTMLElement | null) ?? search.value)?.focus();
	else (target.nextElementSibling as HTMLElement | null)?.focus();
}
</script>
<style scoped lang="scss">
button {
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
	border: 0;
	border-radius: 7px;
	&:focus-visible {
		outline: 2px solid var(--settings-accent-ink);
		outline-offset: -2px;
	}
}
.language-picker {
	display: flex;
	align-items: center;
	gap: 6px;
	min-height: 32px;
	padding: 0;
	min-width: 0;
	svg {
		flex: none;
	}
}
.picker {
	width: 388px;
	--modal-height: min(420px, var(--settings-height) * 0.8);

	.results {
		overflow: auto;
		overscroll-behavior: contain;
		p {
			text-align: center;
			color: var(--settings-muted);
		}
		button {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 10px;
			width: 100%;
			min-height: 38px;
			text-align: start;
			padding: 7px 10px;
			small {
				font-size: 12px;
				color: var(--settings-muted);
				margin-inline-start: 4px;
			}
			&:hover {
				background: var(--settings-bg);
			}
			&[aria-pressed="true"] {
				background: var(--settings-accent-soft);
				color: var(--settings-accent-ink);
			}
		}
	}
}
</style>
