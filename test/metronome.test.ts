import assert from "node:assert/strict";
import { test } from "node:test";
import {
	addSegment,
	alignPulse,
	beatShift,
	detectTempo,
	guessMeter,
	playbackFactor,
	playbackOffset,
	preferTrackedBeats,
	type Onset,
	type Segment,
} from "../src/inject/plugins/other-metronome/tempo";
import { mergeSettings } from "../src/util/settings";
import { observeAudio } from "../src/inject/plugins/other-metronome/webm";
import { trackBeats } from "../src/inject/plugins/other-metronome/tracker";
import { subdivisionPulse } from "../src/inject/plugins/other-metronome/harmonics";

test("a common pulse survives competing five- and seven-note groups across decoded and live windows", () => {
	for (const bpm of [96, 112, 125, 144, 156]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [30 + i / 100, 0, 0]);
		for (const count of [4, 5, 6, 7]) {
			for (let j = 0; ; j++) {
				const i = Math.round(6 + (j * 12000) / (bpm * count));
				if (i >= frames.length) break;
				frames[i][1] += count % 2 ? 3 : 1;
			}
		}
		const queue: Segment[] = [];
		for (let i = 0; i < frames.length; i += 1000) addSegment(queue, frames.slice(i, i + 1000));
		for (const grid of [detectTempo(frames, true), ...queue.map((s) => s.grid)]) {
			assert.ok(grid);
			assert.equal(grid[0], bpm);
			assert.ok(Math.abs(grid[2] - 30.06) < 0.012);
		}
	}
});

test("short clips and a single triplet layer cannot override a regular clock", () => {
	const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [i / 100, i % 16 === 0 ? 1 : 0, 0]);
	assert.equal(subdivisionPulse(frames.slice(0, 1000), null), null);
	assert.equal(subdivisionPulse(frames, [187.5, 18, 0]), null);
});

test("consistent bass attacks between bright transients select the alternate pulse", () => {
	const frames: Onset[] = Array.from({ length: 2000 }, (_, i) => [i / 100, 0, 0]);
	for (let i = 5; i < frames.length; i += 50) {
		frames[i][1] = 3;
		for (let j = i + 25; j < i + 35; j++) frames[j][2] = 1;
	}
	const result = trackBeats(frames);
	assert.ok(result);
	assert.equal(result.strongBass, true);
	assert.ok(Math.abs(result.beats[0] - 0.3) < 0.01);
	const queue: Segment[] = [];
	addSegment(queue, frames.slice(0, 1000));
	addSegment(queue, frames.slice(1000));
	assert.equal(queue[1].beats, undefined);
	assert.equal(queue[1].grid?.[2], result.beats[0]);
});

test("follow timing changes only when the attacks move with them", () => {
	const beats = Array.from({ length: 20 }, (_, i) => 0.06 + i * 0.5 + (i % 2) * 0.03);
	const frames = pulseTrain(0, 120);
	assert.equal(preferTrackedBeats(frames, beats, 0.5), false);
	for (let i = 56; i < frames.length; i += 100) {
		frames[i + 3][1] = frames[i][1];
		frames[i][1] = 0;
	}
	assert.equal(preferTrackedBeats(frames, beats, 0.5), true);
	assert.equal(playbackOffset(frames.slice(0, 300), 0.06, 0.5, beats, 0.025), 0.025);
});

test("subdivisions follow tracked beat times and return to the regular grid beyond the window", () => {
	const beats = [30, 30.52, 31.01];
	assert.ok(Math.abs(beatShift(beats, 30.5, 0.5) - 0.02) < 1e-6);
	assert.ok(Math.abs(beatShift(beats, 30.75, 0.5) - 0.015) < 1e-6);
	assert.equal(beatShift(beats, 31.5, 0.5), 0);
	assert.equal(beatShift(undefined, 30.5, 0.5), 0);
});

