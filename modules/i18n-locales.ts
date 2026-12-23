import { extensionMessages, injectMessages } from "../build/injectMessages";
import { defineWxtModule } from "wxt/modules";
import fs from "fs";
import { getBranding } from "../build/branding";

export default defineWxtModule({
	setup(wxt) {
		wxt.hooks.hook("build:before", () => {
			const { isSafari } = getBranding(wxt.config);
			const shortTitle = wxt.config.browser === "edge" || wxt.config.browser === "firefox";
			const english = JSON.parse(fs.readFileSync("src/assets/i18n/en-US.json", "utf-8"));
			const fallback = injectMessages(english);

			for (const file of fs.readdirSync("src/assets/i18n").filter((file) => file.endsWith(".json"))) {
				console.log(`Generating locale file: ${file}`);
				let name = file.replace(/\.json$/, "").replace("-", "_");

				if (!["pt_BR", "pt_PT", "zh_CN", "zh_TW"].includes(name)) {
					name = name.split("_")[0];
				}

				const dir = `./public/_locales/${name}`;
				const localeData = JSON.parse(fs.readFileSync(`src/assets/i18n/${file}`, "utf-8"));
				const manifest = localeData.manifest ?? english.manifest;

				const messagesJsonFile = `${dir}/messages.json`;
				const extName = isSafari
					? manifest.name_apple || manifest.name || english.manifest.name_apple
					: shortTitle
						? manifest.name_short || manifest.name || english.manifest.name_short
						: manifest.name || english.manifest.name;
				const extDescription = isSafari
					? manifest.description_apple || manifest.description || english.manifest.description_apple
					: manifest.description || english.manifest.description;
				const messagesContent = JSON.stringify(
					{
						manifest_name: {
							message: extName,
						},
						manifest_description: {
							message: extDescription,
						},
						...extensionMessages(localeData, fallback),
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
