import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import privacy from "./privacy.json" with { type: "json" };

export async function storeDescription(root, locale, { apple = false } = {}) {
	if (!Object.hasOwn(privacy, locale)) throw Error("Missing store privacy text for " + locale);
	let description = (await readFile(resolve(root, "descriptions", locale + ".txt"), "utf8")).replaceAll("\r\n", "\n").trim();
	if (apple) {
		description = description.replace(/^[\p{Extended_Pictographic}\ufe0f]+[ \t]*/gmu, "").trim();
		if (!description || /youtube/i.test(description)) throw Error("Invalid Apple description " + locale);
	} else if (
		description.length < 250 ||
		/\b(?:MIT|GPL-3)\b/.test(description) ||
		!description.includes("https://github.com/xlch88/YouTubeTweak")
	)
		throw Error("Invalid description " + locale);

	const { heading, processing, statistics, ip, appleSite } = privacy[locale];
	let section = [heading, processing, statistics, ip].join("\n\n");
	if (apple)
		section = section
			.replaceAll("YouTube Tweak", "YouTweak")
			.replace(/^(zh|ja)-/.test(locale) ? / ?YouTube ?/g : /YouTube/g, appleSite);
	if (!apple) {
		if (description.endsWith("\n\n" + section)) description = description.slice(0, -section.length - 2);
		section = "🔒 " + section;
	}
	if (!description.endsWith(section)) description += "\n\n" + section;
	if (description.length > 4000)
		throw Error(`Description including privacy exceeds 4000 characters for ${locale} (${description.length})`);
	if (/NEED_TRANSLATE|\uFFFD|\bundefined\b/.test(description)) throw Error("Invalid description " + locale);
	return description;
}
