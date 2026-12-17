<template>
	<div class="popup-content">
		<nav v-if="panels.length" ref="sidebar" class="panel-sidebar" :aria-label="$t('tabs.' + tab + '.title')">
			<template v-for="panel in panels" :key="panel.title">
				<h2 v-if="panel.groupTitle">{{ $t(panel.groupTitle) }}</h2>
				<button
					:data-panel="panel.title"
					:title="$t(panel.title)"
					:aria-label="$t(panel.title)"
					type="button"
					:aria-current="panel.title === current?.title ? 'page' : undefined"
					@click="selectPanel(panel.title)"
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path :d="panel.icon" />
					</svg>
					<span>{{ $t(panel.title) }}</span>
					<small v-if="panel.count != null">{{ panel.count }}</small>
				</button>
			</template>
		</nav>
		<main ref="main" @scroll.passive="onScroll">
			<slot v-if="$slots.default" :panel="current" />
			<Transition v-else name="panel-slide" mode="out-in" @enter="restoreScroll">
				<KeepAlive>
					<component :is="current.component" :key="current.title" @vue:mounted="restoreScroll" />
				</KeepAlive>
			</Transition>
		</main>
	</div>
</template>

<script setup lang="ts" generic="T extends { title: string; icon: string; groupTitle?: string; count?: number; component?: Component }">
import { usePanel, useScrollPosition } from "../util/navigation";
import { params } from "../util/popup";
import { computed, ref, type Component } from "vue";

const props = defineProps<{
	tab: string;
	panels: T[];
}>();
const main = ref<HTMLElement>();
const sidebar = ref<HTMLElement>();
const selected = usePanel(
	props.tab,
	props.panels.map((panel) => panel.title),
);
const current = computed(() => props.panels.find((panel) => panel.title === selected.value) ?? props.panels[0]);
useScrollPosition(sidebar, () => "sidebar." + props.tab);
const restorePosition = useScrollPosition(main, () => current.value.title);
function restoreScroll() {
	restorePosition();
	const target = params.get("target");
	if (!target || props.tab !== "player") return;
	const section = document.getElementById(target);
	if (section && main.value?.contains(section)) {
		params.delete("target");
		section.scrollIntoView({ block: "center" });
	}
}
function onScroll() {
	const container = main.value!;
	container.style.setProperty("--panel-scroll", Math.min(120, container.scrollTop) + "px");
}
function selectPanel(title: string) {
	if (current.value?.title === title) {
		main.value?.scrollTo(0, 0);
		return;
	}
	selected.value = title;
}
</script>

<style lang="scss" scoped>
@use "../style/selection";

.popup-content {
	display: flex;
	margin-top: 44px;
	height: calc(var(--settings-height) - 44px);

	.panel-sidebar {
		flex: 0 0 var(--sidebar-width);
		min-width: 0;
		padding: 10px 8px;
		border-inline-end: 1px solid var(--settings-divider);
		background: var(--settings-surface);
		overflow-y: auto;

		h2 {
			margin: 0 10px 5px;
			overflow-wrap: anywhere;
			hyphens: auto;
			font-size: 12px;
			font-weight: 600;
			color: var(--settings-muted);

			&:not(:first-child) {
				border-top: 1px solid var(--settings-divider);
				margin-top: 9px;
				padding-top: 10px;
			}
		}

		button {
			display: flex;
			align-items: center;
			gap: 9px;
			width: 100%;
			padding: 9px 10px;
			padding-inline-end: 6px;
			margin-bottom: 3px;
			border: none;
			border-radius: 7px;
			background: transparent;
			color: var(--settings-text);
			font: inherit;
			text-align: start;
			overflow-wrap: anywhere;
			cursor: pointer;
			@include selection.menu-transition;

			svg {
				flex: none;
				width: 17px;
				height: 17px;
			}
			small {
				margin-inline-start: auto;
				flex: none;
			}
			&:hover {
				background-color: var(--settings-bg);
			}
			&[aria-current] {
				@include selection.menu;
				font-weight: 600;
			}
		}
		@media (max-width: 560px) {
			padding-inline: 5px;
			button {
				justify-content: center;
				padding-inline: 0;
			}
			h2,
			button span,
			button small {
				display: none;
			}
		}
	}
}

main {
	flex: 1;
	min-width: 0;
	overflow-y: auto;
	overflow-x: hidden;
}
</style>
