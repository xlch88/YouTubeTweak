import config from "../config";

export function getEnabledSpeeds() {
	return [...config.get("player.ui.speedButtons")].sort((a, b) => a - b);
}

export function clampSpeed(speed: number, rates: number[]) {
	return Math.min(Math.max(speed, rates[0]), rates[rates.length - 1]);
}

export function adjacentSpeed(current: number, direction: 1 | -1, rates: number[]) {
	if (direction > 0) return rates.find((speed) => speed > current + 0.001) ?? rates[rates.length - 1];
	for (let i = rates.length - 1; i >= 0; i--) {
		if (rates[i] < current - 0.001) return rates[i];
	}
	return rates[0];
}

export function interpolateSpeed(clientX: number, trackLeft: number, width: number, enabledSpeeds: number[]) {
	const trackWidth = Math.max(width, 1);
	const progress = Math.min(Math.max((clientX - trackLeft) / trackWidth, 0), 1);
	const segmentPosition = progress * (enabledSpeeds.length - 1);
	const segmentIndex = Math.min(Math.floor(segmentPosition), enabledSpeeds.length - 2);
	const segmentProgress = segmentPosition - segmentIndex;
	const start = enabledSpeeds[segmentIndex];
	const end = enabledSpeeds[segmentIndex + 1];
	return Number((start + (end - start) * segmentProgress).toFixed(4));
}

export function getWheelSpeed(speed: number, deltaY: number) {
	const rates = getEnabledSpeeds();
	if (rates.length < 2) return speed;
	const current = clampSpeed(speed, rates);
	if (config.get("player.ui.speedSliderWheelMode") === "speedButtons") return adjacentSpeed(current, deltaY < 0 ? 1 : -1, rates);
	const configured = config.get("player.ui.speedSliderStep");
	const step = Number.isFinite(configured) && configured > 0 ? configured : 0.25;
	const index = deltaY < 0 ? Math.floor(current / step + 0.000001) + 1 : Math.ceil(current / step - 0.000001) - 1;
	return clampSpeed(Number((index * step).toFixed(4)), rates);
}