test("track absolute timestamps and interpolate a missing attack across tempos", () => {
	for (const bpm of [80, 120, 135, 140, 160, 183, 200]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [30 + i / 100, 0, 0]);
		const expected: number[] = [];
		for (let i = 0; ; i++) {
			const frame = frames[Math.round((i * 6000) / bpm) + 7];
			if (!frame) break;
			expected.push(frame[0]);
			if (i !== 16) frame[1] = i % 4 === 0 ? 2 : 1;
		}
		const result = trackBeats(frames);
		assert.ok(result);
		assert.ok(Math.abs(result.tempo - bpm) < 0.1);
		assert.equal(result.beats.length, expected.length);
		assert.ok(result.beats.every((time, i) => Math.abs(time - expected[i]) < 0.01));
	}
});

function pulseTrain(start: number, bpm: number, beatsPerBar = 4): Onset[] {
	const frames: Onset[] = Array.from({ length: 1000 }, (_, i) => [start + i / 100, 0, 0]);
	for (let i = 0; ; i++) {
		const index = Math.round(6 + (i * 6000) / bpm);
		if (index >= frames.length) break;
		const level = (i + Math.round((start * bpm) / 60)) % beatsPerBar === 0 ? 2 : 1;
		frames[index][1] = frames[index][2] = level;
	}
	return frames;
}

test("the metronome is opt-in and accepts a boolean setting", () => {
	assert.equal(mergeSettings({})["other.widgets.metronome"], false);
	assert.equal(mergeSettings({ "other.widgets.metronome": true })["other.widgets.metronome"], true);
});

test("short or silent audio cannot lock the clock", () => {
	assert.equal(detectTempo(pulseTrain(120, 120).slice(0, 500)), null);
	assert.equal(detectTempo(Array.from({ length: 1000 }, (_, i) => [i / 100, 0, 0])), null);
});

test("a regular bass pulse survives dense broadband attacks after a seek", () => {
	const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => {
		const phase = (i * 135) % 6000;
		return [30 + i / 100, 1 + (i % 3) * 0.1, phase < 1200 ? 1 : 0];
	});
	const queue: Segment[] = [];
	for (let i = 0; i < frames.length; i += 1000) addSegment(queue, frames.slice(i, i + 1000));
	assert.ok(queue.every((s) => !s.result && s.grid && Math.abs(s.grid[0] - 135) < 0.5));
	const live = detectTempo(frames.slice(400, 1900), true);
	assert.ok(live && Math.abs(live[0] - 135) < 0.5);
	assert.equal(
		detectTempo(
			frames.map(([time, flux]) => [time, flux, 1]),
			true,
		),
		null,
	);
});

test("resolve competing 3:2 and 4:3 accents only when the kicks confirm the slower grid", () => {
	for (const ratio of [1.5, 4 / 3]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [i / 100, 0, 0]);
		for (let i = 8; i < 2999; i += 6000 / (131 * ratio)) frames[Math.round(i)][1] = 1;
		for (let i = 0; i < 2999; i += 6000 / 131) frames[Math.round(i)][1]++;
		assert.ok(Math.abs(detectTempo(frames)![0] - 131 * ratio) < 0.25);
		for (let i = 0; i < 2999; i += 6000 / 131) frames[Math.round(i)][2] = 1;
		for (const live of [false, true]) {
			const grid = detectTempo(frames, live);
			assert.equal(grid?.[0], 131);
			assert.equal(grid?.[2], 0);
		}
	}
});

test("sixteenth-note bass fills do not double a matching kick and onset pulse", () => {
	for (const bpm of [126, 128, 135, 150]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [i / 100, 0, 0]);
		for (let step = 0; ; step++) {
			const i = Math.round((step * 1500) / bpm);
			if (i >= frames.length) break;
			frames[i][1] = step % 4 ? 0 : 2;
			frames[i][2] = step % 4 ? 0.4 : 1;
		}
		assert.equal(detectTempo(frames, true)?.[0], bpm);
		const queue: Segment[] = [];
		for (let i = 0; i < frames.length; i += 1000) addSegment(queue, frames.slice(i, i + 1000));
		assert.ok(queue.every((s) => s.grid?.[0] === bpm));
	}
});

