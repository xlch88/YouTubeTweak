import { branding } from "@/entrypoints/popup/util/popup";
import { formatAss, formatSubtitles, parseCues, type SubtitleRequest } from "@/util/subtitleExport";

const lines: Record<string, string[]> = {
	en: ["A summer by the sea.", "Next stop, the coast.", "A train whistles in the distance."],
	"zh-Hans": ["海边的夏天。", "下一站，是海边。", "远处传来了列车的声音。"],
	ja: ["海辺の夏。", "次は、海辺の駅。", "遠くで列車の音が聞こえる。"],
};

export const formats = [
	{ itag: 315, mimeType: 'video/webm; codecs="vp9"', qualityLabel: "2160p60", width: 3840, height: 2160, fps: 60, bitrate: 18400000 },
	{ itag: 137, mimeType: 'video/mp4; codecs="avc1.640028"', qualityLabel: "1080p", width: 1920, height: 1080, fps: 30, bitrate: 4200000 },
	{ itag: 247, mimeType: 'video/webm; codecs="vp9"', qualityLabel: "720p", width: 1280, height: 720, fps: 30, bitrate: 1600000 },
	{
		itag: 251,
		mimeType: 'audio/webm; codecs="opus"',
		audioSampleRate: "48000",
		audioChannels: 2,
		bitrate: 140000,
		audioTrack: { id: "en.1", displayName: "English", audioIsDefault: true },
	},
	{
		itag: 140,
		mimeType: 'audio/mp4; codecs="mp4a.40.2"',
		audioSampleRate: "44100",
		audioChannels: 2,
		bitrate: 129000,
		audioTrack: { id: "en.1", displayName: "English", audioIsDefault: true },
	},
];

export const sample = {
	playback: { codecs: "vp9 (315) / opus (251)", volume: "80%" },
	video: {
		videoDetails: {
			videoId: "demoVideo01",
			title: branding.displayName + " · Demo",
			author: branding.displayName,
			lengthSeconds: "12",
			viewCount: "12345",
			thumbnail: { thumbnails: [{ url: branding.logo }] },
			keywords: ["Demo", "4K", "60 FPS"],
		},
		microformat: {
			playerMicroformatRenderer: { publishDate: "2026-01-01", likeCount: 512, availableCountries: ["US", "JP", "TW", "DE", "GB"] },
		},
		playabilityStatus: { status: "OK" },
		streamingData: { adaptiveFormats: formats },
		captions: {
			playerCaptionsTracklistRenderer: {
				captionTracks: [{ languageCode: "en", vssId: ".en", isTranslatable: true, name: { simpleText: "English" } }],
				audioTracks: [{ audioTrackId: "en.1", captionTrackIndices: [0] }],
				translationLanguages: [
					{ languageCode: "zh-Hans", languageName: { simpleText: "简体中文" } },
					{ languageCode: "ja", languageName: { simpleText: "日本語" } },
				],
			},
		},
	},
};

export function subtitles({ mode, format, target }: SubtitleRequest) {
	const track = (language: string) => ({
		events: lines[language].map((utf8, i) => ({ tStartMs: i * 4000, dDurationMs: 4000, segs: [{ utf8 }] })),
	});
	const source = track(mode === "translationOnly" ? target : "en");
	if (format === "json3") return { text: JSON.stringify(source) };
	if (format === "ass") return { text: formatAss(source, false) };
	return { text: formatSubtitles(format, parseCues(source, false), mode === "bilingual" ? parseCues(track(target), false) : []) };
}
