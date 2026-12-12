import assert from "node:assert/strict";
import { test } from "node:test";
import { previewJson, RAW_PREVIEW_LIMIT } from "../src/entrypoints/popup/pages/insights/rawJson";

test("raw data preview includes the limit and counts formatting and escaped characters", () => {
	const data = { text: "", tracks: [{ name: 'a\n"b"' }, null, false, 42] };
	data.text = "x".repeat(RAW_PREVIEW_LIMIT - JSON.stringify(data, null, 2).length);
	assert.equal(previewJson(data), JSON.stringify(data, null, 2));
	data.text += "x";
	assert.equal(previewJson(data), "");
});

test("oversized responses stop before reading the rest of the data", () => {
	const data = {
		contents: [{ text: "x".repeat(RAW_PREVIEW_LIMIT + 1) }],
		get tail() {
			return assert.fail("The rest of the response should not be traversed or formatted");
		},
	};
	assert.equal(previewJson(data), "");
});
