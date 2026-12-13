import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
export async function storeDescription(root, locale) {
	const description = (await readFile(resolve(root, "descriptions", locale + ".txt"), "utf8")).trim();
	if (
		description.length < 250 ||
		description.length > 4000 ||
		/\b(?:MIT|GPL-3)\b/.test(description) ||
		!description.includes("https://github.com/xlch88/YouTubeTweak") ||
		/NEED_TRANSLATE|\uFFFD|\bundefined\b/.test(description)
	)
		throw Error("Invalid description " + locale);
	return description;
}
