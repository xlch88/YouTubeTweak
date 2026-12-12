export function getMiniPlayerPlacement(
	{ left, top, width, height }: { left: number; top: number; width: number; height: number },
	viewportWidth: number,
	viewportHeight: number,
) {
	const horizontal = left + width / 2 < viewportWidth / 2 ? "left" : "right";
	const vertical = top + height / 2 < viewportHeight / 2 ? "top" : "bottom";
	return {
		"player.miniPlayer.position": `${vertical}-${horizontal}` as const,
		"player.miniPlayer.offset": {
			x: Math.max(0, Math.round(horizontal === "left" ? left : viewportWidth - left - width)),
			y: Math.max(0, Math.round(vertical === "top" ? top : viewportHeight - top - height)),
		},
	};
}
