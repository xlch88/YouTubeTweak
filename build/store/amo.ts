import { createHmac, randomUUID } from "node:crypto";

export function amoClient(config?: { extensionId?: string; jwtIssuer?: string; jwtSecret?: string }) {
	const extensionId = process.env.FIREFOX_EXTENSION_ID || config?.extensionId || "youtubetweak@dark495.me";
	const issuer = process.env.FIREFOX_JWT_ISSUER || config?.jwtIssuer;
	const secret = process.env.FIREFOX_JWT_SECRET || config?.jwtSecret;
	if (!issuer || !secret) throw Error("Missing Firefox AMO credentials (jwtIssuer / jwtSecret or FIREFOX_* env vars)");
	const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
	return {
		extensionId,
		async request(path: string, init: RequestInit = {}) {
			const now = Math.floor(Date.now() / 1000);
			const payload = { iss: issuer, jti: randomUUID(), iat: now, exp: now + 120 };
			const unsigned = header + "." + Buffer.from(JSON.stringify(payload)).toString("base64url");
			const signature = createHmac("sha256", secret).update(unsigned).digest("base64url");
			const headers = new Headers(init.headers);
			headers.set("Authorization", "JWT " + unsigned + "." + signature);
			return fetch("https://addons.mozilla.org/api/v5/" + path, { ...init, headers, redirect: "error" });
		},
		async listedVersions() {
			const response = await this.request(
				`addons/addon/${encodeURIComponent(extensionId)}/versions/?filter=all_without_unlisted&page_size=50`,
				{ signal: AbortSignal.timeout(20000) },
			);
			if (!response.ok) throw Error("AMO version lookup failed: " + response.status);
			const { results } = (await response.json()) as {
				results: { version: string; channel: string; is_disabled: boolean; file: { status: string } }[];
			};
			return results;
		},
	};
}
