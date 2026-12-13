import assert from "node:assert/strict";
import { test } from "node:test";
import { watchVideoId } from "../src/util/watchVideoId";

test("watch and desktop Shorts URLs share one video identity", () => {
	const id = "9fiL8t7z0T8";
	for (const url of [
		`https://www.youtube.com/watch?list=123&v=${id}`,
		`https://m.youtube.com/watch?v=${id}`,
		`https://www.youtube.com/shorts/${id}`,
		`https://www.youtube.com/shorts/${id}/?v=znLRkfNiYfI`,
		`https://www.youtube.com/shorts/${id}#comments`,
	])
		assert.equal(watchVideoId(url), id);
});

test("ignore mobile Shorts, different origins and invalid video paths", () => {
	for (const url of [
		undefined,
		"https://m.youtube.com/shorts/9fiL8t7z0T8",
		"https://www.youtube.com.example.com/shorts/9fiL8t7z0T8",
		"https://www.youtube.com/shorts/9fiL8t7z0T8more",
		"https://www.youtube.com/shorts/9fiL8t7z0T8/extra",
		"https://www.youtube.com/watch?v=short",
	])
		assert.equal(watchVideoId(url), "");
});
