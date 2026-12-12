import { SHORTCUT_QUALITY_OPTIONS, type KeyboardShortcutItem, type ShortcutParamSpec } from "@/util/shortcuts";

export type ShortcutDraft = Omit<KeyboardShortcutItem, "id" | "enabled">;

export const shortcutUnits: Record<ShortcutParamSpec["kind"], string> = {
	speed: "×",
	speedStep: "×",
	seconds: "s",
	volume: "%",
	quality: "",
};

export const shortcutQualities = SHORTCUT_QUALITY_OPTIONS.map(({ value, label }) => ({
	value,
	label: label.replace(/\s*\(.*?\)/, ""),
}));
