import { createHash } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { storeDescription } from "./description.mjs";
import sharp from "sharp";

const item = "malfbchbmmlhkjjbepjodfkmnbngckoi";
const digest = (data) => createHash("sha256").update(data).digest("hex");
const { locales } = JSON.parse(await readFile(new URL("./screenshots.json", import.meta.url), "utf8"));

export async function connect(port, edgePath) {
	if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) throw Error("Specify the authorized CDP port with --port");
	let endpoint;
	for (const host of ["127.0.0.1", "[::1]"]) {
		const response = await fetch("http://" + host + ":" + port + "/json/version", { signal: AbortSignal.timeout(3000) }).catch(
			() => null,
		);
		if (!response?.ok) continue;
		const url = new URL((await response.json()).webSocketDebuggerUrl);
		if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.port !== port || url.protocol !== "ws:")
			throw Error("Unexpected CDP endpoint");
		endpoint = url;
		break;
	}
	if (!endpoint && process.platform === "win32") {
		const [active, path] = (await readFile(resolve(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8"))
			.trim()
			.split(/\r?\n/);
		if (active === port && /^\/devtools\/browser\/[\da-f-]+$/i.test(path)) endpoint = "ws://127.0.0.1:" + port + path;
	}
	if (!endpoint) throw Error("No Chrome CDP endpoint on the authorized port");
	const socket = new WebSocket(endpoint);
	const pending = new Map();
	let id = 0;
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
		pending.get(message.id)?.(message);
	};
	socket.onclose = () => {
		for (const finish of pending.values()) finish({ error: { message: "CDP disconnected" } });
	};
	try {
		await new Promise((ok, fail) => {
			const timer = setTimeout(() => fail(Error("Chrome connection timeout")), 30000).unref();
			socket.onopen = () => {
				clearTimeout(timer);
				ok();
			};
			socket.onerror = () => fail(Error("Chrome connection failed"));
		});
		const send = (method, params = {}, sessionId) =>
			new Promise((ok, fail) => {
				if (socket.readyState !== WebSocket.OPEN) throw Error("CDP disconnected");
				const key = ++id;
				const timer = setTimeout(() => {
					pending.delete(key);
					fail(Error(method + " timed out"));
				}, 15000);
				pending.set(key, ({ result, error }) => {
					clearTimeout(timer);
					pending.delete(key);
					if (error) fail(Error(error.message));
					else ok(result);
				});
				socket.send(JSON.stringify({ method, params, sessionId, id: key }));
			});
		const tabs = (await send("Target.getTargets")).targetInfos.filter(
			(t) =>
				t.type === "page" &&
				(edgePath
					? t.url === "https://partner.microsoft.com" + edgePath
					: t.url.startsWith("https://chrome.google.com/") && new URL(t.url).pathname.endsWith("/" + item + "/edit/listing")),
		);
		if (tabs.length !== 1)
			throw Error(
				"Open exactly one YouTweak listing in " + (edgePath ? "Edge Partner Center" : "the Chrome developer dashboard"),
			);
		const { sessionId } = await send("Target.attachToTarget", { targetId: tabs[0].targetId, flatten: true });
		return { socket, call: (method, params) => send(method, params, sessionId) };
	} catch (error) {
		socket.close();
		throw error;
	}
}

// Executed in the listing tab. Re-check the page and locale before every action.
function listing(item, action, code, group, value) {
	const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
	const visible = (e) => e.offsetWidth > 0 && e.offsetHeight > 0;
	const one = (list, label) => {
		if (list.length !== 1) throw Error("Expected one " + label + ", got " + list.length);
		return list[0];
	};
	const text = document.body.innerText;
	if (
		location.origin !== "https://chrome.google.com" ||
		!location.pathname.endsWith("/" + item + "/edit/listing") ||
		!text.includes(item) ||
		!/(?:YouTweak|YouTube ?Tweak)/.test(text)
	)
		throw Error("Unexpected item or login screen");
	const dialog = all('[role="dialog"]').filter(visible);
	if (dialog.length && action !== "confirm") throw Error("Unexpected dialog: " + dialog[0].innerText.slice(0, 80));
	const error = text
		.split("\n")
		.find((s) => /失败|无法上传|无法保存|无法移除|发生错误|出错|错误：|请重试|出现问题|格式不正确|超出限制/.test(s));
	if (error) throw Error(error.slice(0, 120));
	if (all("[aria-invalid=true]").some(visible)) throw Error("Invalid field in listing");
	const locale = (s) => s.match(/–\s*([a-z]{2}(?:-[A-Z]{2})?)(?:\s|$)/)?.[1];
	const combo = one(
		all("[role=combobox]").filter((e) => visible(e) && e.innerText.startsWith("语言")),
		"language picker",
	);
	const selected = locale(combo.innerText);
	const active = locale(text.split("产品详情")[1]?.split("软件包中的标题")[0] || "");
	if (action === "ready")
		return (
			selected === code &&
			active === code &&
			all("input[type=file]").length === 5 &&
			!all("[role=option]").some((e) => visible(e) && locale(e.innerText)) &&
			!document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(a.effect?.getTiming().iterations))
		);
	if (!selected || selected !== active || (code && code !== selected)) throw Error("Unexpected language " + selected + " / " + active);
	if (action === "open") {
		combo.click();
		return selected;
	}
	if (action === "options" || action === "choose") {
		const options = all("[role=option]").filter((e) => visible(e) && locale(e.innerText));
		if (action === "options") return options.map((e) => locale(e.innerText));
		one(
			options.filter((e) => locale(e.innerText) === value),
			"option " + value,
		).click();
		return;
	}
	const field = one(
		all("textarea").filter((e) => visible(e) && e.maxLength === 16000 && e.parentElement.parentElement.innerText.includes("说明")),
		"description",
	);
	const inputs = all("input[type=file]");
	if (inputs.length !== 5) throw Error("Unexpected file input count");
	const sections = ["商店图标", "以当地语言显示的屏幕截图", "全球通用的屏幕截图", "小型宣传图块", "最大型宣传图块"];
	const groups = inputs.map((input, i) => {
		let parent = input.parentElement;
		while (parent && parent.querySelectorAll("input[type=file]").length === 1 && !parent.innerText.trim().startsWith(sections[i]))
			parent = parent.parentElement;
		if (!parent || !parent.innerText.trim().startsWith(sections[i]) || parent.querySelectorAll("input[type=file]").length !== 1)
			throw Error("Missing section " + sections[i]);
		return parent;
	});
	const busy = groups.some((el) => /正在处理|已完成\s*\d+%|正在上传/.test(el.innerText));
	if (busy && action !== "read") throw Error("An image is still processing");
	const urls = groups.map((el) =>
		all("img", el)
			.filter((img) => img.getAttribute("src"))
			.map((img) => img.src),
	);
	if (action === "read")
		return {
			locked: field.disabled || field.readOnly || text.includes("状态： 待审核"),
			selected,
			description: field.value.trim(),
			urls,
			notice: text.split("Google 隐私权政策").at(-1).trim().slice(-120),
			busy,
		};
	if (field.disabled || field.readOnly || text.includes("状态： 待审核")) throw Error("Chrome listing is read-only or under review");
	if (action === "fill") {
		field.focus();
		field.value = value;
		for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
		field.blur();
		return;
	}
	if (action === "save") {
		if (field.value.trim() !== value || urls[1].length !== 5) throw Error("Incomplete draft");
		one(
			all("button").filter((b) => visible(b) && !b.disabled && b.innerText.trim() === "保存草稿"),
			"save draft",
		).click();
		return;
	}
	if (!(group >= 1 && group <= 4) || JSON.stringify(urls[group]) !== JSON.stringify(value)) throw Error("Unexpected image list");
	if (action === "input") {
		if (inputs[group].disabled) throw Error("Upload disabled");
		return inputs[group];
	}
	if (action === "remove") {
		const buttons = all('[aria-label^="移除图片"]', groups[group]);
		if (!buttons.length || buttons.length !== value.length) throw Error("Unexpected removal controls");
		buttons[0].click();
		return;
	}
	if (action === "confirm") {
		if (!dialog.length) return false;
		const modal = one(dialog, "confirmation");
		if (!modal.innerText.startsWith("移除图片") || !modal.innerText.includes("确定要移除此图片吗"))
			throw Error("Unexpected confirmation");
		one(
			all("button,[role=button]", modal).filter((b) => visible(b) && b.innerText.trim() === "移除"),
			"remove",
		).click();
		return true;
	}
	throw Error("Unknown action");
}
export async function until(label, test, timeout = 30000) {
	const end = Date.now() + timeout;
	do {
		const result = await test();
		if (result) return result;
		await delay(150);
	} while (Date.now() < end);
	throw Error("Timed out waiting for " + label);
}

