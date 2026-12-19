export const directions = ["top", "bottom", "top-bottom", "left", "right", "left-right"] as const;
export const barStyles = ["segments", "bars", "dots", "wave"] as const;

export const palettes = {
	neon: ["#00ffe5", "#36a4ff", "#b64cff", "#ff329c", "#ff9757"],
	ocean: ["#2764ff", "#009eff", "#77ffff", "#00eabe", "#28ff94"],
	sunset: ["#ff3a66", "#ff7949", "#ffe58a", "#ffa532", "#ff4952"],
	orchid: ["#ab54ff", "#f482fa", "#ffe4ff", "#ff83ad", "#fe428a"],
	lime: ["#00d488", "#8dfb49", "#fff757", "#a2ff48", "#00efab"],
	ice: ["#97b6da", "#dbeaff", "#ffffff", "#dbeaff", "#97b6da"],
};

export const paletteOptions = ["auto", ...Object.keys(palettes), "invert"] as ("auto" | keyof typeof palettes | "invert")[];
