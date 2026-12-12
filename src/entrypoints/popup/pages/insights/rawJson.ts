export const RAW_PREVIEW_LIMIT = 500_000;

export function previewJson(data: object) {
	// Stop early on large responses without allocating the whole formatted string.
	// Count only keys, string contents and indentation, then check the exact length.
	let remaining = RAW_PREVIEW_LIMIT;
	function fits(value: unknown, indent: number): boolean {
		if (typeof value === "string") remaining -= value.length;
		else if (Array.isArray(value)) {
			remaining -= value.length * indent;
			return remaining >= 0 && value.every((item) => fits(item, indent + 2));
		} else if (value && typeof value === "object") {
			for (const key in value) {
				remaining -= key.length + indent;
				if (remaining < 0 || !fits((value as Record<string, unknown>)[key], indent + 2)) return false;
			}
		}
		return remaining >= 0;
	}
	if (!fits(data, 2)) return "";
	const text = JSON.stringify(data, null, 2);
	return text.length <= RAW_PREVIEW_LIMIT ? text : "";
}
