// Unity gain is the off position, not a preset.
export const volumeMultipliers = Array.from({ length: 20 }, (_, index) => (index + 1) / 4).filter((value) => value !== 1);

export function stepVolumeMultiplier(current: number, direction: 1 | -1, allowReduction: boolean) {
	return Math.min(5, Math.max(allowReduction ? 0.25 : 1, current + direction * 0.25));
}

export function volumeMultiplierLabel(enabled: boolean, multiplier: number, allowReduction: boolean) {
	return !enabled && allowReduction ? "1.0" : String(multiplier);
}
