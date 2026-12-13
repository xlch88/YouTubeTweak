import assert from "node:assert/strict";
import { test } from "node:test";
import defaults from "../src/defaultConfig";
import { parseSettings } from "../src/util/settings";
import { stepVolumeMultiplier, volumeMultiplierLabel } from "../src/util/volumeBooster";

test("volume reduction is opt-in and the old wheel stops at unity", () => {
	assert.equal(defaults["player.settings.allowVolumeReduction"], false);
	assert.equal(stepVolumeMultiplier(1.25, -1, false), 1);
	assert.equal(stepVolumeMultiplier(1, -1, false), 1);
	assert.equal(stepVolumeMultiplier(1, 1, false), 1.25);
	assert.equal(volumeMultiplierLabel(false, 1.25, false), "1.25");
});

test("wheel crosses unity both ways and stops at 0.25 and 5", () => {
	let gain = 1.25;
	for (const expected of [1, 0.75, 0.5, 0.25, 0.25]) {
		gain = stepVolumeMultiplier(gain, -1, true);
		assert.equal(gain, expected);
	}
	for (const expected of [0.5, 0.75, 1, 1.25]) {
		gain = stepVolumeMultiplier(gain, 1, true);
		assert.equal(gain, expected);
	}
	assert.equal(stepVolumeMultiplier(5, 1, true), 5);
	assert.equal(volumeMultiplierLabel(false, 0.25, true), "1.0");
	assert.equal(volumeMultiplierLabel(false, 1.25, true), "1.0");
	assert.equal(volumeMultiplierLabel(true, 0.75, true), "0.75");
});

test("volume settings accept quarter-step presets in partial updates", () => {
	for (const value of [0.25, 0.5, 0.75, 1.25, 5]) {
		const patch = { "player.settings.volumeBoosterMultiplier": value };
		assert.deepEqual(parseSettings(patch, true), patch);
	}
	for (const value of [0, 0.3, 1, 5.25]) {
		assert.throws(() => parseSettings({ "player.settings.volumeBoosterMultiplier": value }, true));
	}
});
