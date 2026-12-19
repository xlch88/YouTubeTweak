import { trackBeats } from "./tracker";
import { subdivisionPulse } from "./harmonics";

export type Onset = [time: number, flux: number, bass: number];
export type BeatGrid = [tempo: number, score: number, phase: number];
export type Segment = { start: number; end: number; features: Onset[]; result: BeatGrid | null; grid?: BeatGrid; beats?: number[] };

// Compound meters count dotted quarters, with the lights showing individual eighth notes.
export const meters: Record<string, { count: number; unit: number; accents: number[] }> = {
	"1/4": { count: 1, unit: 1, accents: [] },
	"2/4": { count: 2, unit: 1, accents: [] },
	"3/4": { count: 3, unit: 1, accents: [] },
	"4/4": { count: 4, unit: 1, accents: [2] },
	"5/4": { count: 5, unit: 1, accents: [3] },
	"6/4": { count: 6, unit: 1, accents: [3] },
	"5/8": { count: 5, unit: 1, accents: [3] },
	"6/8": { count: 6, unit: 3, accents: [3] },
	"7/8": { count: 7, unit: 1, accents: [2, 4] },
	"9/8": { count: 9, unit: 3, accents: [3, 6] },
	"12/8": { count: 12, unit: 3, accents: [3, 6, 9] },
};

const maxTempo = 200;

// The detector uses media time. Keep manual multipliers explicit, even at high playback rates.
export function playbackFactor(bpm: number, rate: number, factor: number) {
	if (factor !== 1) return factor;
	while (bpm * rate * factor > maxTempo) factor /= 2;
	return factor;
}

// Dense high-frequency attacks can bury the pulse. Compare the bass envelope
// with delayed copies over six beats, using media time even for irregular live samples.
function bassPulse(frames: Onset[]): BeatGrid | null {
	const start = frames[0][0];
	const length = Math.round((frames.at(-1)![0] - start) * 100) + 1;
	if (length < 800 || length > 6000) return null;
	const bass = new Float64Array(length);
	for (let i = 0, j = 0; i < length; i++) {
		while (j + 1 < frames.length && frames[j + 1][0] - start <= (i + 0.5) / 100) j++;
		bass[i] = frames[j][2];
	}
	const rise = bass.map((value, i) => (i < 4 ? 0 : Math.max(0, value - bass[i - 4])));
	const mean = rise.reduce((sum, value) => sum + value, 0) / length;
	const centered = rise.map((value) => value - mean);
	const energy = centered.reduce((sum, value) => sum + value * value, 0);
	if (!energy) return null;

	// At 100 Hz, six beats at 60 BPM span 600 samples. Include the
	// neighbours of the shortest lag (17 samples at 360 BPM).
	const correlation = new Float64Array(602);
	for (let lag = 16; lag < correlation.length; lag++) {
		let sum = 0;
		for (let i = lag; i < length; i++) sum += centered[i] * centered[i - lag];
		correlation[lag] = sum / energy;
	}
	function pulseScore(bpm: number, count: number) {
		let score = 0;
		for (let beat = 1; beat <= count; beat++) {
			const lag = Math.round((beat * 6000) / bpm);
			score += (correlation[lag - 1] + 2 * correlation[lag] + correlation[lag + 1]) / 4;
		}
		return score;
	}
	let tempo = 0,
		best = 0;
	for (let bpm = 60; bpm <= 360; bpm += 0.25) {
		const score = pulseScore(bpm, 6);
		if (score > best) {
			best = score;
			tempo = bpm;
		}
	}
	// Require an average correlation of 0.08 and express it on the same
	// confidence scale as a supported onset fit (12 at the cutoff).
	const threshold = 6 * 0.08;
	if (best < threshold) return null;
	// Fast candidates often share rounded lags. Resolve close neighbours
	// over twice as many beats before folding the phase.
	if (tempo > maxTempo) {
		const center = tempo;
		let strongest = pulseScore(center, 12);
		for (let bpm = center - 2; bpm <= Math.min(360, center + 2); bpm += 0.25) {
			const score = pulseScore(bpm, 12);
			if (score > strongest) {
				strongest = score;
				tempo = bpm;
			}
		}
	}
	// Fold before choosing the phase so alternating accents select the stronger beat.
	if (tempo > maxTempo) tempo /= 2;
	const period = 6000 / tempo;
	const bins = new Float64Array(Math.round(period));
	for (let i = 0; i < length; i++) bins[Math.round((i * bins.length) / period) % bins.length] += rise[i];
	const peak = Math.max(...bins);
	if (peak < (1.5 * mean * length) / bins.length) return null;
	return [tempo, (12 * best) / threshold, start + (bins.indexOf(peak) * period) / bins.length / 100];
}

