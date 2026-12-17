export const widgets = (
	[
		{ id: "metronome", tag: " [WIP]", icon: "M8 3h8l4 18H4zM12 17l7-13M14 9l4 2M5 17h14" },
		{ id: "club", tag: "", icon: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" },
	] as const
).map(({ id, ...rest }) => ({
	...rest,
	id,
	key: `other.widgets.${id}` as const,
}));

export type WidgetKey = (typeof widgets)[number]["key"];
