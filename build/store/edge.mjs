import { resolve } from "node:path";
import { readFile, rename, writeFile } from "node:fs/promises";

const path = "/en-us/dashboard/microsoftedge/53fd087f-323c-4994-a9ff-d7f398974cb4/listings";
const languages = {
	"zh-CN": "Chinese (China)",
	"zh-TW": "Chinese (Taiwan)",
	en: "English",
	"en-US": "English (United States)",
	ar: "Arabic",
	bn: "Bangla",
	fr: "French",
	de: "German",
	hi: "Hindi",
	id: "Indonesian",
	it: "Italian",
	ja: "Japanese",
	ko: "Korean",
	ms: "Malay",
	mr: "Marathi",
	fa: "Persian",
	"pt-BR": "Portuguese (Brazil)",
	pa: "Punjabi",
	ru: "Russian",
	es: "Spanish",
	ta: "Tamil",
	te: "Telugu",
	th: "Thai",
	tr: "Turkish",
	uk: "Ukrainian",
	vi: "Vietnamese",
};

function page(path, language, action, group, value) {
	if (location.origin !== "https://partner.microsoft.com" || location.pathname !== path) throw Error("Wrong Edge product");
	const all = (s, el = document) => Array.from(el.querySelectorAll(s));
	const one = (s, el = document) => {
		const nodes = all(s, el);
		if (nodes.length !== 1) throw Error("Expected one " + s);
		return nodes[0];
	};
	const text = document.body.innerText;
	if (/Something went wrong|Upload failed|Failed to save|Please try again\. correlationId/i.test(text))
		throw Error("Partner Center reported an error");
	const errors = all(".alert-danger,.text-danger,[role=alert],.he-message-bar").filter(
		(e) => e.getClientRects().length && /error|failed|invalid|try again|unable|could not/i.test(e.innerText),
	);
	if (errors.length) throw Error(errors[0].innerText.slice(0, 140));
	if (action === "assetsReady" || action === "detailsReady" || action === "removed") {
		const pattern =
			action === "assetsReady"
				? /\/listings\/Assets$/
				: action === "removed"
					? /\/listings\/Assets\/[^/]+$/
					: /\/listings\/storeListings\/[^/]+$/;
		const responses = performance
			.getEntriesByType("resource")
			.filter((e) => e.startTime >= group && pattern.test(new URL(e.name).pathname));
		if (responses.some((e) => e.responseStatus < 200 || e.responseStatus >= 300)) throw Error("Edge request failed: " + action);
		// Opening an editor requests the same listing twice. Wait for both before editing.
		return responses.length >= (action === "detailsReady" ? 2 : 1);
	}
	if (action === "index" || action === "open") {
		const rows = all("tbody tr").filter((r) => r.querySelector("#edit-button"));
		if (!rows.length) return false;
		if (action === "index") return rows.map((r) => r.cells[0].innerText.trim());
		const edit = one("#edit-button", rows.find((r) => r.cells[0].innerText.trim() === language) || document);
		if (edit.disabled || edit.ariaLabel !== "Edit " + language + " language details page") throw Error("Cannot edit " + language);
		performance.setResourceTimingBufferSize(20000);
		const start = performance.now();
		edit.click();
		return start;
	}
	if (!text.includes("Details for " + language + "\n")) {
		if (action === "ready" && !text.includes("Details for ")) return false;
		throw Error("Wrong editor " + language);
	}
	const field = document.querySelector("textarea[id$=_textarea_description_1]");
	const save = document.querySelector("[data-l10n-key=Common_Save_Draft]")?.closest("v6_he-button");
	const areas = ["app-logos", "screenshots", "promo-tiles[size=Small]", "promo-tiles[size=Large]"];
	if (
		action === "ready" &&
		(!field ||
			!save ||
			!field.value ||
			!document.querySelector("app-logos .image-box img[alt^='Extension Store logo']") ||
			!areas.every((s) => document.querySelector(s)))
	)
		return false;
	if (!field || field.disabled || field.readOnly || save?.innerText.trim() !== "Save draft")
		throw Error("Locked or missing draft editor");
	const imgs = areas.map((s) => all(".image-box img[alt]:not([alt=''])", one(s)).map((img) => new URL(img.src).pathname));
	if (imgs[0].length !== 1 || imgs[1].length > 6 || imgs[2].length > 1 || imgs[3].length > 1) throw Error("Unexpected image count");
	const dialog = document.querySelector("[matdialogclose=confirm]");
	if (action === "confirm") {
		if (!dialog) return false;
		const type = group === 1 ? "screenshot" : "promotional tile";
		if (!text.includes("Are you sure you want to proceed with deleting this " + type + "?") || dialog.innerText.trim() !== "Confirm")
			throw Error("Unexpected confirmation");
		const start = performance.now();
		dialog.click();
		return start;
	}
	if (dialog) {
		if (action === "state") return false;
		throw Error("Unexpected dialog");
	}
	if (action === "ready" || action === "state")
		return {
			imgs,
			description: field.value,
			dirty: !!document.querySelector("app-language-details .ng-dirty"),
			canSave: !save.disabled,
			saved: text.includes("Draft saved successfully."),
			busy: text.includes("Duplication in progress") || !!document.querySelector(".upload-placeholder:not([hidden])"),
		};
	if (action === "description") {
		field.value = value;
		field.dispatchEvent(new Event("input", { bubbles: true }));
		field.dispatchEvent(new Event("blur"));
		return;
	}
	if (action === "save") {
		if (save.disabled || field.value !== value) throw Error("Cannot save draft");
		save.click();
		return;
	}
	if (action === "close") {
		if (document.querySelector("app-language-details .ng-dirty") && !text.includes("Draft saved successfully."))
			throw Error("Unsaved changes");
		const close = one("app-language-details v6_he-button.close-button");
		if (close.disabled || !close.getClientRects().length) return false;
		const start = performance.now();
		close.click();
		return start;
	}
	if (![1, 2, 3].includes(group) || JSON.stringify(imgs[group]) !== JSON.stringify(value)) throw Error("Unexpected image change");
	const area = one(areas[group]);
	if (action === "remove") {
		const buttons = all(group === 1 ? "button.delete" : "button[aria-label=Delete]", area);
		if (!buttons.length || buttons.length !== value.length) throw Error("Wrong delete controls");
		buttons.at(-1).click();
		return;
	}
	if (action === "thumbnail" && group > 1) return one(".image-box img[alt^=Promotile]", area).src;
	if (action === "input") return one("input[type=file][accept='.png']", area);
	throw Error("Unknown action");
}
export async function updateEdge(options, { connect, until, assets }, root = resolve(".output/web-store-info")) {
	const { port, lang, apply, verify, replace, text } = options;
	if (options.images || options.global || (apply && verify) || (replace && (!apply || text)) || (lang && !Object.hasOwn(languages, lang)))
		throw Error("Invalid Edge options");
	const plans = [];
	for (const code of lang ? [lang] : Object.keys(languages)) plans.push(await assets(root, code, false, true));
	const file = resolve(root, "edge-draft.json");
	const records = await readFile(file, "utf8").then(JSON.parse, (e) => {
		if (e.code !== "ENOENT") throw e;
		return {};
	});
	const { socket, call } = await connect(port, path);
	try {
		let language;
		async function exec(action, group, value) {
			const args = JSON.stringify([path, language, action, group, value]);
			const result = await call("Runtime.evaluate", {
				expression: "(" + page.toString() + ")(..." + args + ")",
				returnByValue: action !== "input",
			});
			if (result.exceptionDetails)
				throw Error(language + " " + action + " " + result.exceptionDetails.exception?.description?.split("\n")[0]);
			if (action === "input") {
				if (!result.result.objectId) throw Error("Missing file input");
				return result.result.objectId;
			}
			return result.result.value;
		}
		async function tileHash(group, ids) {
			const url = new URL(await exec("thumbnail", group, ids));
			if (url.origin !== "https://ingestionpackagesprod1.blob.core.windows.net" || !/^\/file\/\d+$/.test(url.pathname))
				throw Error("Unexpected thumbnail URL");
			const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20000) });
			if (!response.ok) throw Error("Thumbnail HTTP " + response.status);
			return Buffer.from(await crypto.subtle.digest("SHA-256", await response.arrayBuffer())).toString("hex");
		}
		async function index() {
			const names = await until("Edge listings", () => exec("index"));
			if (names.slice().sort().join("|") !== Object.values(languages).sort().join("|")) throw Error("Unexpected language list");
		}
		async function closeEditor() {
			const start = await until("close", () => exec("close"));
			await index();
			// The table appears before Partner Center reloads all assets. A late reply can undo the next editor's local state.
			await until("Edge asset refresh", () => exec("assetsReady", start));
		}
		async function open() {
			const start = await exec("open");
			if (!start) throw Error("Listing not ready");
			await until("listing details", () => exec("detailsReady", start));
			return until(language, async () => {
				const s = await exec("ready");
				return s && !s.busy && s;
			});
		}
		const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
		await index();
		console.log("Validated", plans.length, "Edge listings");
		if (!apply && !verify) return;
		for (const { code, description, groups } of plans) {
			language = languages[code];
			console.log(code, language);
			let state = await open();
			if (state.dirty) throw Error("Editor already has unsaved changes");
			const logo = state.imgs[0];
			const expected = [];
			for (const [key, list] of groups) expected[key === 1 ? 1 : key - 1] = list.map((f) => f.hash);
			const record = records[code];
			const initial = state.imgs;
			const target = [...initial];
			if (!text)
				for (const [key, list] of groups) {
					const g = key === 1 ? 1 : key - 1;
					if (same(record?.hashes[g], expected[g]) && same(record?.imgs[g], state.imgs[g])) continue;
					if (!apply) throw Error("Unverified image group " + code + " " + g);
					// Partner Center assigns separate IDs when duplicating a tile across languages.
					const tile = records.tiles?.[expected[g][0]];
					if (g > 1 && tile && state.imgs[g].length && (await tileHash(g, state.imgs[g])) === tile) continue;
					if (state.imgs[g].length && !replace) throw Error("Replacing Edge images requires --replace");
					while (state.imgs[g].length) {
						const before = state.imgs[g];
						await exec("remove", g, before);
						const start = await until("confirmation", () => exec("confirm", g));
						await until("asset deletion", () => exec("removed", start));
						state = await until("removal", async () => {
							const s = await exec("state");
							if (!s || s.busy || s.imgs[g].length === before.length) return false;
							// Partner Center can reorder the remaining thumbnails after deletion.
							if (!same([...s.imgs[g]].sort(), before.slice(0, -1).sort()))
								throw Error("Unexpected removal " + JSON.stringify([before, s.imgs[g]]));
							return s;
						});
					}
					for (const image of list) {
						const before = state.imgs[g];
						const objectId = await exec("input", g, before);
						try {
							await call("DOM.setFileInputFiles", { objectId, files: [image.file] });
						} finally {
							await call("Runtime.releaseObject", { objectId });
						}
						state = await until(
							"upload " + image.file,
							async () => {
								const s = await exec("state");
								if (!s || s.busy || same(s.imgs[g], before)) return false;
								const ids = s.imgs[g];
								if (!same(ids.slice(0, -1), before) || !/^\/file\/\d+$/.test(ids.at(-1)) || before.includes(ids.at(-1)))
									throw Error("Unexpected upload order");
								return s;
							},
							90000,
						);
						console.log(code, "uploaded", g, state.imgs[g].length);
					}
					target[g] = state.imgs[g];
				}
			const changed = state.description !== description || !same(target, initial);
			if (state.description !== description) {
				if (!apply) throw Error("Description mismatch " + code);
				await exec("description", null, description);
				state = await exec("state");
			}
			if (!same(state.imgs, target) || state.description !== description || state.busy) throw Error("Unexpected draft state");
			if (changed) {
				if (!apply || state.saved) throw Error("Unexpected save state");
				await exec("save", null, description);
				await until("saved", async () => {
					const s = await exec("state");
					return s?.saved && !s.canSave;
				});
				await closeEditor();
				state = await open();
			}
			if (!same(state.imgs, target) || !same(state.imgs[0], logo) || state.description !== description || state.dirty)
				throw Error("Readback mismatch " + code);
			if (apply && !text) {
				records.tiles ??= {};
				for (const g of [2, 3]) records.tiles[expected[g][0]] ??= await tileHash(g, target[g]);
				records[code] = { hashes: expected, imgs: target };
				await writeFile(file + ".tmp", JSON.stringify(records, null, 2) + "\n");
				await rename(file + ".tmp", file);
			}
			await closeEditor();
			console.log("OK", code);
		}
	} finally {
		socket.close();
	}
}
