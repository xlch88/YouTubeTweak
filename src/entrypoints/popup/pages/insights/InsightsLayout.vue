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
					<VideoThumbnail v-else-if="demo" scene="title" />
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
			<div v-else-if="disconnected && !video" class="warning" role="alert">
				{{ $t("insights.label.dashboard.disconnected") }}
				<button type="button" :disabled="opening" @click="reopenVideo">{{ $t("insights.label.dashboard.reopen") }}</button>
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
import { useInsightsData } from "./useInsightsData";
import {
	YOUTUBE_REGION_CODES,
	FALLBACK_REGION_NAMES,
	textOf,
	codecName,
	isHdrFormat,
	hasAgeRestriction,
	formatSize,
	formatMetric,
	formatDetails,
} from "./insightsMetadata";
import { usePanel, useScrollPosition } from "../../util/navigation";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import type { MediaListItem, MediaSection, InsightFlag } from "./types";
import VideoThumbnail from "../../components/VideoThumbnail.vue";
import LyricsPanel from "./LyricsPanel.vue";
import MediaPanel from "./MediaPanel.vue";
import SubtitlesPanel from "./SubtitlesPanel.vue";

import LanguageVersionsPanel from "./LanguageVersionsPanel.vue";
import RegionsPanel from "./RegionsPanel.vue";
import RestrictionsPanel from "./RestrictionsPanel.vue";
import RawDataPanel from "./RawDataPanel.vue";

const demo = import.meta.env.MODE === "demo";
const { t } = useI18n();
const {
	music,
	insightsData,
	videoPreview,
	loadFailed,
	disconnected,
	opening,
	reopenVideo,
	tabResolved,
	isWatchPage,
	verificationState,
	activeTabId,
	activeVideoId,
	videoChanged,
	readingCaptions,
	video,
	captionsData,
	captionTracks,
	formatsRequested,
	formatsLoading,
	formatsError,
	extraFormats,
	requestSubtitles,
	requestFormats,
} = useInsightsData();
const languageVersionCount = ref(0);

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
	height: calc(var(--settings-height) - 44px);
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
			img,
			svg {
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
		button {
			margin-inline-start: 6px;
			color: inherit;
			text-decoration: underline;
			cursor: pointer;
		}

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
