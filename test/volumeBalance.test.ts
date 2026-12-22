import assert from "node:assert/strict";
import { test } from "node:test";
import {
	balanceDb,
	balanceGain,
	balanceLabel,
	LoudnessMeter,
	playerLoudness,
	selectedAudioFormat,
} from "../src/inject/plugins/player-volumeBalance/loudness";
import { audioBody, audioClusters, audioRequest } from "../src/inject/plugins/player-volumeBalance/sabr";
import { mergeSettings } from "../src/util/settings";

test("native volume label follows track gain, including the boost limit", () => {
	assert.equal(balanceLabel(-23.16), "↑ 2.3x");
	assert.equal(balanceLabel(-10), "↓ 0.5x");
	assert.equal(balanceLabel(-16), "1.0x");
	assert.equal(balanceLabel(-40), "↑ 5.0x");
	assert.equal(-40 + balanceDb(-40), -26);
});

test("volume balance defaults to disabled and respects saved settings", () => {
	assert.equal(mergeSettings({})["player.settings.volumeBalance"], false);
	assert.equal(mergeSettings({ "player.settings.volumeBalance": false })["player.settings.volumeBalance"], false);
	assert.equal(mergeSettings({ "player.settings.volumeBalance": true })["player.settings.volumeBalance"], true);
});

test("match DRC by request or unique playback stats even with identical itags", () => {
	const original = { itag: 251, mimeType: "audio/webm; codecs=opus", lastModified: "1", trackAbsoluteLoudnessLkfs: -20.99 };
	const drc = { ...original, lastModified: "2", trackAbsoluteLoudnessLkfs: -15.8 };
	const tracks = [original, drc];
	assert.equal(selectedAudioFormat(tracks, 251), undefined);
	assert.equal(selectedAudioFormat(tracks, 251, undefined, "41%/41% DRC (cont.-15.8dB tgt.-14.0dB)"), drc);
	assert.equal(selectedAudioFormat(tracks, 251, { itag: 251, modified: 2 }), drc);
	assert.equal(selectedAudioFormat(tracks, 140, { itag: 251, modified: 2 }), undefined);
	assert.equal(playerLoudness(original, drc), -15.8);
	assert.equal(playerLoudness(original, { trackAbsoluteLoudnessLkfs: NaN }), -20.99);
	assert.equal(playerLoudness({ ...original, loudnessTargetLkfs: -14 }, { loudnessDb: -1.8 }), -15.8);
});

test("use YouTube absolute loudness before the complete track is available", () => {
	const initial = playerLoudness({ trackAbsoluteLoudnessLkfs: -23.15, perceptualLoudnessDb: -21, loudnessDb: -9.15 });
	assert.equal(initial, -23.15);
	assert.ok(Math.abs(balanceGain(initial!, 41, 0.41) - 2.28) < 0.01);
	assert.equal(playerLoudness({ perceptualLoudnessDb: -20 }), -20);
	assert.equal(playerLoudness({ loudnessDb: 7.66, loudnessTargetLkfs: -14 }), -6.34);
	assert.equal(playerLoudness({ loudnessDb: 0, loudnessTargetLkfs: -14 }), -14);
});

test("missing or invalid metadata leaves playback unchanged until full analysis", () => {
	assert.equal(playerLoudness(), undefined);
	assert.equal(playerLoudness({ trackAbsoluteLoudnessLkfs: NaN, perceptualLoudnessDb: -100 }), undefined);
	assert.equal(playerLoudness({ loudnessDb: 3 }), undefined);
});

test("integrated stereo loudness matches FFmpeg ebur128 across arbitrary packet boundaries", () => {
	const meter = new LoudnessMeter();
	const tone = Float32Array.from({ length: 144000 }, (_, i) => 0.1 * Math.sin((2 * Math.PI * i) / 48));
	for (let i = 0; i < tone.length; i += 913) {
		const packet = tone.subarray(i, i + 913);
		meter.push(packet, packet);
	}
	assert.ok(Math.abs(meter.integrated()! + 20) < 0.06);
	const quiet = tone.map((x) => x / 100);
	meter.push(quiet, quiet);
	assert.ok(Math.abs(meter.integrated()! + 20) < 0.35);
});

test("silence and incomplete windows do not produce a gain", () => {
	const meter = new LoudnessMeter();
	const silence = new Float32Array(48000);
	meter.push(silence, silence);
	assert.equal(meter.integrated(), null);
	const short = new LoudnessMeter();
	short.push(silence.fill(1).subarray(0, 19000), silence);
	assert.equal(short.integrated(), null);
});

test("compensate existing attenuation once and cap quiet track boost", () => {
	assert.ok(Math.abs(balanceGain(-5.88, 41, 0.16098442536723762) - 10 ** (-2 / 20)) < 0.0001);
	assert.equal(balanceGain(-16, 50, 0.5), 1);
	assert.equal(balanceGain(-50, 100, 1), 10 ** (14 / 20));
	assert.equal(balanceGain(-18, 0, 0), 1);
});

const request = audioRequest(Uint8Array.of(10, 0, 18, 5, 8, 251, 1, 16, 42, 26, 0, 138, 1, 0))!;

test("SABR keeps only the requested audio format and ignores its own requests", () => {
	const body = audioBody(request, 0);
	assert.deepEqual([...body], [10, 6, 224, 1, 0, 192, 2, 1, 32, 0, 130, 1, 5, 8, 251, 1, 16, 42]);
	assert.equal(audioRequest(body), undefined);
	assert.throws(() => audioRequest(Uint8Array.of(10, 3, 0)), /Short SABR/);
});

test("assemble split media parts and reject gaps or truncated segments", async (t) => {
	let offset = 0,
		size = 3;
	t.mock.method(
		globalThis,
		"fetch",
		async () =>
			new Response(
				Uint8Array.of(
					20,
					15,
					24,
					251,
					1,
					32,
					42,
					48,
					offset,
					72,
					1,
					88,
					0,
					96,
					10,
					112,
					size,
					21,
					2,
					0,
					1,
					21,
					3,
					0,
					2,
					3,
					22,
					1,
					0,
				),
			),
	);
	const source = new Request("https://example.org/");
	const next = () => audioClusters(source, request, 3, new AbortController().signal).next();
	assert.deepEqual((await next()).value, Uint8Array.of(1, 2, 3));
	offset = 1;
	await assert.rejects(next(), /Non-contiguous/);
	offset = 0;
	size = 4;
	await assert.rejects(next(), /Incomplete/);
});
