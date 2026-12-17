import assert from "node:assert/strict";
import test from "node:test";
import { framePalette } from "../src/inject/util/framePalette";

test("single-color footage does not invent neighboring hues or pick black bars and isolated noise", () => {
	const pixels = new Uint8ClampedArray(32 * 18 * 4);
	for (let i = 0; i < 32 * 18; i++) pixels.set([i < 320 ? 180 : 0, 0, 0, 255], i * 4);
	pixels.set([0, 255, 0, 255]);
	assert.deepEqual(framePalette(pixels, 32), Array(5).fill("#eb0000"));
});

test("five distinct colors retain their screen order and repeat deterministically", () => {
	const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 0, 255, 255, 255, 255, 0, 255]);
	const colors = framePalette(pixels, 5);
	assert.deepEqual(colors, ["#ff0000", "#00ff00", "#0000ff", "#ff00ff", "#ffff00"]);
	assert.deepEqual(framePalette(pixels, 5), colors);
});

test("monochrome video stays neutral and a blackout holds the last palette", () => {
	assert.deepEqual(framePalette(new Uint8ClampedArray([100, 100, 100, 255]), 1), Array(5).fill("#9b9b9b"));
	assert.equal(framePalette(new Uint8ClampedArray([0, 0, 0, 255]), 1), null);
});
