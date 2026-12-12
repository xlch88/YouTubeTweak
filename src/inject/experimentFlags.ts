export type ExperimentFlags = Record<string, boolean>;

export function anonymousFlags(html: string) {
	// Read the bootstrap JSON without running any scripts from the response.
	for (const match of html.matchAll(/ytcfg\.set\(\s*(\{[\s\S]*?\})\s*\)\s*;/g)) {
		if (!match[1].includes('"EXPERIMENT_FLAGS"')) continue;
		try {
			const config = JSON.parse(match[1]);
			if (config.LOGGED_IN !== false) continue;
			const flags = experimentFlags(config);
			if (Object.keys(flags).some((key) => key.startsWith("web:"))) return flags;
		} catch {
			// Other calls may contain JavaScript expressions instead of JSON.
		}
	}
	throw new Error("Missing anonymous YouTube configuration");
}

export function readOverrides(value: unknown): ExperimentFlags {
	if (!value || typeof value !== "object" || Array.isArray(value)) return {};
	return Object.fromEntries(
		Object.entries(value).filter(([key, flag]) => /^(web|player|client):[\w.-]+$/.test(key) && typeof flag === "boolean"),
	);
}

// Inspect only boolean values YouTube supplied. Never insert a retired flag or coerce a parameter.
export function experimentFlags(data: Record<string, unknown>, overrides: ExperimentFlags = {}) {
	const flags: ExperimentFlags = {};
	const web = data.EXPERIMENT_FLAGS;
	if (web && typeof web === "object") {
		for (const [name, value] of Object.entries(web)) {
			if (typeof value !== "boolean") continue;
			const key = "web:" + name;
			flags[key] = value;
			if (typeof overrides[key] === "boolean" && overrides[key] !== value) Reflect.set(web, name, overrides[key]);
		}
	}

	const contexts = data.WEB_PLAYER_CONTEXT_CONFIGS;
	if (contexts && typeof contexts === "object") {
		// Several player contexts share the same serialized settings. Preserve unrelated bytes exactly.
		for (const [field, prefix] of [
			["serializedExperimentFlags", "player:"],
			["serializedClientExperimentFlags", "client:"],
		]) {
			const cache = new Map<string, string>();
			for (const context of Object.values(contexts)) {
				const raw = context?.[field];
				if (typeof raw !== "string") continue;
				let result = cache.get(raw);
				if (result === undefined) {
					result = raw.replace(/(^|&)([\w.-]+)=(true|false)(?=&|$)/g, (entry, separator, name, value) => {
						const key = prefix + name;
						flags[key] = value === "true";
						return typeof overrides[key] === "boolean" ? separator + name + "=" + overrides[key] : entry;
					});
					cache.set(raw, result);
				}
				if (result !== raw) Reflect.set(context, field, result);
			}
		}
	}
	return flags;
}
