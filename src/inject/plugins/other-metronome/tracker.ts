import type { Onset } from "./tempo";

type Path = {
	period: number;
	seed: number;
	time: number;
	score: number;
	count: number;
	previous: Path | null;
};

// Multi-hypothesis tracking inspired by Dixon's BeatRoot (2007).
export function trackBeats(frames: Onset[]) {
	if (frames.length < 8 || frames.at(-1)![0] - frames[0][0] < 6) return null;
	const mean = frames.reduce((sum, f) => sum + f[1], 0) / frames.length;
	const prefix = new Float64Array(frames.length + 1);
	for (let i = 0; i < frames.length; i++) prefix[i + 1] = prefix[i] + frames[i][1];
	const events: { time: number; flux: number; weight: number }[] = [];
	for (let i = 1; i < frames.length - 1; i++) {
		const [time, flux] = frames[i];
		const lo = Math.max(0, i - 100);
		const hi = Math.min(frames.length, i + 100);
		const scale = 0.65 * mean + (0.35 * (prefix[hi] - prefix[lo])) / (hi - lo);
		if (flux <= scale * 1.6 || flux <= frames[i - 1][1] || flux < frames[i + 1][1]) continue;
		const previous = events.at(-1);
		if (previous && time - previous.time < 0.055) {
			if (previous.flux >= flux) continue;
			events.pop();
		}
		events.push({ time, flux, weight: Math.sqrt(Math.min(18, flux / scale)) });
	}
	if (events.length < 8) return null;

	// Accumulate intervals in 5 ms bins. Longer distances help separate
	// close tempos even when a single attack is several frames late.
	const intervals = new Float64Array(601);
	for (let i = 0; i < events.length; i++) {
		for (let j = i + 1; j < events.length; j++) {
			const bin = Math.round((events[j].time - events[i].time) * 200);
			if (bin >= intervals.length) break;
			intervals[bin] += events[i].weight * events[j].weight;
		}
	}
	const candidates = [];
	for (let bpm = 70; bpm <= 210; bpm += 0.25) {
		const period = 60 / bpm;
		let support = 0;
		for (let n = 1; n * period < 2.96; n++) {
			const center = Math.round(n * period * 200);
			for (let d = -6; d <= 6; d++) support += (intervals[center + d] * (7 - Math.abs(d))) / Math.sqrt(n);
		}
		candidates.push({ period, support: support * Math.sqrt(period) });
	}
	const periods: number[] = [];
	for (const { period } of candidates.sort((a, b) => b.support - a.support)) {
		if (periods.every((p) => Math.abs(p - period) > 0.018)) periods.push(period);
		if (periods.length === 8) break;
	}

	// Keep independent tempo/phase hypotheses. For an ambiguous onset both
	// accepting it and waiting for the next attack remain possible.
	let paths: Path[] = [];
	for (const { time, weight } of events) {
		const next: Path[] = [];
		if (time - events[0].time < 4) {
			for (const period of periods) next.push({ period, seed: period, time, score: weight, count: 1, previous: null });
		}
		for (const path of paths) {
			const elapsed = time - path.time;
			if (elapsed > 5) continue;
			const count = Math.round(elapsed / path.period);
			const error = elapsed - count * path.period;
			const tolerance = Math.min(0.075, path.period * 0.16);
			if (!count || Math.abs(error) > 0.02) next.push(path);
			if (!count || Math.abs(error) > tolerance) continue;
			// Pull the local estimate back toward its seed to limit drift during fills.
			const period = path.period + 0.15 * (path.seed - path.period) + (0.012 * error) / count;
			const hit = time - 0.82 * error;
			next.push({
				period,
				seed: path.seed,
				time: hit,
				score: path.score + weight * (1 - Math.abs(error) / tolerance) - 0.2 * (count - 1),
				count: path.count + count,
				previous: path,
			});
		}
		next.sort((a, b) => b.score - a.score);
		paths = [];
		for (const p of next) {
			if (paths.some((q) => Math.abs(q.period - p.period) < 0.009 && Math.abs(q.time - p.time) < 0.03)) continue;
			paths.push(p);
			if (paths.length === 48) break;
		}
	}
	const best = paths.filter((p) => p.count >= 8).sort((a, b) => b.score * Math.sqrt(b.period) - a.score * Math.sqrt(a.period))[0];
	if (!best) return null;
	// Only interpolate missing beats on the winning path.
	const beats = new Array<number>(best.count);
	for (let p: Path | null = best; p; p = p.previous) {
		beats[p.count - 1] = p.time;
		if (!p.previous) break;
		const step = (p.time - p.previous.time) / (p.count - p.previous.count);
		for (let i = p.previous.count; i < p.count - 1; i++) beats[i] = p.previous.time + step * (i - p.previous.count + 1);
	}
	const tempo = (60 * (beats.length - 1)) / (beats.at(-1)! - beats[0]);
	// Compare the two pulse positions using 60 ms of bass on either side.
	// The decoded frames are spaced 10 ms apart, with absolute media timestamps.
	const midpoints = beats.slice(1).map((t, i) => (beats[i] + t) / 2);
	const [primary, alternate] = [beats, midpoints].map((times) => {
		let rise = 0;
		let energy = 0;
		let index = 0;
		for (const time of times) {
			while (index < frames.length && frames[index][0] < time - 0.005) index++;
			if (index < 6 || index + 6 > frames.length) continue;
			let delta = 0;
			for (let j = 0; j < 6; j++) delta += frames[index + j][2] - frames[index - 1 - j][2];
			rise += delta;
			energy += Math.abs(delta);
		}
		return { rise, energy };
	});
	const switchPulse = alternate.rise > 2 * Math.max(0, primary.rise) && alternate.rise > alternate.energy * 0.2;
	const pulse = switchPulse ? alternate : primary;
	return { tempo, beats: switchPulse ? midpoints : beats, strongBass: pulse.rise > pulse.energy * 0.65 };
}
