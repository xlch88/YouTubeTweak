import config from "../config";

export type TextSegment = {
	leading: string;
	source: string;
	trailing: string;
};

export function getTargetLanguage() {
	const language = config.get("comment.targetLanguage");
	return language === "auto" ? window.yt?.config_?.HL || "zh_TW" : language;
}

export function isTargetLanguage(language: string | undefined, targetLanguage: string) {
	return language?.split(/[-_*]/)[0].toLowerCase() === targetLanguage.split(/[-_*]/)[0].toLowerCase();
}

export function shouldSkipAutoTranslation(language: string | undefined, targetLanguage: string) {
	return (
		isTargetLanguage(language, targetLanguage) ||
		config
			.get("comment.neverTranslateLanguages", [])
			.some((neverTranslateLanguage) => isTargetLanguage(language, neverTranslateLanguage))
	);
}

export function escapeTextForTranslate(text: string) {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/\r\n|\r|\n/g, "<br/>");
}

export function createTextSegment(text: string): TextSegment {
	if (text.trim() === "") return { leading: text, source: "", trailing: "" };

	const leading = text.match(/^\s*/)?.[0] ?? "";
	const trailing = text.match(/\s*$/)?.[0] ?? "";
	return {
		leading,
		source: text.slice(leading.length, text.length - trailing.length),
		trailing,
	};
}

export function decodeHtmlEntities(text: string) {
	return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#(\d+)|#x([\da-f]+));/gi, (entity, name, decimal, hexadecimal) => {
		if (decimal || hexadecimal) {
			const codePoint = Number.parseInt(decimal || hexadecimal, decimal ? 10 : 16);
			return codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff) ? String.fromCodePoint(codePoint) : entity;
		}

		switch (name.toLowerCase()) {
			case "amp":
				return "&";
			case "lt":
				return "<";
			case "gt":
				return ">";
			case "quot":
				return '"';
			case "apos":
				return "'";
			case "nbsp":
				return "\u00a0";
			default:
				return entity;
		}
	});
}

export function translatedHtmlToText(html: string, lineBreak = "\n") {
	return decodeHtmlEntities(html.replace(/<br\s*\/?>/gi, lineBreak).replace(/<[^>]+>/g, ""));
}

export function getImageSrc(image: HTMLImageElement | undefined) {
	return (
		image?.currentSrc ||
		image?.src ||
		image?.getAttribute("src") ||
		image?.getAttribute("data-src") ||
		image?.getAttribute("data-thumb") ||
		""
	);
}

export function getImageSrcset(image: HTMLImageElement | undefined) {
	return image?.srcset || image?.getAttribute("srcset") || image?.getAttribute("data-srcset") || "";
}

type GoogleTranslateQueueItem = {
	signal?: AbortSignal;
	texts: string[];
	resolve: (result: [string[], string[]]) => void;
	reject: (reason?: unknown) => void;
};

const GOOGLE_TRANSLATE_MAX_TEXT_LENGTH = 30000;
const googleTranslateQueue = new Map<string, GoogleTranslateQueueItem[]>();
const googleTranslateTextEncoder = new TextEncoder();

export async function googleTranslate(
	text: string | string[],
	srcLang: string,
	targetLang: string,
	queue = true,
	signal?: AbortSignal,
): Promise<[string[], string[]]> {
	if (signal?.aborted) return [[], []];
	const texts = typeof text === "string" ? [text] : [...text];
	if (queue) {
		return new Promise<[string[], string[]]>((resolve, reject) => {
			const key = JSON.stringify([srcLang, targetLang]);
			const queued = googleTranslateQueue.get(key);
			if (queued) {
				queued.push({ texts, resolve, reject, signal });
				return;
			}

			const pending: GoogleTranslateQueueItem[] = [{ texts, resolve, reject, signal }];
			googleTranslateQueue.set(key, pending);
			setTimeout(async () => {
				googleTranslateQueue.delete(key);
				const items = pending.filter((item) => {
					if (!item.signal?.aborted) return true;
					item.resolve([[], []]);
					return false;
				});
				if (!items.length) return;
				// Manual and automatic requests can share a batch. Only abort a whole batch for a common owner.
				const owner = items.every((item) => item.signal === items[0].signal) ? items[0].signal : undefined;
				try {
					const batches: string[][] = [];
					let batch: string[] = [];
					let batchTextLength = 0;
					items
						.flatMap((item) => item.texts)
						.forEach((text) => {
							const textLength = googleTranslateTextEncoder.encode(text).length;
							if (textLength > GOOGLE_TRANSLATE_MAX_TEXT_LENGTH) {
								throw new Error(`Single translate item exceeds text length limit: ${textLength}`);
							}
							if (batch.length > 0 && batchTextLength + textLength > GOOGLE_TRANSLATE_MAX_TEXT_LENGTH) {
								batches.push(batch);
								batch = [];
								batchTextLength = 0;
							}
							batch.push(text);
							batchTextLength += textLength;
						});
					if (batch.length > 0) batches.push(batch);

					const results = await Promise.all(batches.map((texts) => googleTranslate(texts, srcLang, targetLang, false, owner)));
					const translations = results.flatMap(([batchTranslations]) => batchTranslations);
					const detectedLanguages = results.flatMap(([, batchDetectedLanguages]) => batchDetectedLanguages);
					let offset = 0;
					items.forEach((item) => {
						const end = offset + item.texts.length;
						item.resolve([translations.slice(offset, end), detectedLanguages.slice(offset, end)]);
						offset = end;
					});
				} catch (error) {
					items.forEach((item) => item.reject(error));
				}
			}, 500);
		});
	}

	const response = await fetch("https://translate-pa.googleapis.com/v1/translateHtml", {
		headers: {
			"content-type": "application/json+protobuf",
			"x-goog-api-key": "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520",
		},
		body: JSON.stringify([[texts, srcLang, targetLang], "te_lib"]),
		method: "POST",
		signal,
	});
	const data = await response.json();
	if (typeof data?.[0] === "number") throw new Error(`Translation API error (${data[0]}): ${data[1]}`);
	if (!Array.isArray(data?.[0])) throw new Error("Invalid translation response");

	return [data[0], Array.isArray(data[1]) ? data[1] : []];
}

export async function translateLyricLines(lines: string[], target: string, signal?: AbortSignal) {
	const unique = [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
	const [translations, languages] = await googleTranslate(unique.map(escapeTextForTranslate), "auto", target, true, signal);
	if (translations.length !== unique.length) throw new Error("Incomplete lyrics translation");
	const byLine = new Map(unique.map((line, i) => [line, translatedHtmlToText(translations[i]).trim()]));
	return { byLine, languages };
}