export function detectTempo(frames: Onset[], live = false): BeatGrid | null {
	// Keep the local detector responsive, but let the subdivision vote see
	// the full live history when a short fill masks one of the layers.
	const end = frames.at(-1)?.[0];
	const grid = onsetPulse(live && end !== undefined ? frames.filter((f) => f[0] >= end - 30) : frames, live);
	return foldTempo(live && frames.length >= 8 ? subdivisionPulse(frames, grid) ?? grid : grid);
}

function foldTempo(grid: BeatGrid | null): BeatGrid | null {
	return grid && grid[0] > maxTempo ? [grid[0] / 2, grid[1], grid[2]] : grid;
}

// Fold onset peaks into one period. A narrow triangular window tolerates timer jitter.
function onsetPulse(frames: Onset[], live: boolean): BeatGrid | null {
	if (frames.length < 8) return null;
	const start = frames[0][0];
	const end = frames.at(-1)![0];
	const mean = frames.reduce((s, f) => s + f[1], 0) / frames.length;
	const peaks = frames.filter(([, x], i) => x > mean * (live ? 1.5 : 2.2) && x > frames[i - 1]?.[1] && x >= frames[i + 1]?.[1]);
	if (end - start < 6) return null;
	if (peaks.length < 8) return live ? bassPulse(frames) : null;
	let best: BeatGrid | null = null;
	let contrast = 0;
	const scores = new Float64Array(841);
	const phases = new Float64Array(841);
	for (let k = 240; k <= 840; k++) {
		const period = 240 / k;
		const bins = new Float64Array(Math.round(period / 0.012));
		for (const [t, x] of peaks) {
			const j = Math.round(((t - start) / period) * bins.length);
			for (let d = -2; d <= 2; d++)
				bins[(j + d + bins.length) % bins.length] += (3 - Math.abs(d)) * Math.min(x / mean, live ? 6 : 18);
		}
		const max = Math.max(...bins);
		const score = (max * Math.sqrt(period)) / (end - start);
		scores[k] = score;
		phases[k] = start + (bins.indexOf(max) * period) / bins.length;
		if (!best || score > best[1]) {
			best = [k / 4, score, phases[k]];
			contrast = (max * bins.length) / bins.reduce((sum, v) => sum + v, 0);
		}
	}
	// A busy but unmetered passage also scores highly. Demand a peak above its own background.
	if (!best || contrast < (end - start < 15 ? 1.8 : 1.3)) return live ? bassPulse(frames) : null;
	// A 3:2 or 4:3 accent pattern can narrowly outscore the underlying kicks.
	// Require a strong independent bass clock and keep the slower onset phase.
	let slower = 0;
	for (const ratio of [2 / 3, 3 / 4]) {
		const center = Math.round(best[0] * ratio * 4);
		for (let i = center - 2; i <= center + 2; i++) {
			if (scores[i] > scores[slower]) slower = i;
		}
	}
	const competing = scores[slower] >= best[1] * 0.8;
	// Check alternating attacks before trusting a fast grid. Live peak clipping
	// can make a quiet offbeat look as strong as the kick.
	const half = Math.round(best[0] * 2);
	let accent: number | undefined;
	if (half >= 240 && scores[half] >= best[1] * 0.65) {
		const energy = [0, 0];
		for (const [time, flux] of peaks) {
			const beat = ((time - best[2]) * best[0]) / 60;
			if (Math.abs(beat - Math.round(beat)) < 0.12) energy[Math.round(beat) & 1] += Math.min(flux / mean, 60);
		}
		const strong = energy[0] >= energy[1] ? 0 : 1;
		if (energy[strong] > 1.4 * energy[1 - strong]) {
			// A two-beat metre can also alternate loud and quiet kicks.
			// Only fold when the weaker attacks have almost no bass.
			const low = [0, 0];
			for (const [time, , value] of frames) {
				const beat = ((time - best[2]) * best[0]) / 60;
				if (Math.abs(beat - Math.round(beat) - 0.1) < 0.2) low[Math.round(beat) & 1] += value;
			}
			if (low[strong] > 4 * low[1 - strong]) accent = strong;
		}
	}
	const bass = competing || accent !== undefined ? bassPulse(frames) : null;
	if (accent !== undefined && bass && bass[1] >= 24 && Math.abs(bass[0] - half / 4) < 0.5)
		return [best[0] / 2, scores[half], best[2] + (accent * 60) / best[0]];
	if (competing && bass && bass[1] >= 18 && Math.abs(bass[0] - slower / 4) < 1) return [slower / 4, scores[slower], phases[slower]];
	return best;
}
// Compare the decoded grid with nearby attacks in the actual playback graph.
// Give each beat one vote so a single loud hit cannot pull the clock away.
export function playbackOffset(frames: Onset[], phase: number, period: number, beats?: number[], fallback = 0) {
	const votes: number[] = [];
	let beat = -Infinity,
		peak = 0;
	for (let i = frames.length - 1; i >= 0; i--) {
		const [time, flux] = frames[i];
		if (time < frames[frames.length - 1][0] - 8) break;
		const n = Math.round((time - phase) / period);
		const expected = phase + n * period;
		const delta = time - expected - beatShift(beats, expected, period);
		if (Math.abs(delta) > 0.055 || !flux) continue;
		if (beat !== n) {
			beat = n;
			peak = flux;
			votes.push(delta);
		} else if (flux > peak) {
			peak = flux;
			votes[votes.length - 1] = delta;
		}
	}
	if (votes.length < 8) return fallback;
	votes.sort((a, b) => a - b);
	const median = votes[Math.floor(votes.length / 2)];
	return votes.filter((v) => Math.abs(v - median) < 0.015).length >= votes.length * 0.6 ? median : fallback;
}

