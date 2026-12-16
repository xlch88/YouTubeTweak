import "wxt/browser";
import type { MetronomeLabels } from "../inject/types";

declare module "wxt/browser" {
	interface WxtI18n {
		getMessage(
			messageName:
				| "filter_reveal"
				| "retry_translation"
				| "translate_lyrics"
				| "music_speed"
				| "music_gain"
				| "pitch_label"
				| `metronome_${keyof MetronomeLabels}`
				| "memory_notice_save_failed"
				| "memory_notice_quota"
				| "reload_notice_chrome_api_offline"
				| "reload_notice_on_toggle"
				| "reload_notice_current_page"
				| "reload_notice_all_youtube_pages",
			substitutions?: string | string[],
		): string;
	}
}
