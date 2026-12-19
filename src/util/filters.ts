export const filterTypes = ["author", "comment", "channel", "title"] as const;
export type FilterRule = {
	type: (typeof filterTypes)[number];
	value: string;
	enabled: boolean;
	silent?: boolean;
	label?: string;
	handle?: string;
};

export function normalizeFilters(items: unknown, legacy = "") {
	const rules: FilterRule[] = [];
	const seen = new Set<string>();
	function add({ type, value, enabled, silent, label, handle }: FilterRule) {
		value = value.trim().normalize("NFC");
		if (!value || /[\r\n]/.test(value)) return;
		if ((type === "author" || (type === "channel" && value.startsWith("@"))) && !/^@\S+$/.test(value)) return;
		const key = type + ":" + (type === "channel" && /^UC[\w-]{22}$/.test(value) ? value : value.toLowerCase());
		if (seen.has(key)) return;
		seen.add(key);
		const rule: FilterRule = { type, value, enabled };
		if (type === "author" && silent === true) rule.silent = true;
		if (type === "channel" && /^UC[\w-]{22}$/.test(value)) {
			if (typeof label === "string" && label.trim()) rule.label = label.trim().slice(0, 150);
			if (typeof handle === "string" && /^@\S+$/.test(handle)) rule.handle = handle.toLowerCase();
		}
		rules.push(rule);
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
	const filters = {
		author: new Set<string>(),
		silent: new Set<string>(),
		channel: new Set<string>(),
		comment: [] as string[],
		title: [] as string[],
	};
	for (const { type, value, enabled, silent, handle } of rules) {
		if (!enabled) continue;
		if (type === "author" || type === "channel") {
			filters[type].add(type === "channel" && /^UC[\w-]{22}$/.test(value) ? value : value.toLowerCase());
			if (type === "author" && silent) filters.silent.add(value.toLowerCase());
			if (type === "channel" && handle) filters.channel.add(handle);
		} else filters[type].push(value.toLowerCase());
	}
	return filters;
}
