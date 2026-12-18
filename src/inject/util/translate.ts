import config from "../config";

export type TextSegment = {
	leading: string;
	source: string;
	trailing: string;
};

export function getTargetLanguage(): string {
	const language = config.get("comment.targetLanguage");
	if (language !== "auto") return language;
	const page = window as Window & { ytcfg?: { get(key: string): string | undefined } };
	return page.yt?.config_?.HL || page.ytcfg?.get?.("HL") || globalThis.document?.documentElement?.lang || config.uiLanguage || globalThis.navigator?.language || "en";
}

export function subtitleTargetLanguage() {
	const target = config.get("player.settings.subtitleTarget");
	return (target === "global" ? getTargetLanguage() : target).replaceAll("_", "-");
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
// Only identical outstanding requests with the same cancellation owner may share work.
const pendingTranslations = new Map<AbortSignal | undefined, Map<string, Promise<[string[], string[]]>>>();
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
					const [translations, detectedLanguages] = await googleTranslate(
						items.flatMap((item) => item.texts),
						srcLang,
						targetLang,
						false,
						owner,
					);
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

	// Immediate callers (comments) and queued callers share the same UTF-8 budget.
	// Keep the original positions so duplicates and missing detections cannot shift later results.
	const positions = new Map<string, number[]>();
	const batches: string[][] = [];
	let bytes = 0;
	for (const [index, source] of texts.entries()) {
		const existing = positions.get(source);
		if (existing) {
			existing.push(index);
			continue;
		}
		const size = googleTranslateTextEncoder.encode(source).length;
		// Leave an oversized segment untranslated without dropping unrelated comments or captions.
		if (size > GOOGLE_TRANSLATE_MAX_TEXT_LENGTH) continue;
		if (!batches.length || bytes + size > GOOGLE_TRANSLATE_MAX_TEXT_LENGTH) {
			batches.push([]);
			bytes = 0;
		}
		batches[batches.length - 1].push(source);
		positions.set(source, [index]);
		bytes += size;
	}

	const translations: string[] = [];
	const languages: string[] = [];
	const outcomes = await Promise.allSettled(
		batches.map(async (batch) => {
			const key = JSON.stringify([srcLang, targetLang, batch]);
			let pending = pendingTranslations.get(signal);
			if (!pending) {
				pending = new Map();
				pendingTranslations.set(signal, pending);
			}
			let request = pending.get(key);
			if (!request) {
				request = requestTranslations(batch, srcLang, targetLang, signal).finally(() => {
					pending.delete(key);
					if (!pending.size) pendingTranslations.delete(signal);
				});
				pending.set(key, request);
			}
			const [results, detected] = await request;
			for (const [i, source] of batch.entries()) {
				for (const index of positions.get(source)!) {
					if (typeof results[i] === "string") translations[index] = results[i];
					if (detected[i]) languages[index] = detected[i];
				}
			}
		}),
	);
	signal?.throwIfAborted();
	if (outcomes[0]?.status === "rejected" && outcomes.every((r) => r.status === "rejected")) throw outcomes[0].reason;
	return [translations, languages];
}

async function requestTranslations(
	texts: string[],
	srcLang: string,
	targetLang: string,
	signal?: AbortSignal,
): Promise<[string[], string[]]> {
	const timeout = AbortSignal.timeout(30000);
	const response = await fetch("https://translate-pa.googleapis.com/v1/translateHtml", {
		headers: {
			"content-type": "application/json+protobuf",
			"x-goog-api-key": "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520",
		},
		body: JSON.stringify([[texts, srcLang, targetLang], "te_lib"]),
		method: "POST",
		signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : (signal ?? timeout),
	});
	if (response.ok === false) throw new Error("Translation HTTP " + response.status);
	const data = await response.json();
	if (typeof data?.[0] === "number") throw new Error(`Translation API error (${data[0]}): ${data[1]}`);
	if (!Array.isArray(data?.[0])) throw new Error("Invalid translation response");

	return [data[0], Array.isArray(data[1]) ? data[1] : []];
}

export async function translateLyricLines(lines: string[], target: string, signal?: AbortSignal) {
	const unique = [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
	const [translations, languages] = await googleTranslate(unique.map(escapeTextForTranslate), "auto", target, true, signal);
	if (unique.length && !translations.some((t) => typeof t === "string")) throw new Error("Incomplete lyrics translation");
	const byLine = new Map(unique.map((line, i) => [line, translatedHtmlToText(translations[i] ?? "").trim()]));
	return { byLine, languages };
}
