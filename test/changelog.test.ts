import assert from "node:assert/strict";
import { test } from "node:test";
import { createChangelogFetcher } from "../src/util/versionNotice";

test("summary, unread releases and history share one static GitHub request", async () => {
	let requests = 0;
	const load = createChangelogFetcher(async (url, options) => {
		requests++;
		assert.equal(url, "https://raw.githubusercontent.com/xlch88/YouTubeTweak/refs/heads/main/changelog.json");
		assert.equal(options?.credentials, "omit");
		return Response.json({
			releases: ["2.0.0", "4.0.0", "1.0.0", "3.0.0", "2.0.0"].map((version) => ({ version, changes: { en: {}, ja: {} } })),
		});
	});
	const [summary, unread] = await Promise.all([
		load({ newVersion: "3.0.0", limit: 1 }),
		load({ newVersion: "3.0.0", oldVersion: "1.0.0" }),
	]);
	assert.equal(summary.nextStart, "3.0.0");
	assert.deepEqual(summary.releases[0].changes, { en: {}, ja: {} });
	assert.deepEqual(
		unread.releases.map((item) => item.version),
		["3.0.0", "2.0.0"],
	);
	const history = await load({ start: summary.nextStart, limit: 2 });
	assert.deepEqual(
		history.releases.map((item) => item.version),
		["2.0.0", "1.0.0"],
	);
	assert.equal(history.hasMore, false);
	assert.equal(requests, 1);
});

test("failed GitHub requests and malformed changelogs can be retried", async () => {
	const responses = [new Response(null, { status: 503 }), Response.json({}), Response.json({ releases: [] })];
	const load = createChangelogFetcher(async () => responses.shift()!);
	await assert.rejects(load(), /HTTP 503/);
	await assert.rejects(load(), /Invalid changelog/);
	assert.deepEqual((await load()).releases, []);
});
