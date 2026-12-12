import assert from "node:assert/strict";
import { test } from "node:test";
import defaultConfig, { normalizeConfig } from "../src/defaultConfig";

test("legacy watch layout selections retain their description and recommendation settings", () => {
	for (const [legacy, description, compactList] of [
		[true, true, true],
		[false, false, false],
		["off", false, false],
		["2026-06-12", true, true],
		["2026-12-12", true, false],
		["unknown", false, false],
	] as const) {
		const migrated = normalizeConfig({ "rollback.playerUI": legacy });
		assert.equal(migrated["rollback.description"], description);
		assert.equal(migrated["rollback.compactList"], compactList);
		assert.equal({ ...defaultConfig, ...migrated }["rollback.titleFont"], false);
		assert.ok(!("rollback.playerUI" in migrated));
	}
});

test("title font rollback works independently of the old layout selection", () => {
	const settings = normalizeConfig({ "rollback.playerUI": "off", "rollback.titleFont": true });
	assert.equal(settings["rollback.titleFont"], true);
	assert.equal(settings["rollback.description"], false);
	assert.equal(settings["rollback.compactList"], false);
});

test("explicit rollback choices take precedence over legacy settings and survive repeated normalization", () => {
	const compactOnly = { "rollback.description": false, "rollback.compactList": true };
	const normalized = normalizeConfig({ ...compactOnly, "rollback.playerUI": "2026-12-12" });
	assert.equal(normalized["rollback.description"], false);
	assert.equal(normalized["rollback.compactList"], true);
	assert.deepEqual(normalizeConfig(normalized), normalized);
	assert.ok(!("rollback.description" in normalizeConfig({})));
});