export async function assets(root, code, globalImages, edge = false) {
	const matches = Object.keys(locales).filter((l) => l.split("-")[0] === code);
	const locale = Object.hasOwn(locales, code) ? code : matches.length === 1 ? matches[0] : null;
	if (!locale) throw Error("No unambiguous locale for " + code);
	const description = await storeDescription(root, locale);
	const groups = new Map();
	const files = async (index, names, w, h) => {
		const list = [];
		for (const name of names) {
			const file = resolve(root, "img", name);
			const data = await readFile(file);
			const png = sharp(data, { failOn: "warning" });
			const meta = await png.metadata();
			if (
				meta.format !== "png" ||
				meta.width !== w ||
				meta.height !== h ||
				meta.hasAlpha ||
				meta.channels !== 3 ||
				meta.depth !== "uchar"
			)
				throw Error("Bad image " + name);
			await png.resize(1, 1).toBuffer();
			list.push({ file, hash: digest(data) });
		}
		if (new Set(list.map((img) => img.hash)).size !== list.length) throw Error("Duplicate screenshots " + locale);
		groups.set(index, list);
	};
	const screenshots = (lang) => [1, 2, 3, 4, 5].map((n) => "screenshot/" + lang + "/" + n + ".png");
	await files(1, screenshots(locale), 1280, 800);
	if (globalImages || edge) {
		if (globalImages) await files(2, screenshots("en-US"), 1280, 800);
		await files(3, ["promo/logo.png"], 440, 280);
		await files(4, ["promo/banner.png"], 1400, 560);
	}
	return { code, locale, description, groups };
}

