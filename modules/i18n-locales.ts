import { defineWxtModule } from "wxt/modules";
import fs from "fs";
import { getBranding } from "../build/branding";

export default defineWxtModule({
	setup(wxt) {
		wxt.hooks.hook("build:before", () => {
			const { isSafari } = getBranding(wxt.config);
			const fallbackLocale = JSON.parse(fs.readFileSync("src/assets/i18n/en-US.json", "utf-8"));
			// fs.rmSync("./public/_locales", { recursive: true, force: true });

			for (const file of fs.readdirSync("src/assets/i18n").filter((file) => file.endsWith(".json"))) {
				console.log(`Generating locale file: ${file}`);
				let name = file.replace(/\.json$/, "").replace("-", "_");

				if (!["pt_BR", "pt_PT", "zh_CN", "zh_TW"].includes(name)) {
					name = name.split("_")[0];
				}

				const dir = `./public/_locales/${name}`;
				const localeData = JSON.parse(fs.readFileSync(`src/assets/i18n/${file}`, "utf-8"));
				const memoryNotice = {
					...fallbackLocale.memoryNotice,
					...Object.fromEntries(
						Object.entries(localeData.memoryNotice ?? {}).filter(
							([, value]) => typeof value === "string" && value && !value.startsWith("__NEED_TRANSLATE__"),
						),
					),
				};

				const messagesJsonFile = `${dir}/messages.json`;
				const extName = isSafari
					? localeData.manifest.name_apple || localeData.manifest.name
					: wxt.config.browser === "edge"
						? localeData.manifest.name_edge || localeData.manifest.name
						: localeData.manifest.name;
				const extDescription = isSafari
					? localeData.manifest.description_apple || localeData.manifest.description
					: localeData.manifest.description;
				const messagesContent = JSON.stringify(
					{
						manifest_name: {
							message: extName,
						},
						manifest_description: {
							message: extDescription,
						},
						memory_notice_save_failed: {
							message: memoryNotice.saveFailed,
						},
						memory_notice_quota: {
							message: memoryNotice.quota,
						},
						reload_notice_chrome_api_offline: {
							message: localeData.reloadNotice.chromeApiOffline,
							placeholders: {
								app_name: {
									content: "$1",
								},
							},
						},
						music_speed: { message: localeData.player.playbackSpeed.title },
						music_gain: { message: localeData.player.volumeBooster.title },
						pitch_label: { message: localeData.player.playbackSpeed.followPitch },
						...Object.fromEntries(
							Object.entries(localeData.other.widgets.metronome)
								.filter(([key]) => key !== "description")
								.map(([key, message]) => [`metronome_${key}`, { message }]),
						),
						retry_translation: { message: localeData.other.experiments.retry },
						translate_lyrics: { message: localeData.translate.watch.checkbox.lyrics },
						filter_reveal: { message: localeData.other.filters.reveal },
						reload_notice_on_toggle: {
							message: localeData.reloadNotice.onToggle,
						},
						reload_notice_current_page: {
							message: localeData.reloadNotice.currentPage,
						},
						reload_notice_all_youtube_pages: {
							message: localeData.reloadNotice.allYouTubePages,
						},
					},
					null,
					2,
				);

				if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
				fs.writeFileSync(messagesJsonFile, messagesContent);
			}

			const dir = `./public/_locales/en`;
			const dir2 = `./public/_locales/en_US`;
			if (!fs.existsSync(dir2)) fs.mkdirSync(dir2, { recursive: true });
			fs.copyFileSync(`${dir}/messages.json`, `${dir2}/messages.json`);
		});
	},
});
