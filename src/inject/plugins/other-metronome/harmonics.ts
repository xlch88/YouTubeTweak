import type { BeatGrid, Onset } from "./tempo";

// The decoder provides 100 Hz onset strength. Map by media time so a live
// analyser running at a different frame rate uses the same frequency scale.
function onsetSpectrum(frames: Onset[]) {
	const size = 16384;
	const real = new Float64Array(size);
	const imaginary = new Float64Array(size);
	const start = frames[0][0];
	for (const [time, flux] of frames) real[Math.round((time - start) * 100)] += Math.sqrt(flux);

	// In-place radix-2 FFT. Zero padding keeps the spacing below 0.37 BPM.
	for (let i = 1, j = 0; i < size; i++) {
		let bit = size >> 1;
		while (j & bit) {
			j ^= bit;
			bit >>= 1;
		}
		j |= bit;
		if (i < j) {
			const value = real[i];
			real[i] = real[j];
			real[j] = value;
		}
	}
	for (let width = 2; width <= size; width *= 2) {
		for (let j = 0; j < width / 2; j++) {
			const angle = (-2 * Math.PI * j) / width;
			const cos = Math.cos(angle);
			const sin = Math.sin(angle);
			for (let i = j; i < size; i += width) {
				const k = i + width / 2;
				const x = real[k] * cos - imaginary[k] * sin;
				const y = real[k] * sin + imaginary[k] * cos;
				real[k] = real[i] - x;
				imaginary[k] = imaginary[i] - y;
				real[i] += x;
				imaginary[i] += y;
			}
		}
	}
	// The highest candidate is 210 BPM at its eighth harmonic.
	for (let i = 0; i <= Math.ceil((1680 * size) / 6000); i++) real[i] = Math.hypot(real[i], imaginary[i]);
	return (bpm: number) => {
		const bin = (bpm * size) / 6000;
		const i = Math.floor(bin);
		return real[i] + (real[i + 1] - real[i]) * (bin - i);
	};
}

// Competing subdivisions can dominate the onset and bass detectors in turn.
// Look for a common two-beat cycle, without replacing an unrelated tempo.
export function subdivisionPulse(frames: Onset[], reference: BeatGrid | null): BeatGrid | null {
	if (!frames.length) return null;
	const start = frames[0][0];
	const duration = frames.at(-1)![0] - start;
	if (duration < 19 || duration > 60) return null;
	const amplitude = onsetSpectrum(frames);
	const scores = new Float64Array(561);
	let best = -1;
	for (let i = 0; i < scores.length; i++) {
		const bpm = 70 + i / 4;
		for (let n = 2; n <= 16; n++) scores[i] += Math.sqrt(amplitude((bpm * n) / 2));
		if (reference && ![2, 4, 5, 6, 7, 8].some((n) => Math.abs(reference[0] - (bpm * n) / 4) < 1)) continue;
		if (best < 0 || scores[i] > scores[best]) best = i;
	}
	if (best < 0) return null;
	const tempo = 70 + best / 4;
	const score = scores[best];
	const median = scores.sort()[280];
	// Demand independent support for both odd subdivisions. A single loud
	// triplet pattern is equally plausible as a genuine change in tempo.
	const floor = (median / 15) ** 2;
	const fifth = amplitude(tempo * 2.5);
	const seventh = amplitude(tempo * 3.5);
	const regular = Math.max(amplitude(tempo), amplitude(tempo * 2), amplitude(tempo * 3), amplitude(tempo * 4));
	if (!median || score < 1.6 * median || Math.min(fifth, seventh) < 2.5 * floor || Math.max(fifth, seventh) < regular / 2) return null;
	// A sparse pulse also has strong fifth and seventh harmonics. Keep it
	// when the fundamental itself is just as prominent.
	if (reference && Math.abs(reference[0] * 2 - tempo) < 2 && amplitude(reference[0]) >= 0.9 * Math.max(fifth, seventh)) return null;

	const period = 60 / tempo;
	const bins = new Float64Array(Math.round(period * 100));
	for (const [time, flux] of frames) {
		const i = Math.round(((time - start) * bins.length) / period);
		bins[i % bins.length] += 2 * flux;
		bins[(i + 1) % bins.length] += flux;
		bins[(i + bins.length - 1) % bins.length] += flux;
	}
	const peak = bins.indexOf(Math.max(...bins));
	return [tempo, (12 * score) / (1.6 * median), start + (peak * period) / bins.length];
}
