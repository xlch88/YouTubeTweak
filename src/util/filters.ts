export const filterTypes = ["author", "comment", "channel", "title"] as const;
export type FilterRule = { type: (typeof filterTypes)[number]; value: string; enabled: boolean };

export function normalizeFilters(items: unknown, legacy = "") {
	const rules: FilterRule[] = [];
	const seen = new Set<string>();
	function add({ type, value, enabled }: FilterRule) {
		value = value.trim().normalize("NFC");
		if (!value || /[\r\n]/.test(value)) return;
		if ((type === "author" || (type === "channel" && value.startsWith("@"))) && !/^@\S+$/.test(value)) return;
		const key = type + ":" + value.toLowerCase();
		if (seen.has(key)) return;
		seen.add(key);
		rules.push({ type, value, enabled });
	}
	if (Array.isArray(items)) {
		for (const item of items) {
			if (filterTypes.includes(item?.type) && typeof item.value === "string" && typeof item.enabled === "boolean") add(item);
		}
	}
	for (const value of legacy.split(/\r?\n/)) add({ type: "author", value, enabled: true });
	return rules;
}

export function compileFilters(rules: FilterRule[]) {
	const filters = { author: new Set<string>(), channel: new Set<string>(), comment: [] as string[], title: [] as string[] };
	for (const { type, value, enabled } of rules) {
		if (!enabled) continue;
		if (type === "author" || type === "channel") filters[type].add(value.toLowerCase());
		else filters[type].push(value.toLowerCase());
	}
	return filters;
}
