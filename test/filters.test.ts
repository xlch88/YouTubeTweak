import assert from "node:assert/strict";
import test from "node:test";
import { compileFilters, normalizeFilters } from "../src/util/filters";
import { parseSettings } from "../src/util/settings";

test("merge old handles and typed filters without duplicate rules or enabling disabled entries", () => {
	const rules = normalizeFilters(
		[
			{ type: "author", value: "@Alice", enabled: false },
			{ type: "channel", value: "@Alice", enabled: true },
			{ type: "channel", value: "Sora Films", enabled: true },
			{ type: "comment", value: " Café ", enabled: true },
			{ type: "comment", value: "cafe\u0301", enabled: true },
			{ type: "title", value: "café", enabled: true },
		],
		" @ALICE\r\n@Bob\n@bob\ninvalid\n@bad name",
	);
	assert.deepEqual(compileFilters(rules), {
		silent: new Set(),
		author: new Set(["@bob"]),
		channel: new Set(["@alice", "sora films"]),
		comment: ["café"],
		title: ["café"],
	});
});

test("blank or malformed filters cannot match every item", () => {
	for (const item of [
		null,
		{ type: "comment", value: "  ", enabled: true },
		{ type: "title", value: 2 },
		{ type: "author", value: "Bob", enabled: true },
	]) {
		assert.deepEqual(normalizeFilters([item]), []);
		assert.throws(() => parseSettings({ "other.filters.items": [item] }, true));
	}
});

test("silent comments and channel identities survive settings round trips", () => {
	const id = "UCAYfguaShVaNDU561_jJoOQ";
	const rules = normalizeFilters(
		[
			{ type: "author", value: "@Silent", enabled: true, silent: true },
			{ type: "author", value: "@Disabled", enabled: false, silent: true },
			{ type: "channel", value: id, enabled: true, label: "Music", handle: "@Music" },
		],
		"@Legacy",
	);
	const parsed = parseSettings({ "other.filters.items": rules }, true)["other.filters.items"]!;
	assert.deepEqual(parsed, rules);
	const filters = compileFilters(parsed);
	assert.deepEqual([...filters.silent], ["@silent"]);
	assert.ok(filters.author.has("@legacy"));
	assert.ok(filters.channel.has(id));
	assert.ok(filters.channel.has("@music"));
	assert.ok(!filters.channel.has("music"));
});
