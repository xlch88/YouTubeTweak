export type Onset = [time: number, flux: number, bass: number];
type BeatGrid = [tempo: number, score: number, phase: number];
export type Segment = { start: number; end: number; features: Onset[]; result: BeatGrid | null; grid?: BeatGrid };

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

// Fold onset peaks into one period. A narrow triangular window tolerates timer jitter.
export function detectTempo(frames: Onset[], live = false): BeatGrid | null {
	if (frames.length < 8) return null;
	const start = frames[0][0];
	const end = frames.at(-1)![0];
	const mean = frames.reduce((s, f) => s + f[1], 0) / frames.length;
	const peaks = frames.filter(([, x], i) => x > mean * (live ? 1.5 : 2.2) && x > frames[i - 1]?.[1] && x >= frames[i + 1]?.[1]);
	if (end - start < 6 || peaks.length < 8) return null;
	let best: BeatGrid | null = null;
	let contrast = 0;
	for (let k = 280; k <= 840; k++) {
		const period = 240 / k;
		const bins = new Float64Array(Math.round(period / 0.012));
		for (const [t, x] of peaks) {
			const j = Math.round(((t - start) / period) * bins.length);
			for (let d = -2; d <= 2; d++)
				bins[(j + d + bins.length) % bins.length] += (3 - Math.abs(d)) * Math.min(x / mean, live ? 6 : 18);
		}
		const max = Math.max(...bins);
		const score = (max * Math.sqrt(period)) / (end - start);
		if (!best || score > best[1]) {
			best = [k / 4, score, start + (bins.indexOf(max) * period) / bins.length];
			contrast = (max * bins.length) / bins.reduce((sum, v) => sum + v, 0);
		}
	}
	// A busy but unmetered passage also scores highly. Demand a peak above its own background.
	return contrast >= (end - start < 15 ? 1.8 : 1.3) ? best : null;
}
// Compare the decoded grid with nearby attacks in the actual playback graph.
// Give each beat one vote so a single loud hit cannot pull the clock away.
export function playbackOffset(frames: Onset[], phase: number, period: number) {
	const votes: number[] = [];
	let beat = -Infinity, peak = 0;
	for (let i = frames.length - 1; i >= 0; i--) {
		const [time, flux] = frames[i];
		if (time < frames[frames.length - 1][0] - 8) break;
		const n = Math.round((time - phase) / period);
		const delta = time - phase - n * period;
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
	if (votes.length < 8) return 0;
	votes.sort((a, b) => a - b);
	const median = votes[Math.floor(votes.length / 2)];
	return votes.filter((v) => Math.abs(v - median) < 0.015).length >= votes.length * 0.6 ? median : 0;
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
	const fits = new Map<number, BeatGrid | null>();
	for (let i = Math.max(left, index - 4); i <= Math.min(right, index + 4); i++) {
		const from = Math.max(left, Math.min(i - 2, right - 4));
		if (index < from || index >= from + 5) continue;
		const window = ordered.slice(from, Math.min(right + 1, from + 5));
		if (!fits.has(from)) {
			const frames = window.flatMap((s) => s.features);
			const grid = detectTempo(frames);
			const supported =
				grid && grid[1] > 11 && (window.length >= 5 || window.some((s) => s.result && Math.abs(s.result[0] - grid[0]) < 1));
			fits.set(from, supported && grid ? refineAttack(frames, grid) : null);
		}
		const grid = fits.get(from);
		if (!grid) continue;
		// A sparse intro can establish half time. Reconsider it when the next three clips
		// independently agree with the longer fit, then propagate that pulse forward.
		const refitIntro = i === left && window.length === 5 && window.slice(2).every((s) => s.result && Math.abs(s.result[0] - grid[0]) < 1);
		const prior = i > left ? ordered[i - 1].grid : refitIntro ? undefined : ordered[i].grid;
		ordered[i].grid = alignPulse(grid, prior, ordered[i].start);
	}
}

// When every other onset is accented, keep the established pulse and the same beat parity.
export function alignPulse(grid: BeatGrid, previous: BeatGrid | undefined, time: number): BeatGrid {
	if (!previous) return grid;
	const [tempo, score, phase] = grid;
	const [old, , origin] = previous;
	// Keep the same beat after a seek into a passage dominated by offbeats.
	if (tempo === old) {
		const cycles = ((phase - origin) * tempo) / 60;
		return Math.abs(cycles - Math.round(cycles)) > 0.35 ? [tempo, score, origin] : grid;
	}
	if (Math.abs(tempo / 2 - old) >= 1 && Math.abs(tempo * 2 - old) >= 1) return grid;
	const predicted = origin + (Math.round(((time - origin) * old) / 60) * 60) / old;
	const observed = phase + (Math.round(((predicted - phase) * tempo) / 60) * 60) / tempo;
	const speed = tempo > old ? tempo / 2 : tempo * 2;
	const aligned = observed + (Math.round(((predicted - observed) * speed) / 60) * 60) / speed;
	return [speed, score, aligned];
}
