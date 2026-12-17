export const widgets = (
	[
		{ id: "metronome", tag: " [WIP]", icon: "M8 3h8l4 18H4zM12 17l7-13M14 9l4 2M5 17h14" },
		{ id: "club", tag: "", icon: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" },
	] as const
).map(({ id, ...rest }) => ({
	...rest,
	id,
	key: `other.widgets.${id}` as const,
	button: `player.ui.functionButtons.${id}` as const,
	message: `widget_${id}` as const,
}));

export type WidgetKey = (typeof widgets)[number]["key"];
export type WidgetButton = (typeof widgets)[number]["button"];

export const subtitlePriorityRoute = { tab: "player", panel: "player.subtitles.priority.title" } as const;
export const subtitleButton = {
	icon: "subtitle-panel",
	key: "player.ui.functionButtons.subtitlePanel",
	label: "tabs.subtitle.settings",
	path: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM6 11h3m4 0h5M6 15h7m3 0h2",
} as const;
export const functionButtons = [
	{ icon: "rotate", key: "player.ui.functionButtons.enableRotateButton", label: "player.functionButtons.checkbox.enableRotateButton" },
	{ icon: "mirror", key: "player.ui.functionButtons.enableMirrorButton", label: "player.functionButtons.checkbox.enableMirrorButton" },
	{
		icon: "screenshot",
		key: "player.ui.functionButtons.enableScreenshotButton",
		label: "player.functionButtons.checkbox.enableScreenshotButton",
	},
	{ icon: "volume-booster", key: "player.ui.enableVolumeBooster", label: "player.volumeBooster.checkbox.showControl" },
	...widgets.map((widget) => ({ icon: widget.id, key: widget.button, label: widget.key + ".name", path: widget.icon })),
	subtitleButton,
] as const;

export type ButtonId = (typeof functionButtons)[number]["icon"];

export function buttonSettings(target: Element) {
	if (target.closest(".yttweak-music-controls button"))
		return { tab: "player", panel: "player.playbackOptions", target: "music-playback" };
	if (target.closest(".yttweak-speed-buttons, .yttweak-shorts .speeds, .yttweak-pitch-toggle"))
		return { tab: "player", panel: "player.playbackSpeed.tips.controls" };
	const button = target.closest(
		".yttweak-player-function-buttons > span, .yttweak-shorts .actions button, .yttweak-in-page-fullscreen-button",
	);
	if (!button) return;
	const id = functionButtons.find(
		({ icon }) => button.classList.contains("yttweak-function-button-" + icon) || button.classList.contains(icon),
	)?.icon;
	if (id === subtitleButton.icon) return subtitlePriorityRoute;
	const widget = widgets.find((item) => item.id === id);
	if (widget) return { tab: "other", panel: "other.widgets.title", target: widget.key };
	return {
		tab: "player",
		panel: "player.functionButtons.extension",
		target: id === "volume-booster" ? "player-volume-booster" : "player-function-buttons",
	};
}

export function buttonOrder(saved: readonly ButtonId[]) {
	return [...new Set([...saved, ...functionButtons.map((item) => item.icon)])];
}
