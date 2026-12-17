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
] as const;

export type ButtonId = (typeof functionButtons)[number]["icon"];

export function buttonOrder(saved: readonly ButtonId[]) {
	return [...new Set([...saved, ...functionButtons.map((item) => item.icon)])];
}