test("slow bass and sparse attacks stay below 70 BPM in live and decoded audio", () => {
	for (let bpm = 60; bpm < 70; bpm++) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [i / 100, 1 + (i % 3) * 0.1, (i * bpm) % 6000 < 1200 ? 1 : 0]);
		const queue: Segment[] = [];
		for (let i = 0; i < frames.length; i += 1000) addSegment(queue, frames.slice(i, i + 1000));
		assert.ok(Math.abs(detectTempo(frames, true)![0] - bpm) <= 0.5);
		assert.ok(queue.every((s) => s.grid && Math.abs(s.grid[0] - bpm) <= 0.5));
		for (const frame of frames) frame[1] = 0;
		for (let i = 0; i < 2999; i += 6000 / bpm) frames[Math.round(i)][1] = 1;
		assert.ok(Math.abs(detectTempo(frames)![0] - bpm) <= 0.5);
	}
});

test("quiet offbeats need independent bass support to halve a fast pulse", () => {
	for (const bpm of [60, 66, 95, 100]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [i / 100, 0, 0]);
		for (let step = 0; (step * 3000) / bpm < 2999; step++) frames[Math.round((step * 3000) / bpm)][1] = step % 2 ? 0.65 : 1;
		assert.equal(detectTempo(frames, true)?.[0], bpm * 2);
		for (let i = 0; i < frames.length; i++) frames[i][2] = (i * bpm) % 6000 < 1200 ? 1 : 0;
		for (const live of [false, true]) assert.equal(detectTempo(frames, live)?.[0], bpm);
	}
});

test("automatic click rate folds after playback speed, preserving manual overrides", () => {
	assert.equal(playbackFactor(160, 1.25, 1), 1);
	assert.equal(playbackFactor(170, 1.25, 1), 0.5);
	assert.equal(playbackFactor(110, 2, 1), 0.5);
	assert.equal(playbackFactor(125, 4, 1), 0.25);
	assert.equal(playbackFactor(120, 1, 2), 2);
	assert.equal(playbackFactor(120, 1, 0.5), 0.5);
});

test("dense bass pulses above 200 BPM use half time in live and decoded audio", () => {
	for (const tempo of [205, 245.6, 256, 270, 296, 300, 320]) {
		const frames: Onset[] = Array.from({ length: 3000 }, (_, i) => [
			30 + i / 100,
			1 + (i % 3) * 0.1,
			(i * tempo) % 6000 < 1200 ? 1 : 0,
		]);
		const queue: Segment[] = [];
		for (let i = 0; i < frames.length; i += 1000) addSegment(queue, frames.slice(i, i + 1000));
		assert.ok(Math.abs(detectTempo(frames, true)![0] - tempo / 2) <= 0.5, String(tempo));
		assert.ok(queue.every((s) => s.grid && Math.abs(s.grid[0] - tempo / 2) <= 0.5), String(tempo));
	}
});

test("dense subdivisions keep the original pulse after seeking", () => {
	for (const parts of [2, 4]) {
		const queue: Segment[] = [];
		for (let start = 0; start < 60; start += 10) {
			const frames: Onset[] = Array.from({ length: 1000 }, (_, i) => {
				const tick = (start * 100 + i) * 135;
				return [start + i / 100, tick % 6000 < 135 ? 2 : 0, tick % (6000 / parts) < 540 ? 1 : 0];
			});
			addSegment(queue, frames);
			if (queue.length > 1) assert.ok(queue.every((s) => Math.abs(s.grid![0] - 135) < 1));
		}
	}
	assert.equal(alignPulse([270, 19, 30.14], [135, 25, 0.34], 34)[0], 135);
	assert.equal(alignPulse([100.25, 19, 0], [200, 25, 0], 34)[0], 100.25);
});

