import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import sharp from "sharp";

test("Chrome listing refuses unsafe edits and resumes only confirmed uploads", async (t) => {
	const { updateListing } = await import(new URL("../build/store/update.mjs", import.meta.url).href);
	const root = await mkdtemp(resolve(".store-update-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(resolve(root, "descriptions"));
	const description = resolve(root, "descriptions/zh-CN.txt");
	const copy = "免费开源" + "\nhttps://github.com/xlch88/YouTubeTweak\n" + "示例文案".repeat(60);
	await writeFile(description, copy);
	const images = resolve(root, "img/screenshot/zh-CN");
	await mkdir(images, { recursive: true });
	for (let i = 1; i <= 5; i++) {
		await sharp({ create: { width: 1280, height: 800, channels: 3, background: { r: i, g: 100, b: 90 } } })
			.png()
			.toFile(resolve(images, i + ".png"));
	}
	const state = {
		selected: "zh-CN",
		description: "old",
		urls: [["https://icon"], ["https://old1", "https://old2"], [], [], []],
		notice: "",
		busy: false,
	};
	const actions: string[] = [];
	let rejectDialog = true;
	let failUpload = true;
	const uploads: string[] = [];
	// Simulate the CDP boundary without connecting to Chrome or using real store files.
	async function call(method: string, params: { files: string[]; expression: string }) {
		if (method === "DOM.setFileInputFiles") {
			const file = params.files[0];
			uploads.push(file);
			if (failUpload && file.endsWith("3.png")) throw Error("upload interrupted");
			state.urls[1].push("https://cdn/" + uploads.length);
			return {};
		}
		assert.equal(method, "Runtime.evaluate");
		const [, action, , , input] = JSON.parse(params.expression.slice(params.expression.lastIndexOf(")(...") + 5, -1));
		actions.push(action);
		if (action === "input") return { result: { objectId: "test" } };
		if (action === "confirm") {
			if (rejectDialog) throw Error("unexpected confirmation");
			state.urls[1].shift();
		}
		if (action === "fill") state.description = input;
		if (action === "save") state.notice = "已成功保存内容。";
		return { result: { value: action === "read" ? structuredClone(state) : action === "options" ? ["zh-CN"] : true } };
	}
	const run = (flags: Record<string, boolean> = {}) => updateListing(call, { lang: "zh-CN", ...flags }, root);
	const apply = { apply: true, replace: true };
	await run();
	await assert.rejects(run({ replace: true }), /Check --apply/);
	await assert.rejects(run({ apply: true }), /require --replace/);
	assert(!actions.includes("remove"));
	await assert.rejects(run(apply), /unexpected confirmation/);
	assert.equal(uploads.length, 0);
	rejectDialog = false;
	await assert.rejects(run(apply), /upload interrupted/);
	assert(!actions.includes("save"));
	assert.equal(state.urls[1].length, 2);
	state.urls[1].reverse();
	await assert.rejects(run(apply), /Remote images differ/);
	assert.equal(uploads.length, 3);
	state.urls[1].reverse();
	failUpload = false;
	await run(apply);
	assert.equal(uploads[3], resolve(images, "3.png"));
	assert.equal(state.description, copy);
	await run({ verify: true });
	await run(apply);
	assert.equal(uploads.length, 6);
	assert.equal(actions.filter((a) => a === "save").length, 1);
	await writeFile(description, copy.replace("免费开源", "MIT"));
	await assert.rejects(run(apply), /Invalid description/);
	await writeFile(description, copy);
	await writeFile(resolve(images, "2.png"), "invalid");
	await assert.rejects(run(apply));
	assert.equal(uploads.length, 6);
});
