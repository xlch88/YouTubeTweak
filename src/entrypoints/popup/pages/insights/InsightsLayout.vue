<template>
	<section id="page-insights">
		<div v-if="videoChanged" class="empty" role="status">{{ $t("insights.label.languageVersions.videoChanged") }}</div>
		<div v-else-if="!video && !videoPreview" class="empty" role="status">
			<svg viewBox="0 0 24 24">
				<rect x="2" y="4" width="20" height="16" rx="4" />
				<path d="m10 9 5 3-5 3z" />
			</svg>
			<strong>{{
				!tabResolved
					? "…"
					: music
						? $t("insights.label.dashboard.empty")
						: isWatchPage
							? $t("insights.label.dashboard.unavailable")
							: $t("insights.label.tips.watchPageRequired")
			}}</strong>
			<span v-if="tabResolved && !music && !isWatchPage">youtube.com/watch</span>
		</div>
		<template v-else>
			<div class="hero">
				<div class="cover">
					<img v-if="thumbnail" :src="thumbnail" alt="" crossorigin="anonymous" />
					<time v-if="duration">{{ duration }}</time>
				</div>
				<div class="summary">
					<h2 dir="auto" :title="videoTitle">{{ videoTitle }}</h2>
					<div class="channel">
						<strong>{{ channelName }}</strong>
						<span v-if="metadata.username !== '—' && metadata.username !== channelName">{{ metadata.username }}</span>
						<span v-if="subscriberCount">{{ subscriberCount }}</span>
						<span v-else-if="nextDataPending">…</span>
					</div>
					<div class="metrics">
						<span v-for="(path, key) in metrics" :key="key" :title="$t('insights.label.metadata.' + key) + ' ' + metadata[key]">
							<svg viewBox="0 0 20 20"><path :d="path" /></svg
							>{{ key === "date" ? metadata.date.split("T")[0].split(" ")[0] : metadata[key] }}
						</span>
					</div>
				</div>
			</div>
			<nav :aria-label="$t('insights.title')">
				<button
					v-for="panel in panels"
					:key="panel.key"
					:data-panel="'insights.label.lists.' + panel.key"
					:aria-current="section.key === panel.key ? 'page' : undefined"
					type="button"
					@click="selected = panel.key"
				>
					{{ $t("insights.label.lists." + panel.key) }} <small v-if="panel.count">{{ panel.count }}</small>
				</button>
			</nav>
			<div v-if="ageGatePending" class="warning" role="status">
				{{ $t("insights.label.tips.ageGateTitle") }} · {{ $t("insights.label.tips.ageGateDescription") }}
			</div>
			<div v-else-if="loadFailed && !video" class="warning" role="alert">{{ $t("insights.label.dashboard.unavailable") }}</div>
			<div class="content" ref="content">
				<Transition name="slide-fade" mode="out-in" @enter="restoreScroll">
					<KeepAlive :key="activeVideoId">
						<RestrictionsPanel
							v-if="section.key === 'overview'"
							:flags="flags"
							:details="details"
							:highlights="highlights"
							:tags="Array.isArray(videoDetails.keywords) ? videoDetails.keywords : []"
							:description="videoDetails.shortDescription || ''"
							@navigate="selected = $event"
						/>
						<MediaPanel
							v-else-if="section.key === 'videoFormats' || section.key === 'audioFormats'"
							:key="section.key"
							:section="section"
							:loading="formatsLoading"
							:error="formatsError"
							@request="requestFormats"
						/>

						<LyricsPanel
							v-else-if="section.key === 'lyrics' && activeTabId !== null"
							:tab-id="activeTabId"
							:video-id="activeVideoId"
							:title="videoTitle"
						/>
						<SubtitlesPanel
							v-else-if="section.key === 'subtitles'"
							:section="section"
							:loading="readingCaptions"
							:languages="translationTargets"
							:video-title="videoTitle"
							:request="requestSubtitles"
						/>
						<MediaPanel v-else-if="section.key === 'audioTracks'" :key="section.key" :section="section" />
						<RegionsPanel v-else-if="section.key === 'regions'" :section="section" />
						<LanguageVersionsPanel
							v-else-if="section.key === 'languageVersions'"
							:section="section"
							:active-video-id="activeVideoId"
							:active-tab-id="activeTabId"
							@update:count="languageVersionCount = $event"
						/>
						<RawDataPanel
							v-else-if="section.key === 'rawData'"
							:player-only="music"
							:data="insightsData"
							:video-id="activeVideoId"
							:verifying="verificationPending"
						/>
					</KeepAlive>
				</Transition>
			</div>
		</template>
	</section>
</template>
<script setup lang="ts">
import { getActiveTab, watchVideoId } from "../../util/popup";
import { usePanel, useScrollPosition } from "../../util/navigation";
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import type { SubtitleRequest } from "@/util/subtitleExport";
import type { MediaListItem, MediaSection, InsightFlag } from "./types";
import LyricsPanel from "./LyricsPanel.vue";
import MediaPanel from "./MediaPanel.vue";
import SubtitlesPanel from "./SubtitlesPanel.vue";

import LanguageVersionsPanel from "./LanguageVersionsPanel.vue";
import RegionsPanel from "./RegionsPanel.vue";
import RestrictionsPanel from "./RestrictionsPanel.vue";
import RawDataPanel from "./RawDataPanel.vue";

type InsightsData = {
	playback?: { codecs: string; volume: string };
	video: Record<string, any> | null;
	videoNext: Record<string, any> | null;
	anonymousVideo: Record<string, any> | null;
	anonymousVideoNext: Record<string, any> | null;
	regions: { code: string; name: string }[];
	error: string | null;
};

type VideoPreview = {
	title: string;
	thumbnail: string;
};

