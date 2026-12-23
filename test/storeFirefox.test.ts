import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { firefoxListing, languages } from "../build/store/firefox-listing.ts";
import privacy from "../build/store/privacy.json" with { type: "json" };
import english from "../src/assets/i18n/en-US.json" with { type: "json" };
import japanese from "../src/assets/i18n/ja-JP.json" with { type: "json" };

test("AMO text sync backs up the listing, patches changed translations only and verifies readback", async (t) => {
	const { updateFirefox } = await import(new URL("../build/store/firefox.mjs", import.meta.url).href);
	await mkdir(resolve(".output"), { recursive: true });
	const root = await mkdtemp(resolve(".output", "store-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(resolve(root, "descriptions"));
	const description: Record<string, string> = {};
	for (const [lang, locale] of Object.entries(languages)) {
		description[lang] = locale + " https://github.com/xlch88/YouTweak " + "Example ".repeat(30).trim();
		await writeFile(resolve(root, "descriptions", locale + ".txt"), description[lang]);
		const { heading, processing, statistics, ip } = privacy[locale as keyof typeof privacy];
		description[lang] += "\n\n" + ["🔒 " + heading, processing, statistics, ip].join("\n\n");
	}
	const { name, summary } = firefoxListing();
	assert.equal(Object.keys(name).length, 15);
	assert.equal(name["en-US"], english.manifest.name_short);
	assert.equal(summary.ja, japanese.manifest.description);
	assert.ok(name.ru.length <= 50);
	const addon = {
		id: 2953695,
		guid: "youtubetweak@dark495.me",
		slug: "youtube-tweak",
		authors: [{ id: 1 }],
		default_locale: "zh-CN",
		current_version: { version: "3" },
		previews: [],
		name: { ...name, "en-US": "Old name", nl: "Unmanaged" },
		summary: { ...summary, ja: "Old summary" },
		description: { ...description, "zh-CN": "Old description" },
	};
	let writes = 0;
	const client = {
		extensionId: addon.guid,
		async request(path: string, { method, body }: RequestInit) {
			if (path === "accounts/profile/") return Response.json({ id: 1 });
			if (method === "GET") return Response.json(addon);
			assert.equal(method, "PATCH");
			writes++;
			const patch = JSON.parse(String(body));
			assert.deepEqual(patch, {
				name: { "en-US": english.manifest.name_short },
				summary: { ja: japanese.manifest.description },
				description: { "zh-CN": description["zh-CN"] },
			});
			Object.assign(addon.name, patch.name);
			Object.assign(addon.summary, patch.summary);
			Object.assign(addon.description, patch.description);
			return Response.json(addon);
		},
	};
	await updateFirefox({ text: true }, root, client);
	await assert.rejects(updateFirefox({ text: true, verify: true }, root, client), /name.*summary.*description/);
	assert.equal(writes, 0);
	await updateFirefox({ text: true, apply: true }, root, client);
	const backups = resolve(root, "firefox-backups");
	const backup = JSON.parse(await readFile(resolve(backups, (await readdir(backups))[0], "listing.json"), "utf8"));
	assert.equal(backup.name["en-US"], "Old name");
	assert.equal(backup.summary.ja, "Old summary");
	await updateFirefox({ text: true, verify: true }, root, client);
	await updateFirefox({ text: true, apply: true }, root, client);
	assert.equal(writes, 1);
});

test("AMO keeps old images until all five replacements pass readback", async (t) => {
	const { updateFirefox } = await import(new URL("../build/store/firefox.mjs", import.meta.url).href);
	// Keep rapid draft replacements out of the watched project root on Windows.
	await mkdir(resolve(".output"), { recursive: true });
	const root = await mkdtemp(resolve(".output", "store-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const dir = resolve(root, "firefox");
	await mkdir(dir);
	for (const lang of "de-DE en-US es-ES fa-IR fr-FR it-IT ja-JP ko-KR pt-BR ru-RU tr-TR uk-UA vi-VN zh-CN zh-TW".split(" "))
		await writeFile(resolve(dir, lang + ".json"), JSON.stringify([1, 2, 3, 4, 5].map((i) => lang + i)));
	const data: Buffer[] = [];
	for (let i = 1; i <= 5; i++) {
		data[i] = await sharp({ create: { width: 1280, height: 800, channels: 3, background: { r: i, g: 100, b: 10 } } })
			.png()
			.toBuffer();
		await writeFile(resolve(dir, i + ".png"), data[i]);
	}
	const guid = "youtubetweak@dark495.me";
	let fail = true;
	const previews = [{ id: 0, position: 0, image_size: [1280, 800] }];
	const writes: string[] = [];
	const client = {
		extensionId: guid,
		async request(path: string, { method, body }: { method: string; body: string | FormData }) {
			if (path === "accounts/profile/") return Response.json({ id: 1 });
			if (method === "GET")
				return Response.json({
					id: 2953695,
					guid,
					slug: "youtube-tweak",
					authors: [{ id: 1 }],
					default_locale: "zh-CN",
					current_version: { version: "3" },
					previews,
				});
			writes.push(method);
			if (method === "POST") {
				assert.ok(body instanceof FormData);
				const position = Number(body.get("position"));
				assert.deepEqual(Buffer.from(await (body.get("image") as Blob).arrayBuffer()), data[position + 1]);
				const p = { id: position + 1, position, image_size: [1280, 800] };
				previews.push(p);
				return Response.json(p);
			}
			const id = Number(path.split("/").at(-2));
			if (method === "PATCH") {
				if (fail && id === 4) return new Response("failure", { status: 400 });
				const patch = JSON.parse(String(body));
				assert.equal(Object.keys(patch.caption).length, 15);
				return Response.json(Object.assign(previews[id], patch));
			}
			assert.equal(method, "DELETE");
			assert.equal(id, 0);
			assert.equal(previews.length, 6);
			previews.shift();
			return new Response(null, { status: 204 });
		},
	};
	const run = (opts: object) => updateFirefox({ images: true, ...opts }, root, client, ({ id }: { id: number }) => data[id || 1]);
	await run({});
	await assert.rejects(run({ apply: true }), /requires --replace/);
	assert.equal(writes.length, 0);
	await assert.rejects(run({ apply: true, replace: true }), /HTTP 400/);
	assert.ok(!writes.includes("DELETE"));
	fail = false;
	await run({ apply: true, replace: true });
	assert.equal(writes.filter((w) => w === "POST").length, 5);
	const count = writes.length;
	await run({ verify: true });
	await run({ apply: true });
	assert.equal(writes.length, count);
});
