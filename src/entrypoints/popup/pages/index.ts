import { defineAsyncComponent } from "vue";

export const panels = {
	player: [
		{
			groupTitle: "tabs.player.title",
			title: "player.playbackOptions",
			icon: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
			component: defineAsyncComponent(() => import("./player/PlaybackOptions.vue")),
		},
		{
			groupTitle: "player.ui.groupTitle",
			title: "player.ui.title",
			icon: "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 9h18M15 9v11",
			component: defineAsyncComponent(() => import("./player/PlayerInterfaceCard.vue")),
		},
		{
			title: "player.miniPlayer.title",
			icon: "M10 19H5q-2 0-2-2V6q0-2 2-2h14q2 0 2 2v4M13 13h8v7h-8ZM6 7l4 4m0-3v3H7",
			component: defineAsyncComponent(() => import("./player/MiniPlayerSettingsCard.vue")),
		},
		{
			groupTitle: "player.functionButtons.title",
			title: "player.functionButtons.extension",
			icon: "M3 4h7v7H3ZM14 4h7v7h-7ZM3 15h7v6H3Zm14.5 0v6m-3-3h6",
			component: defineAsyncComponent(() => import("./player/FunctionButtonsCard.vue")),
		},
		{
			title: "player.hidePlayerButtons.title",
			icon: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 10l4 2-4 2ZM13 12h5m-3-2v4",
			component: defineAsyncComponent(() => import("./player/NativeButtonsCard.vue")),
		},
		{
			title: "player.playbackSpeed.tips.controls",
			icon: "M4 18a10 10 0 1 1 16 0ZM6 13h.5M8 8l.4.4M12 6v.5M18 13h-.5M12 14l4-6M13.5 14a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
			component: defineAsyncComponent(() => import("./player/SpeedControlsCard.vue")),
		},
		{
			groupTitle: "tabs.subtitle.title",
			title: "tabs.subtitle.settings",
			icon: "M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM6.5 11h3m3 0h5m-11 4h6m3 0h2",
			component: defineAsyncComponent(() => import("./subtitle/SubtitleCard.vue")),
		},
		{
			title: "player.subtitles.priority.title",
			icon: "M4 5h10M4 12h7M4 19h4M18 5v14m-4-4 4 4 4-4",
			component: defineAsyncComponent(() => import("./subtitle/SubtitlePriorityCard.vue")),
		},
		{
			title: "player.subtitles.style.title",
			icon: "M4 7V4h16v3M12 4v12m-4 0h8M4 20h6m3 0h7",
			component: defineAsyncComponent(() => import("./subtitle/SubtitleStyleCard.vue")),
		},
	],
	translate: [
		{
			groupTitle: "translate.common.title",
			title: "translate.common.preferences",
			icon: "M3 6h11M8 3v3m4 0q-1 7-9 11M5 9q2 4 6 6m1 6 5-12 5 12m-8-4h6",
			component: defineAsyncComponent(() => import("./translate/TranslationSettingsCard.vue")),
		},
		{
			groupTitle: "translate.common.content",
			title: "translate.global.title",
			icon: "M3 4h8v6H3zM3 14h8v6H3zM15 5h6m-6 4h4m-4 6h6m-6 4h4",
			component: defineAsyncComponent(() => import("./translate/GlobalTranslationCard.vue")),
		},
		{
			title: "translate.watch.title",
			icon: "M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Zm6 4 6 4-6 4Z",
			component: defineAsyncComponent(() => import("./translate/WatchTranslationCard.vue")),
		},
		{
			title: "translate.comment.title",
			icon: "M5 4h14q2 0 2 2v10q0 2-2 2H9l-5 3v-3q-1 0-1-2V6q0-2 2-2Zm4 10 3-7 3 7m-5-2h4",
			component: defineAsyncComponent(() => import("./translate/CommentTranslationCard.vue")),
		},
	],
	other: [
		{
			title: "other.index.title",
			icon: "M2 5h20M2 19h20M2 9h4v6H2zM10 9h4v6h-4zM18 9h4v6h-4z",
			component: defineAsyncComponent(() => import("./other/HomeCard.vue")),
		},
		{
			title: "other.comment.title",
			icon: "M5 4h14q2 0 2 2v10q0 2-2 2h-9l-6 3v-3q-1 0-1-2V6q0-2 2-2Zm2 5h10M7 13h6",
			component: defineAsyncComponent(() => import("./other/CommentCard.vue")),
		},
		{
			title: "other.filters.name",
			icon: "M3 4h18l-7 8v6l-4 2v-8Z",
			component: defineAsyncComponent(() => import("./other/FiltersCard.vue")),
		},
		{
			title: "other.antiAD.title",
			icon: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM8.5 11.5h7",
			component: defineAsyncComponent(() => import("./other/AntiAdCard.vue")),
		},
		{
			title: "other.shorts.title",
			icon: "M9 2h6q3 0 3 3v14q0 3-3 3H9q-3 0-3-3V5q0-3 3-3Zm1 6 5 3-5 3Zm1 10h2",
			component: defineAsyncComponent(() => import("./other/ShortsCard.vue")),
		},
		{
			title: "other.rollback.title",
			icon: "M3 5v6h6m-6 0a9 9 0 1 1 2 7m7-11v5l3 2",
			component: defineAsyncComponent(() => import("./other/RollbackCard.vue")),
		},
		{
			title: "other.experiments.title",
			icon: "M8 3h8m-6 0v6L4 18q-1.5 3 2 3h12q3.5 0 2-3l-6-9V3M7 14h10m-6 3h.1",
			component: defineAsyncComponent(() => import("./other/ExperimentFlagsCard.vue")),
		},
		{
			title: "other.appearance.title",
			icon: "M12 3a9 9 0 1 0 0 18q3 0 2-3t3-3q4 0 4-4c0-5-4-8-9-8ZM7 11h.5M10 7.5h.5m3.5 0h.5M17 11h.5",
			component: defineAsyncComponent(() => import("./other/AppearanceCard.vue")),
		},
		{
			title: "other.shortcuts.title",
			icon: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8",
			component: defineAsyncComponent(() => import("./other/KeyboardShortcutsCard.vue")),
		},
		{
			title: "other.widgets.title",
			icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7",
			component: defineAsyncComponent(() => import("./other/WidgetsCard.vue")),
		},
		{
			title: "other.customCss.title",
			icon: "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
			component: defineAsyncComponent(() => import("./other/CustomCssCard.vue")),
		},
	],
};
