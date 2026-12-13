import { sign } from "node:crypto";
import { readFile } from "node:fs/promises";
export const appId = "6788401713";
export const app = "/apps/" + appId;
export async function appleClient(credentials, apply = false) {
	const { issuer, keyId } = credentials;
	if (!/^[A-Z0-9]{10}$/.test(keyId) || !issuer) throw Error("Invalid team key");
	const key = credentials.key ?? (await readFile(".secret/AuthKey_" + keyId + ".p8"));
	const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
	return async function api(path, method = "GET", data) {
		if (method !== "GET" && !apply) throw Error("Read-only mode");
		const now = Math.floor(Date.now() / 1000);
		const token =
			encode({ alg: "ES256", kid: keyId, typ: "JWT" }) +
			"." +
			encode({ iss: issuer, iat: now - 5, exp: now + 600, aud: "appstoreconnect-v1" });
		const signature = sign("sha256", Buffer.from(token), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
		const response = await fetch("https://api.appstoreconnect.apple.com/v1" + path, {
			method,
			redirect: "error",
			signal: AbortSignal.timeout(45000),
			headers: { Authorization: "Bearer " + token + "." + signature, "Content-Type": "application/json" },
			body: data && JSON.stringify({ data }),
		});
		if (response.status === 204) return;
		const result = await response.json();
		if (!response.ok)
			throw Error(method + " " + path.split("?")[0] + " " + response.status + " " + result.errors?.map((e) => e.detail).join("; "));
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