test("double-time subdivisions preserve the established pulse and beat parity", () => {
	const [tempo, , phase] = alignPulse([160, 20, 0], [80, 22, 0.375], 90);
	assert.equal(tempo, 80);
	assert.ok(Math.abs(phase - 90.375) < 0.001);
	assert.equal(alignPulse([70, 22, 0.3], [140, 25, 0.3], 30)[0], 140);
	// A half-time fit on the offbeat must not shift the cached click after seeking.
	assert.deepEqual(alignPulse([80, 19, 10.281], [160, 22, 0.351], 30), [160, 19, 0.351]);
	assert.deepEqual(alignPulse([160, 21, 40.291], [160, 19, 0.351], 60), [160, 21, 0.351]);
	assert.equal(alignPulse([126, 23, 0.1], [140, 20, 0.3], 40)[0], 126);
});

test("live correction requires repeated nearby attacks and ignores isolated loud hits", () => {
	const frames = pulseTrain(0, 120);
	frames[902][1] = 100;
	assert.ok(Math.abs(playbackOffset(frames, 0.04, 0.5) - 0.02) < 0.001);
	assert.equal(playbackOffset(frames.slice(0, 300), 0.04, 0.5), 0);
	assert.equal(playbackOffset(frames, 0.31, 0.5), 0);
});

test("a louder transient after each kick does not delay the click", () => {
	const queue: Segment[] = [];
	for (const start of [0, 10, 20]) {
		const frames = pulseTrain(start, 120);
		for (let i = 6; i < frames.length; i += 50) {
			for (let j = i; j < i + 14; j++) frames[j][2] = 1;
			frames[i + 7][1] = 3;
		}
		addSegment(queue, frames);
	}
	assert.ok(queue[0].result![2] > 0.11);
	assert.ok(Math.abs(queue[0].grid![2] - 0.06) < 0.015);
	assert.equal(alignPulse([120, 19, 30.31], queue[0].grid, 30)[2], queue[0].grid![2]);
});

test("a sparse half-time intro can be corrected by sustained faster beats", () => {
	const queue: Segment[] = [];
	for (let start = 0; start < 50; start += 10) {
		const frames: Onset[] = Array.from({ length: 1000 }, (_, i) => [start + i / 100, 0, 0]);
		for (let beat = 0; beat < 117; beat += start < 20 ? 2 : 1) {
			const index = Math.round((beat * 6000) / 140) - start * 100;
			if (frames[index]) frames[index][1] = 1;
		}
		addSegment(queue, frames);
		if (start === 10) assert.equal(queue[0].grid?.[0], 70);
	}
	assert.ok(queue.every((segment) => segment.grid?.[0] === 140));
});

test("a quiet breakdown with rapid transient peaks does not displace the surrounding beat", () => {
	const queue: Segment[] = [];
	for (const start of [0, 10, 20, 30, 40]) {
		const frames = pulseTrain(start, start === 20 ? 205 : 120);
		if (start === 20)
			for (const frame of frames) {
				frame[1] *= 0.08;
				frame[2] = 0;
			}
		addSegment(queue, frames);
	}
	assert.equal(queue[2].result![0], 102.5);
	assert.ok(queue.every((segment) => segment.grid?.[0] === 120));
});

test("tempo, onset phase and repeated accents follow the media clock", () => {
	for (const count of [2, 3, 4, 5]) {
		const frames = [...pulseTrain(0, 120, count), ...pulseTrain(10, 120, count)];
		const grid = detectTempo(frames);
		assert.ok(grid);
		assert.equal(grid[0], 120);
		assert.ok(Math.abs(grid[2] - 0.06) < 0.015);
		assert.equal(guessMeter(frames, grid[2], 0.5)?.signature, count + "/4");
	}
});

test("adjacent segments correct an intro outlier without crossing gaps or duplicating data", () => {
	const queue: Segment[] = [];
	addSegment(queue, pulseTrain(0, 161));
	addSegment(queue, pulseTrain(20, 150));
	assert.equal(queue[0].grid, undefined);
	addSegment(queue, pulseTrain(10, 150));
	addSegment(queue, pulseTrain(10, 150));
	assert.equal(queue.length, 3);
	assert.ok(Math.abs(queue[0].result![0] - 161) < 1);
	assert.equal(queue[0].grid?.[0], 150);
});