// Compare repeated accents on the beat grid. Penalize longer multiples of a simpler pattern.
export function guessMeter(frames: Onset[], origin: number, period: number) {
	if (!frames.length) return null;
	const end = Math.floor((frames.at(-1)![0] - origin) / period) - 1;
	const start = Math.max(end - 47, Math.ceil((frames[0][0] - origin) / period) + 1);
	if (end - start < 31) return null;
	const beats = Array.from({ length: end - start + 1 }, () => [0, 0, 0, 0, 0]);
	for (const [t, flux, bass] of frames) {
		const pos = (t - origin) / period - start;
		const row = beats[Math.floor(pos + 0.14)];
		if (!row) continue;
		const f = pos - Math.floor(pos + 0.14);
		if (Math.abs(f) < 0.14) {
			row[0] = Math.max(row[0], bass);
			row[1] = Math.max(row[1], flux);
		}
		if (Math.abs(f - 1 / 3) < 0.075) row[2] = Math.max(row[2], flux);
		if (Math.abs(f - 2 / 3) < 0.075) row[3] = Math.max(row[3], flux);
		if (Math.abs(f - 0.5) < 0.075) row[4] = Math.max(row[4], flux);
	}
	const compound =
		beats.filter((b) => Math.min(b[2], b[3]) > 1.3 * b[4] && Math.min(b[2], b[3]) > 0.22 * b[1]).length > beats.length * 0.55;
	let best = null,
		top = 0.16;
	for (const count of compound ? [2, 3, 4] : [2, 3, 4, 5, 7]) {
		const accents = Array(count).fill(0);
		let score = 0;
		for (const channel of [0, 1]) {
			const data = beats.map((b) => Math.log1p(b[channel]));
			const mean = data.reduce((a, b) => a + b, 0) / data.length;
			const variance = data.reduce((s, x) => s + (x - mean) ** 2, 0);
			if (variance < 1e-5) continue;
			for (let j = 0; j < count; j++) {
				let sum = 0,
					n = 0;
				for (let i = j; i < data.length; i += count) {
					sum += data[i] - mean;
					n++;
				}
				score += (sum * sum) / n / variance / 2;
				accents[j] += (sum / n / Math.sqrt(variance)) * (channel ? 1 : 2);
			}
		}
		score -= (count - 1) / (beats.length - 1) + 0.025 * (count - 2);
		if (score > top) {
			top = score;
			best = {
				signature: compound ? count * 3 + "/8" : count === 7 ? "7/8" : count + "/4",
				offset: (start + accents.indexOf(Math.max(...accents))) % count,
			};
		}
	}
	return best;
}

