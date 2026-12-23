import { READ_CHANGELOG_VERSION_STORAGE_KEY, syncVersionNoticeBadge } from "./versionNotice";
import type { Config } from "../defaultConfig";

export function canOpenSettingsWindow() {
	const api = browser.windows;
	return (
		!!api && [api.get, api.getAll, api.create, api.update, api.onRemoved?.addListener].every((method) => typeof method === "function")
	);
}

export function initSettingsWindows(firefox = import.meta.env.FIREFOX) {
	const action = browser.action || browser.browserAction;
	const supported = canOpenSettingsWindow();
	const page = browser.runtime.getURL("/popup.html");
	let windows = new Map<boolean, number>();
	let defaultPopup = "popup.html";
	let queue = Promise.resolve();

	// A popup may disappear as soon as the new window receives focus. Finish in the background.
	function enqueue<T>(task: () => Promise<T>) {
		const result = queue.then(task);
		queue = result.then(
			() => {},
			(error) => console.warn("Settings window:", error),
		);
		return result;
	}

	async function updateToolbar() {
		if (!action?.setPopup) return;
		if (typeof action.onClicked?.addListener !== "function") return action.setPopup({ popup: defaultPopup });
		if (firefox && supported) {
			// Firefox shares a background between private and regular windows.
			await action.setPopup({ popup: defaultPopup });
			const sources = await browser.windows.getAll({ windowTypes: ["normal"] });
			await Promise.all(
				sources.map((win) => {
					if (win.id == null) return;
					const details = { windowId: win.id, popup: windows.has(win.incognito) ? "" : defaultPopup };
					return action.setPopup(details).catch(() => {});
				}),
			);
		} else {
			await action.setPopup({ popup: windows.size ? "" : defaultPopup });
		}
	}

	async function syncToolbar() {
		defaultPopup = await syncVersionNoticeBadge().catch(() => defaultPopup);
		await updateToolbar();
	}

	async function findWindows() {
		const open = await browser.windows.getAll({ populate: true, windowTypes: ["popup"] });
		// Older Chromium masks even our own tab URL without "tabs". Inspect only
		// extension documents in those windows, never infer ownership from a missing URL.
		const hidden = open.flatMap((win) => (win.id != null && !win.tabs?.[0]?.pendingUrl && !win.tabs?.[0]?.url ? [win.id] : []));
		const contexts =
			hidden.length && browser.runtime.getContexts
				? await browser.runtime.getContexts({ windowIds: hidden, frameIds: [0] }).catch(() => null)
				: null;
		const found = new Map<boolean, number>();
		for (const win of open) {
			if (win.id == null) continue;
			const tab = win.tabs?.[0];
			const url = tab?.pendingUrl || tab?.url || contexts?.find((c) => c.windowId === win.id && c.tabId === tab?.id)?.documentUrl;
			if (url) {
				if (url.startsWith(page + "?") && new URL(url).searchParams.has("sourceWindow")) found.set(win.incognito, win.id);
				continue;
			}
			// A second click may arrive before the document exists. Only trust a window we just created.
			if (tab?.status === "loading" && windows.get(win.incognito) === win.id) found.set(win.incognito, win.id);
			else if (
				!contexts &&
				(await browser.runtime.sendMessage({ type: "identifySettingsWindow", id: win.id }).catch(() => false)) === true
			)
				found.set(win.incognito, win.id);
		}
		windows = found;
		return open;
	}

	async function openSettings(sourceWindow: number, create: boolean, tab?: string, panel?: string, target?: string) {
		if (!create && !windows.size) return false;
		const source = await browser.windows.get(sourceWindow);
		const open = await findWindows();
		const id = windows.get(source.incognito);
		if (id != null) {
			const minimized = open.find((win) => win.id === id)?.state === "minimized";
			try {
				await browser.windows.update(id, minimized ? { state: "normal", focused: true } : { focused: true });
				await browser.runtime
					.sendMessage({ type: "settingsSource", id, sourceWindow, tab, panel, ...(target && { target }) })
					.catch(() => {});
				return true;
			} catch (error) {
				// Only replace a closed window. Focus can also fail for a window which still exists.
				if (await browser.windows.get(id).catch(() => null)) throw error;
				windows.delete(source.incognito);
			}
		}
		if (!create) return false;
		const url = new URL(page);
		url.searchParams.set("sourceWindow", String(sourceWindow));
		if (tab) url.searchParams.set("tab", tab);
		if (panel) url.searchParams.set("panel", panel);
		if (target) url.searchParams.set("target", target);
		const win = await browser.windows.create({
			url: url.href,
			type: "popup",
			width: 800,
			height: 600,
			incognito: source.incognito,
		});
		if (win?.id == null) return false;
		windows.set(source.incognito, win.id);
		await updateToolbar();
		return true;
	}

	// Rediscover windows after an MV3 worker restart instead of persisting browser session IDs.
	void enqueue(async () => {
		if (supported) await findWindows().catch((error) => console.warn("Settings window lookup failed:", error));
		await syncToolbar();
	});
	browser.storage.onChanged.addListener((changes, area) => {
		const settings = changes.settings as { oldValue?: Config; newValue?: Config } | undefined;
		if (
			(area === "local" && changes[READ_CHANGELOG_VERSION_STORAGE_KEY]) ||
			(area === "sync" && settings?.oldValue?.["yttweak.disableUpdateNotice"] !== settings?.newValue?.["yttweak.disableUpdateNotice"])
		) {
			void enqueue(syncToolbar);
		}
	});
	browser.runtime.onMessage?.addListener((message, sender, sendResponse) => {
		if (message?.type !== "openSettings") return;
		// Page scripts can reach the bridge. Only navigate our own popup in the sender's window.
		const sourceWindow = sender.tab?.windowId;
		const { tab, panel, target } = message;
		if (
			sourceWindow == null ||
			sender.frameId !== 0 ||
			(sender.url !== page + "?action=installed" && !/^https:\/\/(www|music)\.youtube\.com\//.test(sender.url ?? "")) ||
			(target != null && (typeof target !== "string" || !/^[\w.-]+$/.test(target))) ||
			typeof tab !== "string" ||
			!/^[a-z]+$/.test(tab) ||
			typeof panel !== "string" ||
			!/^[\w.]+$/.test(panel)
		)
			return;
		enqueue(async () => {
			if (supported && (await openSettings(sourceWindow, false, tab, panel, target))) return true;
			if (action?.openPopup && action.setPopup) {
				// A right click can leave Chrome's previous toolbar popup open.
				const navigate = () =>
					browser.runtime.sendMessage({ type: "navigateSettingsPopup", sourceWindow, tab, panel, target }).catch(() => false);
				if ((await navigate()) === true) return true;
				const url = new URL(page);
				url.searchParams.set("tab", tab);
				url.searchParams.set("panel", panel);
				if (target) url.searchParams.set("target", target);
				try {
					await action.setPopup({ popup: url.href, ...(firefox && { windowId: sourceWindow }) });
					try {
						await action.openPopup({ windowId: sourceWindow });
					} catch {
						// The old popup may still be mounting or closing.
						await new Promise((resolve) => setTimeout(resolve, 120));
						if ((await navigate()) === true) return true;
						await action.openPopup({ windowId: sourceWindow });
					}
					return true;
				} catch (error) {
					console.warn("Could not open toolbar popup:", error);
				} finally {
					await updateToolbar().catch((error) => console.warn("Could not restore toolbar popup:", error));
				}
			}
			return supported && openSettings(sourceWindow, true, tab, panel, target);
		}).then(sendResponse, () => sendResponse(false));
		return true;
	});
	if (!supported) return;
	browser.windows.onRemoved.addListener((id) => {
		void enqueue(async () => {
			for (const [incognito, current] of windows) {
				if (current !== id) continue;
				windows.delete(incognito);
				await updateToolbar();
			}
		});
	});
	if (firefox) {
		browser.windows.onCreated?.addListener?.((win) => {
			if (win.type === "normal") void enqueue(updateToolbar);
		});
	}
	action?.onClicked?.addListener?.((tab) => {
		void enqueue(() => openSettings(tab.windowId, true));
	});
	browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
		if (message?.type !== "openSettingsWindow" || !Number.isInteger(message.sourceWindow) || sender.url?.split(/[?#]/)[0] !== page)
			return;
		enqueue(() => openSettings(message.sourceWindow, message.create === true, message.tab, message.panel, message.target)).then(
			sendResponse,
			() => sendResponse(false),
		);
		return true;
	});
}