test("compound meters match repeated triplet subdivisions", () => {
	for (const count of [2, 3, 4]) {
		const frames = [...pulseTrain(0, 120, count), ...pulseTrain(10, 120, count)];
		for (let i = 6; i < frames.length; i += 50) {
			frames[i + 17][1] = frames[i + 33][1] = 0.75;
		}
		assert.equal(guessMeter(frames, 0.06, 0.5)?.signature, count * 3 + "/8");
	}
});

test("audio prefetch forwards original buffers and releases its hook on disable", (t) => {
	const received: Uint8Array[] = [];
	class BufferStub {
		appendBuffer(data: Uint8Array) {
			received.push(data);
		}
	}
	Object.assign(globalThis, { window: { SourceBuffer: BufferStub }, SourceBuffer: BufferStub, AudioDecoder: class {} });
	t.after(() => {
		for (const key of ["window", "SourceBuffer", "AudioDecoder"]) Reflect.deleteProperty(globalThis, key);
	});
	const original = BufferStub.prototype.appendBuffer;
	const controller = new AbortController();
	const segmentsFor = observeAudio(controller.signal, null);
	assert.notEqual(BufferStub.prototype.appendBuffer, original);
	const buffer = new BufferStub();
	const data = new Uint8Array([0, 0, 0, 32]);
	buffer.appendBuffer(data);
	assert.equal(received.length, 1);
	assert.equal(received[0], data);
	addSegment(segmentsFor("first"), pulseTrain(0, 120));
	assert.equal(segmentsFor("first").length, 1);
	assert.equal(segmentsFor("second").length, 0);
	controller.abort();
	assert.equal(BufferStub.prototype.appendBuffer, original);
});

test("closing during WebM prefetch cancels queued work and closes a flushing decoder", (t) => {
	let queued: (() => void) | undefined;
	let decoding = false;
	class BufferStub {
		timestampOffset = 0;
		appendBuffer(data: Uint8Array) {
			return data;
		}
	}
	class Decoder {
		reject?: () => void;
		configure() {}
		flush() {
			decoding = true;
			return new Promise((_, reject) => (this.reject = reject));
		}
		close() {
			decoding = false;
			this.reject?.();
		}
	}
	const globals = {
		SourceBuffer: BufferStub,
		AudioDecoder: Decoder,
		location: new URL("https://www.youtube.com/watch?v=AAAAAAAAAAA"),
		window: {
			SourceBuffer: BufferStub,
			setTimeout(callback: () => void) {
				queued = callback;
				return 1;
			},
			clearTimeout() {
				queued = undefined;
			},
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const controller = new AbortController();
	observeAudio(controller.signal, {
		getVideoData: () => ({ video_id: "AAAAAAAAAAA" }),
		getStatsForNerds: () => ({ codecs: "opus" }),
		classList: { contains: () => false },
	} as unknown as Parameters<typeof observeAudio>[1]);
	const buffer = new BufferStub();
	const cluster = new Uint8Array([31, 67, 182, 117, 144, 129, 142, ...Array(14).fill(0)]);
	assert.equal(buffer.appendBuffer(cluster), cluster);
	assert.ok(queued);
	queued();
	assert.ok(decoding);
	buffer.appendBuffer(cluster);
	const wrapped = BufferStub.prototype.appendBuffer;
	BufferStub.prototype.appendBuffer = function (data) {
		return wrapped.call(this, data);
	};
	const laterHook = BufferStub.prototype.appendBuffer;
	controller.abort();
	assert.equal(decoding, false);
	assert.equal(BufferStub.prototype.appendBuffer, laterHook);
	assert.equal(buffer.appendBuffer(cluster), cluster);
	assert.equal(queued, undefined);
});
