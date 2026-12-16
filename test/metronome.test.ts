import assert from "node:assert/strict";
import { test } from "node:test";
import { addSegment, alignPulse, detectTempo, guessMeter, playbackOffset, type Onset, type Segment } from "../src/inject/plugins/other-metronome/tempo";
import { mergeSettings } from "../src/util/settings";
import { observeAudio } from "../src/inject/plugins/other-metronome/webm";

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

test("double-time subdivisions preserve the established pulse and beat parity", () => {
	const [tempo, , phase] = alignPulse([160, 20, 0], [80, 22, 0.375], 90);
	assert.equal(tempo, 80);
	assert.ok(Math.abs(phase - 90.375) < 0.001);
	assert.equal(alignPulse([70, 22, 0.3], [140, 25, 0.3], 30)[0], 140);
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
	assert.ok(queue[2].result![0] > 200);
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
