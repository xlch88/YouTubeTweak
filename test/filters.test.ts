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
