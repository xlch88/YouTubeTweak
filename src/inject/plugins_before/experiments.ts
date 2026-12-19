import { anonymousFlags, experimentFlags, readOverrides, type ExperimentFlags } from "../experimentFlags";
import { sidebarStorageKey } from "../util/classicGuide";
import wirelessRedstone from "../wirelessRedstone";

type YouTubeConfig = {
	get(key: string): unknown;
	set(...args: unknown[]): unknown;
};

export default function initExperiments() {
	if (window !== window.top) return;
	const storageKey = "YTTweak-ExperimentFlags";
	const page = window as Window & { ytcfg?: YouTubeConfig };
	function loadOverrides(): ExperimentFlags {
		try {
			return readOverrides(JSON.parse(localStorage.getItem(storageKey) || "{}"));
		} catch {
			return {};
		}
	}
	const defaults: ExperimentFlags = {};
	const pageId = crypto.randomUUID();
	function currentConfig() {
		return {
			EXPERIMENT_FLAGS: page.ytcfg?.get?.("EXPERIMENT_FLAGS"),
			WEB_PLAYER_CONTEXT_CONFIGS: page.ytcfg?.get?.("WEB_PLAYER_CONTEXT_CONFIGS"),
		};
	}

	wirelessRedstone.handlers.getExperimentFlags = (_, reply) => {
		const flags = experimentFlags(currentConfig());
		for (const key of Object.keys(defaults)) {
			if (Object.hasOwn(flags, key)) flags[key] = defaults[key];
		}
		reply({ flags, overrides: loadOverrides(), pageId });
	};
	wirelessRedstone.handlers.getAnonymousExperimentFlags = async (refresh, reply) => {
		const cacheKey = "YTTweak-AnonymousFlags";
		const video = new URL(location.href).searchParams.get("v");
		const url = new URL(location.pathname === "/watch" && video ? "/watch" : "/", location.origin);
		if (url.pathname === "/watch" && video) url.searchParams.set("v", video);
		for (const param of ["hl", "gl"]) {
			const value = page.ytcfg?.get?.(param.toUpperCase());
			if (typeof value === "string") url.searchParams.set(param, value);
		}
		const version = page.ytcfg?.get?.("INNERTUBE_CLIENT_VERSION");
		if (!refresh) {
			try {
				const cache = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
				if (cache?.url === url.href && cache.version === version && Date.now() - cache.time < 30 * 60_000) {
					const flags = readOverrides(cache.flags);
					if (Object.keys(flags).some((key) => key.startsWith("web:"))) return reply({ flags, time: cache.time, pageId });
				}
			} catch {
				// Storage may be unavailable or contain an older cache format.
			}
		}
		try {
			const response = await fetch(url.href, {
				credentials: "omit",
				cache: "no-store",
				referrerPolicy: "no-referrer",
				signal: AbortSignal.timeout(10000),
			});
			if (!response.ok) throw new Error(String(response.status));
			const result = { flags: anonymousFlags(await response.text()), time: Date.now() };
			try {
				sessionStorage.setItem(cacheKey, JSON.stringify({ ...result, url: url.href, version }));
			} catch {
				// The comparison still works without a cache.
			}
			reply({ ...result, pageId });
		} catch {
			reply({ error: "anonymous-config-unavailable" });
		}
	};
	wirelessRedstone.handlers.saveExperimentFlags = (data, reply) => {
		try {
			if (data?.changes && (data.pageId !== pageId || data.url !== location.href)) return reply(false);
			const flags = experimentFlags(currentConfig());
			const next = data?.changes ? loadOverrides() : readOverrides(data);
			for (const [key, value] of Object.entries(readOverrides(data?.changes))) {
				if (Object.hasOwn(flags, key)) next[key] = value;
			}
			for (const key of Object.keys(next)) {
				if (data?.changes ? data.changes[key] === null : !Object.hasOwn(flags, key)) delete next[key];
			}
			if (Object.keys(next).length) localStorage.setItem(storageKey, JSON.stringify(next));
			else localStorage.removeItem(storageKey);
			reply(true);
		} catch {
			reply(false);
		}
	};

	const overrides = loadOverrides();
	let classicGuide = false;
	try {
		classicGuide = location.hostname === "www.youtube.com" && localStorage.getItem(sidebarStorageKey) === "1";
	} catch {
		// Site storage may be unavailable.
	}
	if (!classicGuide && !Object.keys(overrides).length) return;
	function apply(data: Record<string, unknown>) {
		try {
			// Keep the user's experiment overrides intact, including on non-Fox pages.
			const web = data.EXPERIMENT_FLAGS;
			const fox = classicGuide && web && typeof web === "object" && Object.hasOwn(web, "web_fox_guide_collapsible_sections");
			const active = fox
				? {
						...overrides,
						"web:web_fox_guide_collapsible_sections": false,
						"web:web_fox_guide_hover_grow": false,
						"web:web_fox_guide_easter_eggs": false,
						"web:web_fox_m2_guide_brand_glow": false,
						"web:web_guide_footer_collapsed_links": false,
						"web:web_guide_remember_expansion_state": false,
						"web:kevlar_mini_guide_no_labels": false,
					}
				: overrides;
			const original = experimentFlags(data, active);
			for (const key of Object.keys(active)) {
				if (Object.hasOwn(original, key)) defaults[key] ??= original[key];
			}
		} catch (error) {
			console.warn("[YTTweak] Cannot apply experiment flags", error);
		}
	}
	function hook(config: YouTubeConfig) {
		if (typeof config?.set !== "function") return;
		const set = config.set;
		Reflect.set(config, "set", function (this: YouTubeConfig, ...args: unknown[]) {
			const data = args.length > 1 ? { [String(args[0])]: args[1] } : args[0];
			if (data && typeof data === "object" && ("EXPERIMENT_FLAGS" in data || "WEB_PLAYER_CONTEXT_CONFIGS" in data)) {
				apply(data as Record<string, unknown>);
			}
			return set.apply(this, args);
		});
	}

	// The first inline script assigns ytcfg before the bootstrap script calls ytcfg.set.
	if (page.ytcfg) {
		apply(currentConfig());
		hook(page.ytcfg);
	} else if (!Object.hasOwn(page, "ytcfg")) {
		Object.defineProperty(page, "ytcfg", {
			configurable: true,
			set(config) {
				Object.defineProperty(page, "ytcfg", { value: config, writable: true, configurable: true, enumerable: true });
				hook(config);
			},
		});
	}
}
