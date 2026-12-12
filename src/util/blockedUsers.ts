export function parseBlockedUsers(value: string) {
	const accounts = new Map<string, string>();
	for (const line of value.split(/\r?\n/)) {
		const handle = line.trim();
		if (!/^@\S+$/.test(handle)) continue;
		const key = handle.normalize("NFC").toLowerCase();
		if (!accounts.has(key)) accounts.set(key, handle);
	}
	return accounts;
}