export async function updateListing(call, options, root = resolve(".output/web-store-info")) {
	const stateFile = resolve(root, "chrome-draft.json");
	if ((options.apply && options.verify) || (options.replace && !options.apply) || options.lang === "")
		throw Error("Check --apply, --replace, --verify and --lang");
	const invoke = async (action, code, group, value) => {
		const expression = "(" + listing + ")(..." + JSON.stringify([item, action, code, group, value]) + ")";
		const { result, exceptionDetails } = await call("Runtime.evaluate", { expression, returnByValue: action !== "input" });
		if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
		return action === "input" ? result.objectId : result.value;
	};
	const start = await invoke("read");
	if (options.apply && start.locked) throw Error("Chrome listing is read-only or under review");
	if (start.busy || start.urls[0].length !== 1) throw Error("Page busy or store icon missing");
	let current = start.selected;
	const icon = start.urls[0][0];
	const read = async (code) => {
		const page = await invoke("read", code);
		if (page.urls[0][0] !== icon) throw Error("Store icon changed");
		return page;
	};
	const select = async (code) => {
		if (current === code) return;
		await invoke("open", current);
		await until("language option", async () => (await invoke("options", current)).includes(code), 4000);
		await invoke("choose", current, null, code);
		await until("listing " + code, () => invoke("ready", code));
		current = code;
	};
	await invoke("open", current);
	const codes = await until(
		"languages",
		async () => {
			const list = await invoke("options", current);
			if (list.includes(current)) return list;
		},
		5000,
	);
	await invoke("choose", current, null, current);
	await until("language picker to close", () => invoke("ready", current), 5000);
	if (new Set(codes).size !== codes.length || (options.lang && !codes.includes(options.lang)))
		throw Error("Check store locales: " + codes.join(", "));
	if (!options.lang && Object.keys(locales).some((l) => !codes.includes(l) && !codes.includes(l.split("-")[0])))
		throw Error("Incomplete store locale list");
	const plans = [];
	for (const code of options.lang ? [options.lang] : codes) plans.push(await assets(root, code, !!options.global && !plans.length));
	console.log(
		"Validated",
		plans.map((p) => p.code + "=" + p.locale).join(", "),
		options.global ? "including global images" : "local images only",
	);
	if (!options.apply && !options.verify) {
		console.log(
			"Dry run. Selected",
			current,
			"image counts",
			start.urls.map((list) => list.length),
		);
		return;
	}
	const journal = await readFile(stateFile, "utf8")
		.then(JSON.parse)
		.catch((error) => {
			if (error.code !== "ENOENT") throw error;
			return {};
		});
	const record = async (key, data) => {
		journal[key] = data;
		await writeFile(stateFile + ".tmp", JSON.stringify(journal, null, 2) + "\n");
		await rename(stateFile + ".tmp", stateFile);
	};
	for (const { code, description, groups } of plans) {
		console.log("Checking", code);
		await select(code);
		const before = await read(code);
		if (options.apply && before.locked) throw Error("Chrome listing is read-only or under review");
		let changed = false;
		if (before.busy) throw Error("Upload in progress");
		for (const [group, files] of groups) {
			const key = group === 1 ? code : "global-" + group;
			const hashes = files.map((f) => f.hash);
			const previous = journal[key];
			let urls = before.urls[group];
			const remote = () => digest(JSON.stringify(urls));
			if (urls.length > files.length || urls.some((url) => !url.startsWith("https://"))) throw Error("Unexpected thumbnails " + key);
			const local = digest(JSON.stringify(hashes));
			if (previous && (!Number.isInteger(previous.count) || previous.count < 0 || previous.count > files.length))
				throw Error("Invalid checkpoint " + key);
			if (options.verify) {
				if (!previous) throw Error("No upload checkpoint to verify for " + key);
				if (
					urls.length !== files.length ||
					new Set(urls).size !== urls.length ||
					previous.remote !== remote() ||
					previous.count !== files.length ||
					previous.local !== local
				)
					throw Error("Image verification failed " + key);
				continue;
			}
			if (previous && previous.remote !== remote())
				throw Error("Remote images differ from checkpoint for " + key + ". Inspect the dashboard before continuing.");
			if (previous && previous.local !== local && previous.count !== files.length)
				throw Error("Local files changed during partial upload " + key);
			let count = previous?.local === local ? previous.count : 0;
			if (count > 0 && urls.length !== count) throw Error("Invalid checkpoint " + key);
			if (!count && urls.length && !options.replace) throw Error("Existing images in " + key + " require --replace");
			if (count < files.length) {
				changed = true;
				await record(key, { local, remote: remote(), count });
			}
			while (!count && urls.length) {
				console.log(key, "removing old image, remaining", urls.length);
				await invoke("remove", code, group, urls);
				await until("remove confirmation", () => invoke("confirm", code, group, urls), 4000);
				const expected = urls.slice(1);
				await until("image removal", async () => {
					const now = (await read(code)).urls[group];
					if (JSON.stringify(now) === JSON.stringify(urls)) return false;
					if (JSON.stringify(now) !== JSON.stringify(expected)) throw Error("Wrong image removed");
					return true;
				});
				urls = expected;
				await record(key, { local, remote: remote(), count: 0 });
			}
			for (; count < files.length; count++) {
				const { file, hash } = files[count];
				console.log(key, "uploading", count + 1, "of", files.length);
				if (digest(await readFile(file)) !== hash) throw Error("File changed: " + file);
				const objectId = await invoke("input", code, group, urls);
				if (!objectId) throw Error("Missing file input");
				await call("DOM.setFileInputFiles", { objectId, files: [file] });
				urls = await until(
					"server thumbnail " + key,
					async () => {
						const page = await read(code);
						const now = page.urls[group];
						if (now.length > count + 1 || urls.some((v, i) => v !== now[i])) throw Error("Unexpected image order " + key);
						if (page.busy || now.length === count) return false;
						if (!now[count]?.startsWith("https://") || urls.includes(now[count]))
							throw Error("Unexpected upload result " + key);
						return now;
					},
					60000,
				);
				await record(key, { local, remote: remote(), count: count + 1 });
			}
		}
		if (options.apply && (changed || before.description !== description)) {
			if ((await read(code)).description !== before.description) throw Error("Description changed during update " + code);
			await invoke("fill", code, null, description);
			await until("previous save notification to clear", async () => !(await read(code)).notice.includes("已成功保存内容"));
			await invoke("save", code, null, description);
			await until("draft save " + code, async () => (await read(code)).notice.includes("已成功保存内容"));
		}
		const after = await read(code);
		if (after.description !== description || after.busy || after.urls[1].length !== 5) throw Error("Draft mismatch " + code);
		for (const group of groups.keys()) {
			const saved = journal[group === 1 ? code : "global-" + group];
			if (saved && digest(JSON.stringify(after.urls[group])) !== saved.remote) throw Error("Thumbnails changed " + code);
		}
		console.log("OK", code, description.length, "characters", after.urls[1].length, "screenshots");
	}
	await select(start.selected);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const { values } = parseArgs({
		options: {
			platform: { type: "string", default: "chrome" },
			text: { type: "boolean" },
			images: { type: "boolean" },
			port: { type: "string" },
			lang: { type: "string" },
			apply: { type: "boolean" },
			replace: { type: "boolean" },
			global: { type: "boolean" },
			verify: { type: "boolean" },
		},
	});
	if (values.platform === "firefox") {
		if (values.port !== undefined || values.global || values.lang !== undefined)
			throw Error("Firefox uses AMO credentials and shared screenshots, omit --port, --global and --lang");
		const { updateFirefox } = await import("./firefox.mjs");
		await updateFirefox(values);
	} else if (values.platform === "edge") {
		const { updateEdge } = await import("./edge.mjs");
		await updateEdge(values, { connect, until, assets });
	} else {
		if (values.platform !== "chrome" || values.text || values.images)
			throw Error("Choose chrome, edge or firefox. Chrome does not support --text or --images");
		const { socket, call } = await connect(values.port);
		try {
			await updateListing(call, values);
		} finally {
			socket.close();
		}
	}
}