// The loudest transient can be the tail of a kick. Fold the decoded 10 ms frames
// onto the beat and look for a repeated attack with a sustained rise in bass.
function refineAttack(frames: Onset[], grid: BeatGrid): BeatGrid {
	const [tempo, score, phase] = grid;
	const period = 60 / tempo;
	const size = Math.round(period / 0.01);
	const bass = new Float64Array(size);
	const flux = new Float64Array(size);
	const counts = new Uint16Array(size);
	for (const [time, onset, low] of frames) {
		const i = (Math.round(((time - phase) * size) / period) + size) % size;
		bass[i] += low;
		flux[i] += onset;
		counts[i]++;
	}
	for (let i = 0; i < size; i++) {
		bass[i] /= counts[i] || 1;
		flux[i] /= counts[i] || 1;
	}
	const attacks = flux.map((onset, i) => {
		let rise = 0;
		for (let j = 0; j < 5; j++) rise += bass[(i + j) % size] - bass[(i - j - 1 + size) % size];
		return onset * rise;
	});
	const peak = Math.max(...attacks);
	// Keep the original phase if it already marks a rise or the bass is inconclusive.
	if (peak <= Math.max(...bass) * Math.max(...flux) || attacks[0] >= peak / 4) return grid;
	const index = attacks.indexOf(peak);
	const shift = (index > size / 2 ? index - size : index) / size;
	return Math.abs(shift) < 0.35 ? [tempo, score, phase + shift * period] : grid;
}

// Interpolate between adjacent tracked beats for subdivisions and the pendulum.
// Outside the measured range the regular grid takes over within one beat.
export function beatShift(beats: number[] | undefined, time: number, period: number) {
	if (!beats) return 0;
	const position = (time - beats[0]) / period;
	const i = Math.floor(position);
	const left = beats[i] === undefined ? 0 : beats[i] - beats[0] - i * period;
	const right = beats[i + 1] === undefined ? 0 : beats[i + 1] - beats[0] - (i + 1) * period;
	return left + (right - left) * (position - i);
}

// Compare concentration around both clocks, allowing the same range of constant
// offsets for each. A sharp peak on the regular grid means tracking adds jitter.
export function preferTrackedBeats(frames: Onset[], beats: number[], period: number) {
	const regular = new Float64Array(13);
	const tracked = new Float64Array(13);
	for (const [time, flux] of frames) {
		const i = Math.round((time - beats[0]) / period);
		if (beats[i] === undefined) continue;
		const fixedDelta = (time - beats[0] - i * period) * 100;
		const trackedDelta = (time - beats[i]) * 100;
		// 10 ms bins spanning +/-60 ms, with a triangular 20 ms kernel.
		for (let j = -6; j <= 6; j++) {
			regular[j + 6] += flux * Math.max(0, 2 - Math.abs(fixedDelta - j));
			tracked[j + 6] += flux * Math.max(0, 2 - Math.abs(trackedDelta - j));
		}
	}
	return Math.max(...tracked) > Math.max(...regular) * 1.03;
}

function fitWindow(frames: Onset[], reference: BeatGrid): { grid: BeatGrid; beats?: number[] } {
	const track = trackBeats(frames);
	if (!track) return { grid: reference };
	const [tempo, score, phase] = reference;
	const period = 60 / tempo;
	let beats = track.beats;
	if (Math.abs(track.tempo / 2 - tempo) < 1) {
		const parity = Math.abs(Math.round(((beats[0] - phase) * 2) / period)) % 2;
		beats = beats.filter((_, i) => i % 2 === parity);
	} else if (Math.abs(track.tempo - tempo) >= 2) return { grid: reference };
	// A competing subdivision or a drifting path must not displace a reliable clock.
	if (beats.some((t, j) => Math.abs(t - beats[0] - j * period) > period * 0.3)) return { grid: reference };
	const cycles = (beats[0] - phase) / period;
	const shift = (cycles - Math.round(cycles)) * period;
	if (!track.strongBass) {
		if (Math.abs(shift) > period * 0.25) return { grid: reference };
		// Preserve the calibrated attack while retaining beat-to-beat timing.
		beats = beats.map((t) => t - shift);
	}
	return { grid: [tempo, score, beats[0]], beats };
}

