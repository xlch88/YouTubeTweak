import crypto from "node:crypto";
import fs from "node:fs";

interface ServiceAccountJson {
	client_email: string;
	private_key: string;
	token_uri?: string;
}

function base64url(input: string | Buffer): string {
	return Buffer.from(input).toString("base64url");
}

export async function chromeClient(config?: { publisherId?: string; extensionId?: string; serviceAccountFile?: string }) {
	const publisherId = process.env.CHROME_PUBLISHER_ID || config?.publisherId;
	const extensionId = process.env.CHROME_EXTENSION_ID || config?.extensionId || "malfbchbmmlhkjjbepjodfkmnbngckoi";
	const saInput = process.env.CHROME_SERVICE_ACCOUNT_JSON || config?.serviceAccountFile;

	if (!publisherId || !saInput) {
		throw new Error("Missing Chrome credentials (publisherId / serviceAccountFile or CHROME_* env vars)");
	}

	const sa = (saInput.trim().startsWith("{") ? JSON.parse(saInput) : JSON.parse(fs.readFileSync(saInput, "utf8"))) as ServiceAccountJson;
	if (!sa.client_email || !sa.private_key) {
		throw new Error("Invalid Google Service Account JSON: missing client_email or private_key");
	}

	const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
	const now = Math.floor(Date.now() / 1000);
	const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(
		JSON.stringify({
			iss: sa.client_email,
			scope: "https://www.googleapis.com/auth/chromewebstore",
			aud: tokenUri,
			iat: now,
			exp: now + 3600,
		}),
	)}`;
	const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url");

	const tokenRes = await fetch(tokenUri, {
		method: "POST",
		redirect: "error",
		signal: AbortSignal.timeout(20000),
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: `${unsigned}.${signature}`,
		}),
	});
	if (!tokenRes.ok) throw Error("Chrome OAuth failed: " + tokenRes.status);
	const { access_token: accessToken } = (await tokenRes.json()) as { access_token?: string };
	if (!accessToken) throw Error("Missing Chrome access token");
	const itemBase = `publishers/${publisherId}/items/${extensionId}`;
	const statusUrl = `https://chromewebstore.googleapis.com/v2/${itemBase}:fetchStatus`;
	const fetchStatus = async () => {
		const res = await fetch(statusUrl, {
			redirect: "error",
			signal: AbortSignal.timeout(20000),
			headers: { Authorization: `Bearer ${accessToken}` },
		});
		if (!res.ok) throw Error("Chrome fetchStatus failed: " + res.status);
		return (await res.json()) as Record<string, unknown>;
	};
	return { itemBase, accessToken, fetchStatus };
}
