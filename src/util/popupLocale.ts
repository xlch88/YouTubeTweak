// The popup already ships English. Other locales use its leaf order, even when
// translators rearrange keys. Zero repeats English, null leaves a fallback hole.
type PackedLocale = (string | 0 | null)[];

export function popupMessages({ manifest, inject, reloadNotice, ...messages }: Record<string, unknown>) {
	return messages;
}

export function packLocale(english: object, messages: object) {
	const values: PackedLocale = [];
	function visit(template: object, translated: unknown) {
		for (const [key, base] of Object.entries(template)) {
			const value = translated && typeof translated === "object" ? Reflect.get(translated, key) : undefined;
			if (typeof base === "object") visit(base, value);
			else if (typeof value !== "string" || value.startsWith("__NEED_TRANSLATE__")) values.push(null);
			else values.push(value === base ? 0 : value);
		}
	}
	visit(english, messages);
	return values;
}

export function unpackLocale<T extends object>(english: T, values: PackedLocale): T {
	let index = 0;
	function restore(template: object) {
		const result: Record<string, any> = Array.isArray(template) ? [] : {};
		for (const [key, base] of Object.entries(template)) {
			if (typeof base === "object") result[key] = restore(base);
			else {
				const value = values[index++];
				if (value !== null) result[key] = value === 0 ? base : value;
			}
		}
		return result;
	}
	const messages = restore(english);
	if (index !== values.length) throw new Error("Unexpected popup translation count");
	return messages as T;
}
