import assert from "node:assert/strict";
import test from "node:test";
import { buttonOrder, functionButtons, widgets } from "../src/util/functionButtons";
import { mergeSettings, parseSettings } from "../src/util/settings";

test("each widget gets an independent player button without changing existing visibility", () => {
	for (const widget of widgets) {
		const settings = mergeSettings({ [widget.key]: true });
		assert.equal(settings[widget.button], false);
		assert.equal(functionButtons.filter((item) => item.key === widget.button).length, 1);
		assert.equal(mergeSettings({ [widget.button]: true })[widget.key], false);
	}
});

test("button order keeps saved positions and appends new controls exactly once", () => {
	const order = buttonOrder(["mirror", "rotate"]);
	assert.deepEqual(order.slice(0, 2), ["mirror", "rotate"]);
	assert.deepEqual(
		order.slice(2),
		functionButtons.slice(2).map((item) => item.icon),
	);
	assert.deepEqual(buttonOrder(order), order);
	const key = "player.ui.functionButtons.order";
	for (const invalid of [["rotate", "rotate"], ["unknown"], 1]) {
		assert.throws(() => parseSettings({ [key]: invalid }, true));
		assert.deepEqual(mergeSettings({ [key]: invalid })[key], []);
	}
});
