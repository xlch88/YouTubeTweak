import assert from "node:assert/strict";
import { test } from "node:test";
import { classicGuide } from "../src/inject/util/classicGuide";
import defaultConfig, { normalizeConfig } from "../src/defaultConfig";
import { parseSettings } from "../src/util/settings";

test("watch spacing defaults to the avatar and preserves a fixed gap of zero", () => {
	const legacy = { ...defaultConfig, ...parseSettings({ "rollback.playerUI": true }) };
	assert.equal(legacy["rollback.playerSpacing"], "avatar");
	const fixed = { "rollback.playerSpacing": "fixed", "rollback.bottomGap": 0 };
	assert.deepEqual(parseSettings(fixed, true), fixed);
	assert.throws(() => parseSettings({ "rollback.playerSpacing": "invalid" }, true));
	for (const gap of [-1, 0.5, 1001, "92"]) {
		assert.throws(() => parseSettings({ "rollback.bottomGap": gap }, true));
	}
});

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

test("classic sidebar is opt-in and preserves native sections, handlers and unknown entries", () => {
	assert.equal(defaultConfig["rollback.sidebar"], false);
	assert.deepEqual(parseSettings({ "rollback.sidebar": true }, true), { "rollback.sidebar": true });
	const entry = (browseId: string) => ({ guideEntryRenderer: { navigationEndpoint: { browseEndpoint: { browseId } } } });
	const home = entry("FEwhat_to_watch");
	const library = { guideCollapsibleSectionEntryRenderer: { headerEntry: entry("FElibrary"), sectionItems: [entry("FEhistory")] } };
	const more = { guideCollapsibleSectionEntryRenderer: { sectionItems: [entry("FEstorefront")] } };
	const headerEntry = entry("FEsubscriptions");
	const sectionItems = Array.from({ length: 80 }, (_, i) => entry("channel" + i));
	const handlerDatas = [{ action: "subscribe" }];
	const subscriptions = { guideCollapsibleSectionEntryRenderer: { headerEntry, sectionItems, handlerDatas, isCollapsed: true } };
	const data = { items: [{ guideSectionRenderer: { items: [home, library, subscriptions, more] } }] };
	const original = structuredClone(data);
	const result = classicGuide(data);
	assert.deepEqual(data, original);
	assert.deepEqual(result.items, [
		{ guideSectionRenderer: { items: [home] } },
		{
			guideSubscriptionsSectionRenderer: {
				handlerDatas,
				items: [{ guideCollapsibleSectionEntryRenderer: { headerEntry } }, ...sectionItems],
			},
		},
		{ guideSectionRenderer: { items: [library] } },
		{ guideSectionRenderer: { items: [more] } },
	]);
	assert.equal(classicGuide(result), result);
	for (const items of [[home], [home, library], [home, subscriptions], [home, library, subscriptions, subscriptions]]) {
		const incomplete = { items: [{ guideSectionRenderer: { items } }] };
		assert.equal(classicGuide(incomplete), incomplete);
	}
});
