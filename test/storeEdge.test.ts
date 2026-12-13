import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

test("Edge rejects the wrong product, missing languages and incompatible write options", async (t) => {
	const { updateEdge } = await import(new URL("../build/store/edge.mjs", import.meta.url).href);
	const root = await mkdtemp(resolve(".store-edge-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	let url = "/wrong",
		closed = 0;
	const shared = {
		assets: async () => ({ code: "zh-CN", groups: new Map() }),
		until: async (_: string, check: () => Promise<unknown>) => check(),
		connect: async (_: string, path: string) => ({
			socket: {
				close() {
					closed++;
				},
			},
			call: async (method: string, { expression }: { expression: string }) => {
				assert.equal(method, "Runtime.evaluate");
				const row = { cells: [{ innerText: "Chinese (China)" }], querySelector: () => true };
				const value = runInNewContext(expression, {
					location: { origin: "https://partner.microsoft.com", pathname: url || path },
					document: { body: { innerText: "Store Listings" }, querySelectorAll: (s: string) => (s === "tbody tr" ? [row] : []) },
				});
				return { result: { value } };
			},
		}),
	};
	const run = (options: object) => updateEdge({ port: "9222", lang: "zh-CN", ...options }, shared, root);
	for (const opts of [
		{ apply: true, verify: true },
		{ replace: true },
		{ lang: "nonexistent" },
		{ text: true, replace: true, apply: true },
	])
		await assert.rejects(run(opts), /Invalid Edge options/);
	assert.equal(closed, 0);
	await assert.rejects(run({ apply: true, replace: true }), /Wrong Edge product/);
	url = "";
	await assert.rejects(run({ apply: true, replace: true }), /Unexpected language list/);
	assert.equal(closed, 2);
});
