import useConfigStore from "@/entrypoints/popup/util/config";
import type { SubtitleRequest } from "@/util/subtitleExport";
import { buildTelemetryPayload, type TelemetryLevel, type TelemetryTrigger } from "@/util/telemetry";
import { getBranding } from "../branding";

// The static site can select the matching popup without rebuilding the extension.
export const demoBranding = getBranding({
	browser: document.documentElement.dataset.browser === "safari" ? "safari" : "chrome",
	command: "build",
	mode: "production",
	manifestVersion: 3,
});

const state = new Map<string, string>();
export const preferences = {
	get length() {
		return state.size;
	},
	key: (index: number) => [...state.keys()][index] ?? null,
	getItem: (key: string) => state.get(key) ?? null,
	setItem: (key: string, value: string) => state.set(key, value),
	removeItem: (key: string) => state.delete(key),
};

const tab = { id: 1, url: "https://www.youtube.com/watch?v=demoVideo01", title: demoBranding.displayName + " · Demo" };
const overrides: Record<string, boolean> = {};
type Request =
	| {
			action:
				| "getExperimentFlags"
				| "getAnonymousExperimentFlags"
				| "getInsightsData"
				| "getInsightsVerificationData"
				| "getInsightsRegionsData"
				| "getInsightsFormats";
	  }
	| { action: "saveExperimentFlags"; payload: { changes: Record<string, boolean | null> } }
	| { action: "getInsightsLanguageVersion"; payload: { videoId: string; language: string } }
	| { action: "exportSubtitles"; payload: SubtitleRequest };

let level: TelemetryLevel = 0;
let clientId: string | null = null;
let menuBadgeSeen = false;

export const demoBrowser = {
	storage: {
		local: { get: async () => ({ telemetryState: { menuBadgeSeen } }) },
		onChanged: { addListener() {}, removeListener() {} },
	},
	runtime: {
		getManifest: () => __APP_INFO__,
		async sendMessage(
			message:
				| { type: "telemetry:setLevel"; level: TelemetryLevel | "resetId" | "deleteId" }
				| { type: "telemetry:getPreview"; level: TelemetryLevel; trigger: TelemetryTrigger }
				| { type: "telemetry:getState" | "telemetry:markMenuSeen" },
		) {
			switch (message.type) {
				case "telemetry:markMenuSeen":
					menuBadgeSeen = true;
					return;
				case "telemetry:getState":
					return { state: { level, clientId }, firefoxPermission: "unsupported", incognito: false };
				case "telemetry:setLevel":
					if (message.level === "deleteId") {
						level = 0;
						clientId = null;
					} else if (message.level === "resetId") clientId = crypto.randomUUID();
					else {
						level = message.level;
						if (level) clientId ??= crypto.randomUUID();
					}
					return {
						ok: true,
						snapshot: { state: { level, clientId }, firefoxPermission: "unsupported", incognito: false },
					};
				case "telemetry:getPreview": {
					const level = message.level;
					if (!level) return null;
					return buildTelemetryPayload({
						level,
						settings: level === 2 ? useConfigStore().$state : undefined,
						clientId: clientId ?? "",
						extVersion: __APP_INFO__.version,
						locale: document.documentElement.lang,
						trigger: message.trigger,
						browser: demoBranding.isSafari ? "safari" : "chrome",
						os: "other",
					});
				}
			}
		},
	},
	i18n: {},
	tabs: {
		query: async () => [tab],
		get: async () => tab,
		onUpdated: { addListener() {}, removeListener() {} },
		async create({ url }: { url: string }) {
			window.open(url, "_blank", "noopener,noreferrer");
		},
		async sendMessage(_id: number, message: Request) {
			switch (message.action) {
				case "getExperimentFlags":
				case "getAnonymousExperimentFlags":
					return {
						pageId: "demo",
						flags: {
							"web:demo_watch_grid": message.action === "getExperimentFlags",
							"web:demo_compact_controls": message.action === "getAnonymousExperimentFlags",
							"web:demo_subtitle_style": true,
						},
						overrides: { ...overrides },
						time: Date.now(),
					};
				case "saveExperimentFlags":
					for (const [key, value] of Object.entries(message.payload.changes)) {
						if (value === null) delete overrides[key];
						else overrides[key] = value;
					}
					return true;
				case "getInsightsData":
					return (await import("./insights")).sample;
				case "getInsightsFormats":
					return { formats: (await import("./insights")).formats };
				case "getInsightsRegionsData":
					return { regions: [] };
				case "getInsightsVerificationData":
					return { anonymousVideo: (await import("./insights")).sample.video };
				case "getInsightsLanguageVersion":
					return { ...message.payload, title: tab.title, description: demoBranding.displayName, thumbnail: "" };
				case "exportSubtitles":
					return (await import("./insights")).subtitles(message.payload);
				default:
					throw new Error("Unsupported demo request");
			}
		},
	},
};