const YOUTUBE_REGION_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO
JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR
MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO
RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV
TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`
	.trim()
	.split(/\s+/);

const FALLBACK_REGION_NAMES: Record<string, string> = {
	AD: "Andorra",
	AF: "Afghanistan",
	AG: "Antigua & Barbuda",
	AI: "Anguilla",
	AL: "Albania",
	AO: "Angola",
	AQ: "Antarctica",
	AS: "American Samoa",
	AW: "Aruba",
	AX: "Åland Islands",
	BB: "Barbados",
	BF: "Burkina Faso",
	BI: "Burundi",
	BJ: "Benin",
	BL: "St. Barthélemy",
	BM: "Bermuda",
	BN: "Brunei",
	BQ: "Caribbean Netherlands",
	BS: "Bahamas",
	BT: "Bhutan",
	BV: "Bouvet Island",
	BW: "Botswana",
	BZ: "Belize",
	CC: "Cocos (Keeling) Islands",
	CD: "Congo - Kinshasa",
	CF: "Central African Republic",
	CG: "Congo - Brazzaville",
	CI: "Côte d’Ivoire",
	CK: "Cook Islands",
	CM: "Cameroon",
	CN: "China",
	CU: "Cuba",
	CV: "Cape Verde",
	CW: "Curaçao",
	CX: "Christmas Island",
	DJ: "Djibouti",
	DM: "Dominica",
	EH: "Western Sahara",
	ER: "Eritrea",
	ET: "Ethiopia",
	FJ: "Fiji",
	FK: "Falkland Islands",
	FM: "Micronesia",
	FO: "Faroe Islands",
	GA: "Gabon",
	GD: "Grenada",
	GF: "French Guiana",
	GG: "Guernsey",
	GI: "Gibraltar",
	GL: "Greenland",
	GM: "Gambia",
	GN: "Guinea",
	GP: "Guadeloupe",
	GQ: "Equatorial Guinea",
	GS: "South Georgia & South Sandwich Islands",
	GU: "Guam",
	GW: "Guinea-Bissau",
	GY: "Guyana",
	HM: "Heard & McDonald Islands",
	HT: "Haiti",
	IM: "Isle of Man",
	IO: "British Indian Ocean Territory",
	IR: "Iran",
	JE: "Jersey",
	KG: "Kyrgyzstan",
	KI: "Kiribati",
	KM: "Comoros",
	KN: "St. Kitts & Nevis",
	KP: "North Korea",
	KY: "Cayman Islands",
	LC: "St. Lucia",
	LR: "Liberia",
	LS: "Lesotho",
	MC: "Monaco",
	MF: "St. Martin",
	MG: "Madagascar",
	MH: "Marshall Islands",
	ML: "Mali",
	MM: "Myanmar (Burma)",
	MN: "Mongolia",
	MO: "Macao SAR China",
	MP: "Northern Mariana Islands",
	MQ: "Martinique",
	MR: "Mauritania",
	MS: "Montserrat",
	MU: "Mauritius",
	MV: "Maldives",
	MW: "Malawi",
	MZ: "Mozambique",
	NA: "Namibia",
	NC: "New Caledonia",
	NE: "Niger",
	NF: "Norfolk Island",
	NR: "Nauru",
	NU: "Niue",
	PF: "French Polynesia",
	PM: "St. Pierre & Miquelon",
	PN: "Pitcairn Islands",
	PS: "Palestinian Territories",
	PW: "Palau",
	RE: "Réunion",
	RW: "Rwanda",
	SB: "Solomon Islands",
	SC: "Seychelles",
	SD: "Sudan",
	SH: "St. Helena",
	SJ: "Svalbard & Jan Mayen",
	SL: "Sierra Leone",
	SM: "San Marino",
	SO: "Somalia",
	SR: "Suriname",
	SS: "South Sudan",
	ST: "São Tomé & Príncipe",
	SX: "Sint Maarten",
	SY: "Syria",
	SZ: "Eswatini",
	TC: "Turks & Caicos Islands",
	TD: "Chad",
	TF: "French Southern Territories",
	TG: "Togo",
	TJ: "Tajikistan",
	TK: "Tokelau",
	TL: "Timor-Leste",
	TM: "Turkmenistan",
	TO: "Tonga",
	TT: "Trinidad & Tobago",
	TV: "Tuvalu",
	UM: "U.S. Outlying Islands",
	UZ: "Uzbekistan",
	VA: "Vatican City",
	VC: "St. Vincent & Grenadines",
	VG: "British Virgin Islands",
	VI: "U.S. Virgin Islands",
	VU: "Vanuatu",
	WF: "Wallis & Futuna",
	WS: "Samoa",
	YT: "Mayotte",
	ZM: "Zambia",
};

const { t } = useI18n();
// Responses are replaced as a whole. Don't proxy every field of large watch responses.
const music = ref(false);
let refreshTimer: number | undefined;
async function refreshMusic(tabId: number) {
	try {
		const result = await browser.tabs.sendMessage(tabId, { action: "getInsightsData", payload: { videoId: activeVideoId.value } });
		if (disposed) return;
		if (result?.id && result.id === activeVideoId.value && insightsData.value) {
			if (
				result.playback?.codecs !== insightsData.value.playback?.codecs ||
				result.playback?.volume !== insightsData.value.playback?.volume
			)
				insightsData.value = { ...insightsData.value, playback: result.playback };
		} else {
			insightsData.value = result?.video ? result : null;
			activeVideoId.value = result?.video ? result.id : "";
		}
	} catch {
		insightsData.value = null;
		activeVideoId.value = "";
	} finally {
		if (!disposed) refreshTimer = window.setTimeout(() => refreshMusic(tabId), 1500);
	}
}
const insightsData = shallowRef<InsightsData | null>(null);
const videoPreview = ref<VideoPreview | null>(null);
const loadFailed = ref(false);
const tabResolved = ref(false);
const isWatchPage = ref(false);
const verificationState = ref<"idle" | "loading" | "loaded" | "error">("idle");
const activeTabId = ref<number | null>(null);
const activeVideoId = ref("");
const videoChanged = ref(false);
const languageVersionCount = ref(0);
const formatsRequested = ref(false);
const formatsLoading = ref(false);
const formatsError = ref<string | null>(null);
const extraFormats = ref<Record<string, any>[]>([]);

function onTabUpdated(tabId: number, change: { url?: string }) {
	if (!music.value && tabId === activeTabId.value && change.url !== undefined && watchVideoId(change.url) !== activeVideoId.value)
		videoChanged.value = true;
}
const readingCaptions = ref(true);
let disposed = false;
onBeforeUnmount(() => {
	disposed = true;
	window.clearTimeout(refreshTimer);
	browser.tabs.onUpdated.removeListener(onTabUpdated);
});

async function requestSubtitles(options: Omit<SubtitleRequest, "videoId">) {
	if (music.value && activeTabId.value !== null)
		return browser.tabs.sendMessage(activeTabId.value, {
			action: "exportSubtitles",
			payload: { ...options, videoId: activeVideoId.value },
		});
	return requestVideoData("exportSubtitles", { ...options, videoId: activeVideoId.value });
}
async function requestVideoData(
	action: "getInsightsData" | "getInsightsCaptions" | "getInsightsVerificationData" | "getInsightsFormats" | "exportSubtitles",
	payload?: SubtitleRequest,
) {
	const tabId = activeTabId.value;
	const videoId = activeVideoId.value;
	if (tabId === null || !videoId || videoChanged.value) return null;
	// The formats response has no video ID. Check both ends of the request and observe SPA navigation in between.
	if (watchVideoId((await browser.tabs.get(tabId)).url) !== videoId || videoChanged.value) {
		videoChanged.value = true;
		return null;
	}
	const data = await browser.tabs.sendMessage(tabId, { action, payload });
	const ids = [
		watchVideoId((await browser.tabs.get(tabId)).url),
		data?.video?.videoDetails?.videoId,
		data?.videoNext?.currentVideoEndpoint?.watchEndpoint?.videoId,
		data?.anonymousVideo?.videoDetails?.videoId,
		data?.anonymousVideoNext?.currentVideoEndpoint?.watchEndpoint?.videoId,
	];
	if (videoChanged.value || ids.some((id) => id != null && id !== videoId)) {
		videoChanged.value = true;
		return null;
	}
	return data;
}

onMounted(async () => {
	browser.tabs.onUpdated.addListener(onTabUpdated);
	try {
		const tab = await getActiveTab();
		if (tab?.id != null && tab.url?.startsWith("https://music.youtube.com/")) {
			music.value = true;
			activeTabId.value = tab.id;
			await refreshMusic(tab.id);
			return;
		}
		const videoId = watchVideoId(tab?.url);
		isWatchPage.value = Boolean(videoId);
		if (tab?.id == null || !videoId) return;

		activeTabId.value = tab.id;
		activeVideoId.value = videoId;
		videoPreview.value = {
			title: tab.title?.replace(/\s*-\s*YouTube$/i, "") || videoId,
			thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
		};
		tabResolved.value = true;
		// The popup can open before the content script or the current player is ready.
		for (const delay of [0, 250, 500, 1000, 1500, 2500, 4000, 6000, 8000]) {
			if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
			if (disposed || videoChanged.value) return;
			try {
				insightsData.value = await requestVideoData("getInsightsData");
			} catch (error) {
				if (!/receiving end does not exist|could not establish connection/i.test(String(error))) throw error;
			}
			if (disposed || videoChanged.value) return;
			if (insightsData.value?.video || insightsData.value?.error === "main-world-timeout") break;
		}
		loadFailed.value = !insightsData.value?.video;
		if (insightsData.value?.error) console.warn("Failed to load immediate insights data:", insightsData.value.error);

		verificationState.value = "loading";
		void requestVideoData("getInsightsVerificationData")
			.then((data) => {
				if (videoChanged.value) return;
				if (data?.error) throw new Error(data.error);
				if (!insightsData.value) return;

				insightsData.value = {
					...insightsData.value,
					anonymousVideo: data?.anonymousVideo || null,
					anonymousVideoNext: data?.anonymousVideoNext || null,
				};
				verificationState.value = "loaded";
			})
			.catch((e) => {
				verificationState.value = "error";
				console.error("Failed to verify insights data without cookies:", e);
			});
		void browser.tabs
			.sendMessage(tab.id, { action: "getInsightsRegionsData" })
			.then((data) => {
				if (!insightsData.value) return;
				insightsData.value = { ...insightsData.value, regions: data?.regions || [] };
				if (data?.error) console.warn("Failed to load YouTube regions:", data.error);
			})
			.catch((e) => console.error("Failed to load YouTube regions:", e));

		// Only request the track list on retries, never the entire watch response.
		for (const delay of [300, 700, 1500, 3000, 5000, 8000]) {
			if (!insightsData.value?.video || captionTracks.value.length) break;
			if (delay >= 3000) readingCaptions.value = false;
			await new Promise((resolve) => setTimeout(resolve, delay));
			if (disposed || videoChanged.value) return;
			const captions = await requestVideoData("getInsightsCaptions");
			if (disposed || videoChanged.value || captions?.error) return;
			if (captions?.playerCaptionsTracklistRenderer?.captionTracks?.length)
				insightsData.value = { ...insightsData.value, video: { ...insightsData.value.video, captions } };
		}
	} catch (e) {
		loadFailed.value = true;
		console.error("Failed to load insights data:", e);
	} finally {
		readingCaptions.value = false;
		tabResolved.value = true;
	}
});

function textOf(value: any) {
	if (typeof value === "string") return value;
	return value?.simpleText || value?.runs?.map((run: Record<string, any>) => run.text).join("") || "";
}

function codecName(mimeType = "") {
	const codec = mimeType.match(/codecs="([^"]+)/)?.[1] || "";
	if (codec.startsWith("avc1")) return "H.264";
	if (codec.startsWith("av01")) return "AV1";
	if (codec.startsWith("vp9")) return "VP9";
	if (codec.startsWith("mp4a")) return "AAC";
	if (codec.startsWith("opus")) return "Opus";
	return codec || "—";
}

function isHdrFormat(format: Record<string, any>) {
	return /hdr/i.test(format.qualityLabel || "") || /2084|hlg/i.test(JSON.stringify(format.colorInfo || {}));
}

function hasAgeRestriction(status: unknown) {
	return /age.?restrict|age.?verification|age.?check|required.*confirm.*age|confirm your age|desktopLegacyAgeGateReason/i.test(
		typeof status === "string" ? status : JSON.stringify(status || {}),
	);
}

function formatSize(contentLength: string | number | undefined) {
	const bytes = Number(contentLength);
	if (!Number.isFinite(bytes) || bytes <= 0) return "";
	return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function formatMetric(value: unknown) {
	const text = String(value ?? "").trim();
	const match = text.replace(/,/g, "").match(/([\d.]+)\s*(万|萬|亿|億|만|억|[KMB])?/i);
	if (!match) return text || "—";

	const unit = match[2]?.toUpperCase();
	const multiplier =
		unit === "万" || unit === "萬" || unit === "만"
			? 10_000
			: unit === "亿" || unit === "億" || unit === "억"
				? 100_000_000
				: unit === "K"
					? 1_000
					: unit === "M"
						? 1_000_000
						: unit === "B"
							? 1_000_000_000
							: 1;
	const number = Number(match[1]) * multiplier;

	return Number.isFinite(number) ? Math.round(number).toLocaleString("en-US") : text;
}

const video = computed(() => insightsData.value?.video || insightsData.value?.anonymousVideo || null);
const videoNext = computed(() => insightsData.value?.videoNext || insightsData.value?.anonymousVideoNext || null);
const anonymousVideo = computed(() => insightsData.value?.anonymousVideo || null);
const verificationPending = computed(() => verificationState.value === "loading");
const verificationAvailable = computed(() => verificationState.value === "loaded");
const nextDataPending = computed(() => !videoNext.value && verificationPending.value);
const videoDetails = computed<Record<string, any>>(() => ({
	keywords: video.value?.microformat?.microformatDataRenderer?.tags,
	shortDescription: video.value?.microformat?.microformatDataRenderer?.description,
	...(anonymousVideo.value?.videoDetails || {}),
	...(video.value?.videoDetails || {}),
}));
const microformat = computed<Record<string, any>>(() => ({
	ownerProfileUrl: video.value?.microformat?.microformatDataRenderer?.pageOwnerDetails?.youtubeProfileUrl,
	...video.value?.microformat?.microformatDataRenderer,

	...(anonymousVideo.value?.microformat?.playerMicroformatRenderer || {}),
	...(video.value?.microformat?.playerMicroformatRenderer || {}),
}));
const playabilityStatus = computed(() => video.value?.playabilityStatus || {});
const anonymousPlayabilityStatus = computed(() => anonymousVideo.value?.playabilityStatus || null);
const currentPlayabilityText = computed(() => JSON.stringify(playabilityStatus.value || {}));
const combinedPlayabilityText = computed(() => JSON.stringify([playabilityStatus.value || {}, anonymousPlayabilityStatus.value || {}]));
const currentAgeRestricted = computed<boolean | null>(() => (video.value ? hasAgeRestriction(currentPlayabilityText.value) : null));
const isAgeRestricted = computed<boolean | null>(() => {
	if (currentAgeRestricted.value === true) return true;
	if (!verificationAvailable.value || !anonymousVideo.value) return null;
	return hasAgeRestriction(combinedPlayabilityText.value);
});
const isLoginRestricted = computed<boolean | null>(() => {
	if (!verificationAvailable.value || !anonymousVideo.value) return null;
	return (
		(playabilityStatus.value.status === "LOGIN_REQUIRED" || anonymousPlayabilityStatus.value?.status === "LOGIN_REQUIRED") &&
		isAgeRestricted.value !== true
	);
});
const ageGatePending = computed(() => {
	const status = insightsData.value?.video?.playabilityStatus;
	if (!status || status.status === "OK") return false;

	return (
		hasAgeRestriction(status) ||
		/content.?check|required.*(?:confirm|proceed)|i understand and wish to proceed|我了解并希望继续观看|继续观看/i.test(
			JSON.stringify(status),
		)
	);
});
const isKidsContent = computed<boolean | null>(() => {
	const kidsFlag = videoDetails.value.isKids ?? microformat.value.isKids;
	if (typeof kidsFlag === "boolean") return kidsFlag;

	const miniplayerMode = playabilityStatus.value.miniplayer?.miniplayerRenderer?.playbackMode;
	if (miniplayerMode === "PLAYBACK_MODE_PAUSED_ONLY") return true;
	if (miniplayerMode === "PLAYBACK_MODE_ALLOW") return false;
	return null;
});
const captionsData = computed(() => video.value?.captions?.playerCaptionsTracklistRenderer || {});
const muxedFormats = computed<Record<string, any>[]>(() => video.value?.streamingData?.formats || []);
const adaptiveFormats = computed<Record<string, any>[]>(() => video.value?.streamingData?.adaptiveFormats || []);
const premiumFormats = computed<Record<string, any>[]>(
	() => playabilityStatus.value.paygatedQualitiesMetadata?.restrictedAdaptiveFormats || [],
);
const allFormats = computed(() => {
	const formats = new Map<string, Record<string, any>>();

	[...muxedFormats.value, ...adaptiveFormats.value, ...premiumFormats.value, ...extraFormats.value].forEach((format, index) => {
		const key = format.itag
			? `${format.itag}:${format.mimeType || ""}:${format.audioTrack?.id || ""}${format.isDrc ? ":drc" : ""}`
			: `${format.mimeType || ""}:${format.qualityLabel || format.audioQuality || ""}:${format.bitrate || index}`;
		if (!formats.has(key)) formats.set(key, { ...format, formatKey: key });
	});

	return [...formats.values()];
});
const captionTracks = computed<Record<string, any>[]>(() => captionsData.value.captionTracks || []);
const translationLanguages = computed<Record<string, any>[]>(() => captionsData.value.translationLanguages || []);
const availableCountryCodes = computed<string[] | null>(() =>
	Array.isArray(microformat.value.availableCountries) ? microformat.value.availableCountries : null,
);
const youtubeRegions = computed(() => insightsData.value?.regions || []);
const audioFormats = computed(() => allFormats.value.filter((format) => format.mimeType?.startsWith("audio/")));
const videoFormats = computed(() =>
	allFormats.value
		.filter((format) => format.mimeType?.startsWith("video/"))
		.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrate || 0) - (a.bitrate || 0)),
);
const nextContents = computed<Record<string, any>[]>(
	() => videoNext.value?.contents?.twoColumnWatchNextResults?.results?.results?.contents || [],
);
const engagementPanels = computed<Record<string, any>[]>(() => videoNext.value?.engagementPanels || []);
const commentPanel = computed(() =>
	engagementPanels.value.find((item) => item.engagementPanelSectionListRenderer?.panelIdentifier === "engagement-panel-comments-section"),
);
const commentSection = computed(
	() => nextContents.value.find((item) => item?.itemSectionRenderer?.sectionIdentifier === "comment-item-section")?.itemSectionRenderer,
);
const subscriberCount = computed(() => {
	const secondaryInfo = nextContents.value.find((item) => item.videoSecondaryInfoRenderer)?.videoSecondaryInfoRenderer;
	return textOf(secondaryInfo?.owner?.videoOwnerRenderer?.subscriberCountText);
});
const commentCount = computed(() =>
	textOf(commentPanel.value?.engagementPanelSectionListRenderer?.header?.engagementPanelTitleHeaderRenderer?.contextualInfo),
);
const thumbnail = computed(() => {
	const thumbnails = microformat.value.thumbnail?.thumbnails || videoDetails.value.thumbnail?.thumbnails || [];
	return thumbnails[thumbnails.length - 1]?.url || videoPreview.value?.thumbnail || "";
});
const videoTitle = computed(() => videoDetails.value.title || microformat.value.title?.simpleText || videoPreview.value?.title || "—");
const channelName = computed(
	() => microformat.value.ownerChannelName || videoDetails.value.author || microformat.value.ownerProfileUrl || "",
);
function formatDetails(f: Record<string, any>) {
	// Only display technical fields, never signed media URLs or playback tokens.
	const details: Record<string, string> = { mimeType: f.mimeType };
	for (const [field, unit] of Object.entries({
		bitrate: "bps",
		averageBitrate: "bps",
		contentLength: "B",
		approxDurationMs: "ms",
		audioSampleRate: "Hz",
		loudnessDb: "dB",
		trackAbsoluteLoudnessLkfs: "LKFS",
	})) {
		if (f[field] != null) details[field] = f[field] + " " + unit;
	}
	for (const field of ["quality", "projectionType", "audioQuality", "audioChannels", "isDrc", "highReplication"]) {
		if (f[field] != null) details[field] = String(f[field]);
	}
	for (const field of ["primaries", "transferCharacteristics", "matrixCoefficients"]) {
		if (f.colorInfo?.[field]) details[field] = f.colorInfo[field];
	}
	for (const field of ["initRange", "indexRange"]) {
		if (f[field]?.start != null && f[field].end != null) details[field] = f[field].start + "–" + f[field].end + " B";
	}
	if (f.audioTrack?.id) details.audioTrack = f.audioTrack.id;
	const modified = new Date(Number(f.lastModified) / 1000);
	if (f.lastModified && Number.isFinite(modified.getTime())) details.lastModified = modified.toLocaleString();
	return details;
}
function playing(f: Record<string, any>) {
	const codecs = insightsData.value?.playback?.codecs;
	if (!codecs || !f.itag || !codecs.includes("(" + f.itag + ")")) return "";
	return allFormats.value.filter((item) => item.itag === f.itag).length === 1 ? "▶ " + t("insights.label.metadata.playing") : "";
}
const videoFormatItems = computed<MediaListItem[]>(() => {
	const premiumItags = new Set(premiumFormats.value.map((format) => format.itag));
	return videoFormats.value.map((f) => {
		const rate = f.averageBitrate || f.bitrate;
		return {
			key: f.formatKey,
			group: f.qualityLabel?.match(/^\d+p/i)?.[0] || (f.height ? f.height + "p" : f.quality || "—"),
			details: formatDetails(f),
			title: [
				playing(f),
				f.qualityLabel || f.quality || "—",
				premiumItags.has(f.itag) ? t("insights.label.lists.premium") : "",
				f.audioQuality ? "A/V" : "",
			]
				.filter(Boolean)
				.join(" · "),
			meta: [
				f.width && f.height ? f.width + "×" + f.height : "",
				codecName(f.mimeType),
				String(f.fps || ""),
				isHdrFormat(f) ? "HDR" : "SDR",
				rate ? Math.round(rate / 1000) + " kbps" : "",
				formatSize(f.contentLength),
				String(f.itag || ""),
			],
			sort: [f.height, f.width * f.height, undefined, f.fps, undefined, rate, Number(f.contentLength), f.itag],
		};
	});
});
const audioFormatItems = computed<MediaListItem[]>(() =>
	audioFormats.value
		.slice()
		.sort((a, b) => (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0))
		.map((f) => {
			const rate = f.averageBitrate || f.bitrate;
			const codec = codecName(f.mimeType);
			return {
				key: f.formatKey,
				title: [playing(f), codec].filter(Boolean).join(" · "),
				group: codec === "—" ? f.mimeType.split(";")[0] : codec,
				details: formatDetails(f),
				meta: [
					textOf(f.audioTrack?.displayName) || f.audioTrack?.id || "",
					rate ? Math.round(rate / 1000) + " kbps" : "",
					f.audioSampleRate ? Number(f.audioSampleRate) / 1000 + " kHz" : "",
					f.audioChannels ? f.audioChannels + " ch" : "",
					[f.audioQuality?.replace(/^AUDIO_QUALITY_/, ""), f.isDrc ? "DRC" : ""].filter(Boolean).join(" · "),
					formatSize(f.contentLength),
					String(f.itag || ""),
				],
				sort: [undefined, undefined, rate, Number(f.audioSampleRate), f.audioChannels, undefined, Number(f.contentLength), f.itag],
			};
		}),
);
const translationTargets = computed(() =>
	translationLanguages.value.map((language) => ({
		code: String(language.languageCode),
		name: textOf(language.languageName) || language.languageCode,
	})),
);
const captionAudioTracks = computed<Record<string, any>[]>(() => captionsData.value.audioTracks || []);
const captionItems = computed<MediaListItem[]>(() =>
	captionTracks.value.map((track, index) => {
		const linked = captionAudioTracks.value.flatMap((audio, i) =>
			audio.captionTrackIndices?.includes(index) ? [audio.audioTrackId || t("insights.label.lists.audioTrack") + " " + (i + 1)] : [],
		);
		const details: Record<string, string> = { languageCode: track.languageCode || "—" };
		if (linked.length) details.audioTrackId = linked.join(" / ");
		for (const field of ["vssId", "trackName", "kind", "isTranslatable", "isDefault", "isForced"]) {
			if (track[field] != null && track[field] !== "") details[field] = String(track[field]);
		}
		return {
			key: "caption-" + (track.vssId || track.languageCode || index) + "-" + index,
			title: textOf(track.name) || track.languageCode || "#" + (index + 1),
			meta: [
				track.languageCode || "",
				track.vssId || "",
				track.kind === "asr" ? t("insights.label.lists.autoGenerated") : track.kind || "",
				track.isTranslatable ? t("insights.label.lists.translatable") : "",
				details.audioTrackId || "",
			],
			details,
		};
	}),
);
const audioTrackItems = computed<MediaListItem[]>(() => {
	const tracks = new Map<string, Record<string, any>[]>();
	for (const format of audioFormats.value) {
		const id = format.audioTrack?.id || textOf(format.audioTrack?.displayName);
		if (!id) continue;
		if (!tracks.has(id)) tracks.set(id, []);
		tracks.get(id)!.push(format);
	}
	const captions = captionAudioTracks.value;
	// A supplementary formats response may cover only some of the caption-linked tracks.
	const singleId = tracks.size === 1 && captions.length === 1 ? tracks.keys().next().value : undefined;
	const entries: { id: string; formats: Record<string, any>[]; caption?: Record<string, any> }[] = captions.map((caption, index) => {
		const id = caption.audioTrackId || singleId || `unnamed-${index}`;
		const formats = tracks.get(id) ?? (!tracks.size && captions.length === 1 ? audioFormats.value : []);
		tracks.delete(id);
		return { id, formats, caption };
	});
	for (const [id, formats] of tracks) entries.push({ id, formats });
	if (!entries.length && audioFormats.value.length) entries.push({ id: "0", formats: audioFormats.value });
	return entries.map(({ id, formats, caption }, index) => {
		const track = formats[0]?.audioTrack;
		const isDefault =
			track?.audioIsDefault ??
			(caption && captionsData.value.defaultAudioTrackIndex != null
				? captions.indexOf(caption) === captionsData.value.defaultAudioTrackIndex
				: entries.length === 1);
		const codecs = [...new Set(formats.map((f) => codecName(f.mimeType)))];
		const rates = formats
			.map((f) => f.averageBitrate || f.bitrate)
			.filter(Boolean)
			.map((rate) => Math.round(rate / 1000));
		const linked = (caption?.captionTrackIndices || []).flatMap((i: number) => {
			const subtitle = captionTracks.value[i];
			return subtitle ? [{ index: i, name: textOf(subtitle.name) || subtitle.languageCode }] : [];
		});
		const details: NonNullable<MediaListItem["details"]> = {};
		if (track?.audioIsDefault != null) details.audioIsDefault = String(track.audioIsDefault);
		if (track?.id || caption?.audioTrackId) details.audioTrackId = track?.id || caption?.audioTrackId;
		if (linked.length) details.captionTrackIndices = linked;
		for (const field of ["defaultCaptionTrackIndex", "captionsInitialState", "hasDefaultTrack"]) {
			if (caption?.[field] != null) details[field] = String(caption[field]);
		}
		for (const field of ["itag", "audioSampleRate", "audioChannels", "audioQuality", "isDrc"]) {
			const values = [...new Set(formats.map((f) => f[field]).filter((value) => value != null))];
			if (values.length) details[field] = values.join(" / ") + (field === "audioSampleRate" ? " Hz" : "");
		}
		return {
			key: "track-" + id,
			title:
				textOf(track?.displayName) ||
				track?.id ||
				caption?.audioTrackId ||
				t("insights.label.lists.audioTrack") + " " + (index + 1),
			meta: [
				isDefault ? t("insights.label.lists.default") : "",
				codecs.join(" / "),
				rates.length ? [...new Set([Math.min(...rates), Math.max(...rates)])].join("–") + " kbps" : "",
				formats.length ? String(formats.length) : "",
				caption?.captionTrackIndices ? String(linked.length) : "",
			],
			sort: [undefined, undefined, undefined, rates.length ? Math.max(...rates) : undefined, formats.length, linked.length],
			details,
		};
	});
});
const allRegionCodes = computed(() => [...new Set([...YOUTUBE_REGION_CODES, ...(availableCountryCodes.value || [])])]);
const regionSection = computed<MediaSection>(() => {
	const section: MediaSection = {
		key: "regions",
		items: [],
	};
	if (!availableCountryCodes.value) return section;
	const availableCountries = new Set(availableCountryCodes.value);
	const unavailableCountries = allRegionCodes.value.filter((code) => !availableCountries.has(code));

	if (!unavailableCountries.length) {
		section.message = t("insights.label.lists.noRestrictions");
	}
	const regionNames = new Map(youtubeRegions.value.map(({ code, name }) => [code, name]));
	section.columns = [
		{ key: "availableRegions", codes: allRegionCodes.value.filter((code) => availableCountries.has(code)) },
		{ key: "unavailableRegions", codes: unavailableCountries },
	].map(({ key, codes }) => ({
		key,
		items: codes.map((code) => ({
			key: `region-${code}`,
			title: regionNames.get(code) || FALLBACK_REGION_NAMES[code] || code,
			meta: [code],
		})),
	}));
	return section;
});
const supportedRegionCount = computed(() => new Set(availableCountryCodes.value || []).size);
const content = ref<HTMLElement>();
const panels = computed<MediaSection[]>(() => [
	{ key: "overview", items: [] },
	{ key: "videoFormats", items: videoFormatItems.value, count: videoFormatItems.value.length },
	{ key: "audioFormats", items: audioFormatItems.value, count: audioFormatItems.value.length },
	{ key: "subtitles", items: captionItems.value, count: captionItems.value.length },
	{ key: "audioTracks", items: audioTrackItems.value, count: audioTrackItems.value.length },
	regionSection.value,
	music.value ? { key: "lyrics", items: [] } : { key: "languageVersions", items: [], count: languageVersionCount.value },
	{ key: "rawData", items: [] },
]);
const selected = usePanel("insights", [...panels.value.map((panel) => panel.key), "lyrics"]);
const section = computed(() => panels.value.find((panel) => panel.key === selected.value) ?? panels.value[0]);
const restoreScroll = useScrollPosition(content, () => "insights." + section.value.key);
watch(video, restoreScroll, { flush: "post" });
const duration = computed(() => {
	const seconds = Number(videoDetails.value.lengthSeconds || microformat.value.lengthSeconds);
	if (!seconds || !Number.isFinite(seconds)) return "";
	const hours = Math.floor(seconds / 3600);
	return (
		(hours ? hours + ":" : "") +
		String(Math.floor(seconds / 60) % 60).padStart(hours ? 2 : 1, "0") +
		":" +
		String(seconds % 60).padStart(2, "0")
	);
});
const metrics = {
	viewCount: "M4 3v14l12-7Z",
	likeCount: "M6 8H2v10h4V8l4-6q3 0 1 6h6q2 0 1 3l-2 6q0 1-2 1H6",
	date: "M3 4h14v14H3ZM3 8h14M7 2v4m6-4v4",
};
const metadata = computed(() => {
	const publishDate = microformat.value.publishDate;
	const uploadDate = microformat.value.uploadDate;
	const maxFps = videoFormats.value.reduce((best, format) => Math.max(best, format.fps || 0), 0);
	const videoCodecs = [...new Set(videoFormats.value.map((format) => codecName(format.mimeType)))];
	const rawUsername = microformat.value.ownerProfileUrl?.split("/").filter(Boolean).pop();
	let decodedUsername = rawUsername;
	if (rawUsername) {
		try {
			decodedUsername = decodeURIComponent(rawUsername);
		} catch {}
	}

	return {
		date: publishDate && uploadDate && publishDate !== uploadDate ? `${publishDate} (${uploadDate})` : publishDate || uploadDate || "—",
		likeCount: formatMetric(microformat.value.likeCount),
		viewCount: formatMetric(microformat.value.viewCount || videoDetails.value.viewCount),
		category: microformat.value.category || "—",
		sec: formatMetric(videoDetails.value.lengthSeconds || microformat.value.lengthSeconds),

		channelId: videoDetails.value.channelId || microformat.value.externalChannelId || "—",
		username: decodedUsername || microformat.value.ownerChannelName || videoDetails.value.author || "—",
		countries: availableCountryCodes.value ? `${supportedRegionCount.value} / ${allRegionCodes.value.length}` : "—",
		captions: captionTracks.value.length ? `${captionTracks.value.length} / ${translationLanguages.value.length}` : "—",
		codecs: videoCodecs.length ? videoCodecs.join(" / ") : "—",
		displayMode: videoFormats.value.length
			? `${maxFps ? `${maxFps} FPS` : "—"} · ${videoFormats.value.some(isHdrFormat) ? "HDR" : "SDR"}`
			: "—",
		audioCodecs: [...new Set(audioFormats.value.map((f) => codecName(f.mimeType)))].join(" / ") || "—",
		sampleRate: [...new Set(audioFormats.value.map((f) => Number(f.audioSampleRate)).filter(Boolean))]
			.sort((a, b) => a - b)
			.map((rate) => rate / 1000)
			.join(" / "),
	};
});
const highlights = computed(() => {
	const best = videoFormats.value[0];
	const bitrate = Math.max(0, ...audioFormats.value.map((f) => Number(f.averageBitrate || f.bitrate) || 0));
	return [
		{
			key: "resolution",
			panel: "videoFormats",
			value: best?.width && best.height ? `${best.width} × ${best.height}` : best?.qualityLabel || "—",
			path: "M2 3h16v11H2zM7 17h6m-3-3v3",
		},
		{
			key: "audioRate",
			panel: "audioFormats",
			value: bitrate ? Math.round(bitrate / 1000) + " kbps" : "—",
			path: "M2 8v4m4-7v10m4-13v16m4-13v10m4-7v4",
		},
		{ key: "captions", panel: "subtitles", value: metadata.value.captions, path: "M2 4h16v12H2zM5 9h2m3 0h5M5 12h6m3 0h1" },
		{
			key: "countries",
			panel: "regions",
			value: metadata.value.countries,
			path: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 10h16M10 2q-7 8 0 16 7-8 0-16Z",
		},
	];
});
const details = computed(() => {
	const audio = video.value?.playerConfig?.audioConfig;
	const playback = insightsData.value?.playback;
	return [
		...(playback?.codecs ? [{ key: "playing", value: playback.codecs }] : []),
		...(playback?.volume ? [{ key: "volume", value: playback.volume.split(" (")[0] }] : []),
		...(Number.isFinite(audio?.trackAbsoluteLoudnessLkfs)
			? [{ key: "trackLevel", value: audio.trackAbsoluteLoudnessLkfs.toFixed(2) + " LKFS" }]
			: []),
		...(Number.isFinite(audio?.loudnessTargetLkfs)
			? [{ key: "targetLevel", value: audio.loudnessTargetLkfs.toFixed(2) + " LKFS" }]
			: []),
		...(Number.isFinite(audio?.loudnessDb) ? [{ key: "delta", value: audio.loudnessDb.toFixed(2) + " dB" }] : []),
		{ key: "category", value: metadata.value.category },
		{ key: "sec", value: metadata.value.sec },
		{ key: "codecs", value: metadata.value.codecs },
		{ key: "displayMode", value: metadata.value.displayMode },
		{ key: "audioCodecs", value: metadata.value.audioCodecs },
		{ key: "sampleRate", value: metadata.value.sampleRate ? metadata.value.sampleRate + " kHz" : "—" },
		...["uploadDate", "publishDate"].map((key) => ({
			key,
			value: (microformat.value[key] || "—").replace(/T(\d\d:\d\d).*/, " $1"),
			title: microformat.value[key],
		})),
		{ key: "videoId", value: activeVideoId.value || "—" },
		{ key: "channelId", value: metadata.value.channelId },
	];
});
function requestFormats() {
	if (music.value || formatsRequested.value || !activeTabId.value) return;
	formatsRequested.value = true;
	formatsLoading.value = true;
	formatsError.value = null;
	void requestVideoData("getInsightsFormats")
		.then((result) => {
			if (videoChanged.value) return;
			extraFormats.value = Array.isArray(result?.formats) ? result.formats : [];
			if (!extraFormats.value.length) {
				formatsRequested.value = false;
				formatsError.value = result?.error || "no-formats";
			}
			if (result?.error) {
				console.warn("Failed to load all additional media formats:", result.error);
			}
		})
		.catch((error) => {
			formatsRequested.value = false;
			formatsError.value = error instanceof Error ? error.message : String(error);
			console.error("Failed to load additional media formats:", error);
		})
		.finally(() => {
			formatsLoading.value = false;
		});
}

const flags = computed<InsightFlag[]>(() => {
	const availableCountries = availableCountryCodes.value;
	const playabilityText = combinedPlayabilityText.value;
	const videoNextText = videoNext.value ? JSON.stringify(videoNext.value) : "";
	const currentMembershipRestricted = video.value
		? /members?.only|membership|sponsor|ypcOffer/i.test(currentPlayabilityText.value)
		: null;
	const membershipRestricted =
		currentMembershipRestricted === true
			? true
			: verificationAvailable.value && anonymousVideo.value
				? /members?.only|membership|sponsor|ypcOffer/i.test(playabilityText)
				: null;
	const copyrightBlocked =
		video.value || anonymousVideo.value
			? /copyright|著作権|版权|版權|저작권|derechos de autor|droits d’auteur|urheberrecht/i.test(playabilityText)
			: null;
	const communityBlocked =
		video.value || anonymousVideo.value
			? /community guidelines?|violat(?:e[ds]?|ing)[^"]{0,80}guidelines?|社区准则|社群規範|コミュニティ ガイドライン|커뮤니티 가이드/i.test(
					playabilityText,
				)
			: null;
	const regionRestricted = availableCountries === null ? null : supportedRegionCount.value < allRegionCodes.value.length;
	if (music.value) {
		const flags: InsightFlag[] = [];
		if (regionRestricted !== null)
			flags.push({
				key: "global",
				active: !regionRestricted,
				danger: false,
				value: supportedRegionCount.value + "/" + allRegionCodes.value.length,
			});
		for (const [key, value] of Object.entries({
			family: microformat.value.familySafe,
			crawlable: microformat.value.unlisted,
			private: videoDetails.value.isPrivate,
		})) {
			if (typeof value === "boolean") flags.push({ key, active: value, danger: key !== "family" });
		}
		return flags;
	}
	const blocked =
		video.value && anonymousVideo.value && verificationAvailable.value && regionRestricted !== null
			? (playabilityStatus.value.status !== "OK" || anonymousPlayabilityStatus.value?.status !== "OK") &&
				!isAgeRestricted.value &&
				!membershipRestricted &&
				!regionRestricted &&
				!isLoginRestricted.value &&
				!copyrightBlocked &&
				!communityBlocked
			: null;

	return [
		{
			key: "global",
			active: regionRestricted === null ? null : !regionRestricted,
			danger: false,
			value: availableCountries === null ? undefined : `${supportedRegionCount.value}/${allRegionCodes.value.length}`,
			loading: availableCountries === null && verificationPending.value,
		},
		{
			key: "family",
			active: typeof microformat.value.isFamilySafe === "boolean" ? microformat.value.isFamilySafe : null,
			danger: false,
			loading: typeof microformat.value.isFamilySafe !== "boolean" && verificationPending.value,
		},
		{
			key: "comment",
			active:
				isKidsContent.value === true
					? false
					: videoNext.value
						? Boolean(commentCount.value) ||
							commentSection.value?.contents?.some(
								(item: Record<string, any>) =>
									item.commentsEntryPointHeaderRenderer || item.commentThreadRenderer || item.continuationItemRenderer,
							) ||
							false
						: null,
			danger: false,
			value: commentCount.value || undefined,
			loading: isKidsContent.value !== true && !videoNext.value && verificationPending.value,
		},
		{
			key: "premium",
			active: video.value ? premiumFormats.value.length > 0 : null,
			danger: false,
		},
		{
			key: "transcript",
			active: videoNext.value
				? engagementPanels.value.some((item) => item.engagementPanelSectionListRenderer?.panelIdentifier?.includes("transcript"))
				: null,
			danger: false,
			loading: !videoNext.value && verificationPending.value,
		},
		{
			key: "clip",
			active: videoNext.value
				? engagementPanels.value.some(
						(item) => item.engagementPanelSectionListRenderer?.panelIdentifier === "engagement-panel-clip-create",
					)
				: null,
			danger: false,
			loading: !videoNext.value && verificationPending.value,
		},
		{
			key: "storyboard",
			active: video.value ? Boolean(video.value.storyboards?.playerStoryboardSpecRenderer) : null,
			danger: false,
		},
		{
			key: "login",
			active: isLoginRestricted.value,
			danger: true,
			loading: verificationPending.value,
		},
		{
			key: "emergency",
			active: videoNext.value ? /"(?:emergency|crisis|selfHarm|suicide)[^"]*Renderer"\s*:/i.test(videoNextText) : null,
			danger: true,
			loading: !videoNext.value && verificationPending.value,
		},
		{ key: "copyright", active: copyrightBlocked, danger: true },
		{ key: "community", active: communityBlocked, danger: true },
		{
			key: "blocked",
			active: blocked,
			danger: true,
			loading: verificationPending.value,
		},
		{
			key: "r18",
			active: isAgeRestricted.value,
			danger: true,
			loading: currentAgeRestricted.value !== true && verificationPending.value,
		},
		{
			key: "crawlable",
			active:
				typeof microformat.value.isUnlisted === "boolean"
					? microformat.value.isUnlisted
					: typeof videoDetails.value.isCrawlable === "boolean"
						? !videoDetails.value.isCrawlable
						: null,
			danger: true,
		},
		{
			key: "private",
			active: typeof videoDetails.value.isPrivate === "boolean" ? videoDetails.value.isPrivate : null,
			danger: true,
		},
		{
			key: "membership",
			active: membershipRestricted,
			danger: true,
			loading: currentMembershipRestricted !== true && verificationPending.value,
		},
		{
			key: "kids",
			active: isKidsContent.value,
			danger: true,
		},
		{
			key: "embed",
			active: typeof playabilityStatus.value.playableInEmbed === "boolean" ? playabilityStatus.value.playableInEmbed : null,
			danger: false,
		},
		{
			key: "ads",
			active:
				video.value && playabilityStatus.value.status === "OK"
					? Boolean(video.value.adPlacements?.length || video.value.playerAds?.length)
					: null,
			danger: false,
		},
		{
			key: "shorts",
			active: typeof microformat.value.isShortsEligible === "boolean" ? microformat.value.isShortsEligible : null,
			danger: false,
		},
	];
});
</script>

<style scoped lang="scss">
#page-insights {
	display: flex;
	flex-direction: column;
	margin-top: 44px;
	height: calc(100vh - 44px);
	background: var(--settings-surface);
	color: var(--settings-text);
	font-size: 13px;
	svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linejoin: round;
		stroke-linecap: round;
		flex: none;
	}
	.empty {
		flex: 1;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 12px;
		color: var(--settings-muted);
		svg {
			width: 48px;
			height: 48px;
			color: var(--settings-accent-ink);
		}
		strong {
			font-size: 15px;
			color: var(--settings-text);
		}
	}
	.hero {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 14px 18px 8px;
		.cover {
			position: relative;
			width: 176px;
			aspect-ratio: 16/9;
			flex: none;
			background: var(--settings-bg);
			border-radius: 10px;
			overflow: hidden;
			img {
				display: block;
				width: 100%;
				height: 100%;
				position: absolute;
				object-fit: cover;
			}
			time {
				position: absolute;
				right: 6px;
				bottom: 6px;
				background: var(--settings-scrim);
				color: var(--settings-surface);
				padding: 2px 5px;
				border-radius: 4px;
				font-weight: 600;
				font-size: 11px;
				direction: ltr;
			}
		}
		.summary {
			min-width: 0;
			flex: 1;
			h2 {
				margin: 0;
				font-size: 17px;
				line-height: 1.32;
				display: -webkit-box;
				-webkit-line-clamp: 2;
				-webkit-box-orient: vertical;
				overflow: hidden;
				overflow-wrap: anywhere;
				user-select: text;
			}
			.channel,
			.metrics {
				display: flex;
				align-items: center;
				gap: 12px;
				color: var(--settings-muted);
				font-size: 12px;
			}
			.channel {
				margin-top: 6px;
				> * {
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
					user-select: text;
				}
				strong {
					color: var(--settings-text);
					font-size: 13px;
				}
			}
			.metrics {
				margin-top: 10px;
				gap: 20px;
				color: var(--settings-text);
				font-variant-numeric: tabular-nums;
				span {
					display: flex;
					align-items: center;
					gap: 5px;
					user-select: text;
				}
				svg {
					color: var(--settings-muted);
				}
			}
		}
	}
	nav {
		display: flex;
		flex: none;
		align-items: stretch;
		overflow-x: auto;
		border-bottom: 1px solid var(--settings-divider);
		padding: 0 10px;
		button {
			flex: auto;
			min-height: 40px;
			padding: 5px 8px;
			white-space: normal;
			overflow-wrap: anywhere;
			border: none;
			background: none;
			color: var(--settings-text);
			font: inherit;
			cursor: pointer;
			small {
				font-size: 11px;
				margin-inline-start: 3px;
				font-variant-numeric: tabular-nums;
			}
			&:hover {
				background: var(--settings-subtle);
			}
			&[aria-current] {
				color: var(--settings-highlight);
				box-shadow: inset 0 -3px var(--settings-accent);
				font-weight: 600;
			}
		}
	}
	.warning {
		background: var(--settings-warning-soft);
		color: var(--settings-warning);
		padding: 8px 16px;
		font-size: 12px;
	}
	.content {
		min-height: 0;
		flex: 1;
		overflow: auto;
		overscroll-behavior: contain;
	}
}
</style>
