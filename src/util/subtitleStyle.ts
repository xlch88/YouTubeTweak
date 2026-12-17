export type SubtitleAppearance = {
	color: string;
	background: string;
	opacity: number;
	outline: number;
	bold?: boolean;
	scale?: number;
	font?: string;
	outlineColor?: string;
	shadowColor?: string;
	shadowOpacity?: number;
	shadowBlur?: number;
	shadowX?: number;
	shadowY?: number;
};

export const shadowDefaults = { shadowColor: "#000000", shadowOpacity: 55, shadowBlur: 12, shadowX: 0, shadowY: 6 };

export function captionFont(font = "") {
	switch (font) {
		case "":
			return '"YouTube Noto", Roboto, Arial, Helvetica, Verdana, "PT Sans Caption", sans-serif';
		case "system-ui":
			return "system-ui, sans-serif";
		case "sans-serif":
			return '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
		case "serif":
			return 'SimSun, "Songti SC", "Noto Serif CJK SC", serif';
		case "kai":
			return 'KaiTi, DFKai-SB, STKaiti, "Kaiti SC", serif';
		default:
			return JSON.stringify(font) + ", sans-serif";
	}
}

export function subtitleStyle(style: SubtitleAppearance) {
	const {
		color,
		background,
		opacity,
		outline,
		bold,
		scale = 100,
		font,
		outlineColor = background,
		shadowColor,
		shadowOpacity,
		shadowBlur,
		shadowX,
		shadowY,
	} = { ...shadowDefaults, ...style };
	return {
		"--yttweak-caption-font": captionFont(font),
		"--yttweak-caption-weight": bold ? "700" : "normal",
		"--yttweak-caption-scale": String(scale / 100),
		"--yttweak-caption-color": color,
		"--yttweak-caption-bg":
			background +
			Math.round((opacity * 255) / 100)
				.toString(16)
				.padStart(2, "0"),
		"--yttweak-caption-edge": outline / 100 + "em " + outlineColor,
		"--yttweak-caption-shadow": shadowOpacity
			? `${shadowX / 100}em ${shadowY / 100}em ${shadowBlur / 100}em ${shadowColor}${Math.round((shadowOpacity * 255) / 100)
					.toString(16)
					.padStart(2, "0")}`
			: "none",
	};
}