// Compare both sides of a quiet passage. A single fill or subdivision can dominate a short clip.
export function addSegment(queue: Segment[], features: Onset[]) {
	if (features.length < 100) return;
	const start = features[0][0],
		end = features.at(-1)![0] + 0.01;
	if (queue.some((s) => s.start === start)) return;
	const segment: Segment = { start, end, result: detectTempo(features), features };
	queue.push(segment);
	if (queue.length > 30) queue.shift();
	const ordered = queue.slice().sort((a, b) => a.start - b.start);
	const index = ordered.indexOf(segment);
	let left = index,
		right = index;
	while (left > 0 && Math.abs(ordered[left].start - ordered[left - 1].end) < 0.05) left--;
	while (right + 1 < ordered.length && Math.abs(ordered[right + 1].start - ordered[right].end) < 0.05) right++;
	if (left === right) return;
	// Each new cluster only invalidates windows containing it. Reuse the same fit at the edges.
	const fits = new Map<number, ReturnType<typeof fitWindow> | null>();
	for (let i = Math.max(left, index - 4); i <= Math.min(right, index + 4); i++) {
		const from = Math.max(left, Math.min(i - 2, right - 4));
		if (index < from || index >= from + 5) continue;
		const window = ordered.slice(from, Math.min(right + 1, from + 5));
		if (!fits.has(from)) {
			const frames = window.flatMap((s) => s.features);
			const grid = detectTempo(frames);
			const supported =
				grid && grid[1] > 11 && (window.length >= 5 || window.some((s) => s.result && Math.abs(s.result[0] - grid[0]) < 1));
			const bass = supported ? null : bassPulse(frames);
			const pulse = foldTempo(subdivisionPulse(frames, supported ? grid : bass)) ?? bass;
			if (!pulse && supported && grid) {
				fits.set(from, fitWindow(frames, refineAttack(frames, grid)));
			} else {
				// Don't run the rejected broadband onsets through the tracker again.
				const prior = ordered[i - 1]?.grid;
				if (pulse && i > left && prior && prior[0] === pulse[0]) pulse[2] = prior[2];
				fits.set(from, pulse ? { grid: pulse } : null);
			}
		}
		const fit = fits.get(from);
		if (!fit) continue;
		const { grid, beats } = fit;
		// A sparse intro can establish half time. Reconsider it when the next three clips
		// independently agree with the longer fit, then propagate that pulse forward.
		const refitIntro =
			i === left && window.length === 5 && window.slice(2).every((s) => s.result && Math.abs(s.result[0] - grid[0]) < 1);
		const prior = i > left ? ordered[i - 1].grid : refitIntro ? undefined : ordered[i].grid;
		const aligned = alignPulse(grid, prior, ordered[i].start);
		const segment = ordered[i];
		segment.grid = aligned;
		let timestamps = aligned === grid ? beats : undefined;
		if (beats && aligned[0] === grid[0] / 2) {
			const parity = Math.abs(Math.round(((aligned[2] - beats[0]) * grid[0]) / 60)) % 2;
			timestamps = beats.filter((_, j) => j % 2 === parity);
		}
		segment.beats = timestamps && preferTrackedBeats(segment.features, timestamps, 60 / aligned[0]) ? timestamps : undefined;
	}
}

// When every other onset is accented, keep the established pulse and the same beat parity.
export function alignPulse(grid: BeatGrid, previous: BeatGrid | undefined, time: number): BeatGrid {
	if (!previous) return grid;
	const [tempo, score, phase] = grid;
	const [old, , origin] = previous;
	let speed = tempo;
	if (Math.abs(tempo / 2 - old) < 1) speed = tempo / 2;
	else if (tempo * 2 <= maxTempo && Math.abs(tempo * 2 - old) < 1) speed = tempo * 2;
	else if (tempo !== old) return grid;
	const predicted = origin + (Math.round(((time - origin) * old) / 60) * 60) / old;
	const observed = phase + (Math.round(((predicted - phase) * tempo) / 60) * 60) / tempo;
	const aligned = observed + (Math.round(((predicted - observed) * speed) / 60) * 60) / speed;
	// Check for offbeats after folding half/double time too, so seeking keeps the same pulse.
	if (Math.abs(aligned - predicted) > (0.35 * 60) / speed) return [old, score, origin];
	return speed === tempo ? grid : [speed, score, aligned];
}
