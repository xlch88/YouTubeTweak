import { sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
export const appId = "6788401713";
export const app = "/apps/" + appId;
export async function appleClient(credentials, apply = false, wait = delay) {
	const { issuer, keyId } = credentials;
	if (!/^[A-Z0-9]{10}$/.test(keyId) || !issuer) throw Error("Invalid team key");
	const key = credentials.key ?? (await readFile(".secret/AuthKey_" + keyId + ".p8"));
	const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
	async function request(path, method, data) {
		const now = Math.floor(Date.now() / 1000);
		const token =
			encode({ alg: "ES256", kid: keyId, typ: "JWT" }) +
			"." +
			encode({ iss: issuer, iat: now - 5, exp: now + 600, aud: "appstoreconnect-v1" });
		const signature = sign("sha256", Buffer.from(token), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
		const notary =
			(method === "POST" && path === "/notary/v2/submissions") ||
			(method === "GET" && /^\/notary\/v2\/submissions\/[a-f0-9-]{36}$/i.test(path));
		const origin = notary ? "https://appstoreconnect.apple.com" : "https://api.appstoreconnect.apple.com/v1";
		return fetch(origin + path, {
			method,
			redirect: "error",
			signal: AbortSignal.timeout(45000),
			headers: { Authorization: "Bearer " + token + "." + signature, "Content-Type": "application/json" },
			body: data && JSON.stringify(notary ? data : { data }),
		});
	}
	return async function api(path, method = "GET", data) {
		if (method !== "GET" && !apply) throw Error("Read-only mode");
		const label = method + " " + path.split("?")[0];
		let result;
		for (let attempt = 0; ; attempt++) {
			let response;
			try {
				response = await request(path, method, data);
				if (response.status === 204) return;
				if (response.ok) {
					result = await response.json();
					break;
				}
			} catch (error) {
				if (method !== "GET" || attempt >= 3 || !["TimeoutError", "TypeError"].includes(error.name)) throw error;
			}
			if (
				response &&
				!response.ok &&
				(method !== "GET" || attempt >= 3 || ![408, 429, 500, 502, 503, 504].includes(response.status))
			) {
				const body = await response.json().catch(() => null);
				throw Error(label + " " + response.status + " " + (body?.errors?.map((e) => e.detail).join("; ") || response.statusText));
			}
			const retry = response?.headers.get("retry-after");
			const requested = retry && (/^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now());
			const ms = Math.max(2000 * 2 ** attempt, requested || 0);
			if (!response?.bodyUsed) await response?.body?.cancel();
			if (ms > 120000) throw Error(label + " Retry-After exceeds 120 seconds, retry later");
			console.warn(label, response?.status ?? "network error", "retry", attempt + 1, "in", ms, "ms");
			await wait(ms);
		}
		if (result.links?.next) {
			const next = new URL(result.links.next);
			if (method !== "GET" || next.origin !== "https://api.appstoreconnect.apple.com" || next.pathname !== "/v1" + path.split("?")[0])
				throw Error("Unexpected next page");
			const page = await api(next.pathname.slice(3) + next.search);
			result.data.push(...page.data);
			if (page.included) result.included = [...(result.included ?? []), ...page.included];
		}
		return result;
	};
}
