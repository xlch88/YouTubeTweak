const musicCategories = new Set([
	"music",
	"música",
	"musica",
	"musique",
	"musik",
	"müzik",
	"muzik",
	"музыка",
	"музика",
	"موسيقى",
	"موسیقی",
	"संगीत",
	"সঙ্গীত",
	"இசை",
	"సంగీతం",
	"เพลง",
	"âm nhạc",
	"音楽",
	"음악",
	"音乐",
	"音樂",
]);

export function isMusicVideo(videoId: string, ...responses: (Record<string, any> | null | undefined)[]) {
	for (const response of responses) {
		if (!videoId || response?.videoDetails?.videoId !== videoId) continue;
		const category = String(response?.microformat?.playerMicroformatRenderer?.category ?? "").trim();
		if (category) return musicCategories.has(category.toLowerCase());
	}
	// Metadata can arrive after the player switches videos.
	return undefined;
}
