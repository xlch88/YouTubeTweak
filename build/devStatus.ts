import { readFileSync, existsSync } from "node:fs";
import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";
import { networkInterfaces } from "node:os";
import { matchesServer, type DevServerInfo } from "./devProtocol";

// Probe the actual local listener. The public HTTPS hostname may resolve differently on a test device.
export async function runningChrome() {
	try {
		const server: DevServerInfo & { address: string } = JSON.parse(readFileSync(".output/chrome-dev.json", "utf8"));
		if (server.project !== "youtweak" || server.browser !== "chrome" || !Number.isInteger(server.pid) || server.pid < 1) return;
		process.kill(server.pid, 0);
		const url = new URL(server.origin);
		const secure = url.protocol === "https:";
		if (
			(!secure && url.protocol !== "http:") ||
			url.origin !== server.origin ||
			Number(url.port || (secure ? 443 : 80)) !== server.port
		)
			return;
		const address = server.address === "0.0.0.0" ? "127.0.0.1" : server.address === "::" ? "::1" : server.address;
		if (!Object.values(networkInterfaces()).some((list) => list?.some((entry) => entry.address === address))) return;
		const cert = (process.env.LOCAL_DEV_CERT_BASE || "build/local-dev.yttweak.com") + ".pem";
		const status = await new Promise<DevServerInfo>((resolve, reject) => {
			const request = (secure ? httpsGet : httpGet)(
				{
					hostname: address,
					port: server.port,
					path: "/__youtweak_ready",
					headers: { Host: url.host },
					signal: AbortSignal.timeout(1800),
					...(secure && existsSync(cert) && { ca: readFileSync(cert), allowPartialTrustChain: true }),
				},
				async (response) => {
					try {
						let data = "";
						for await (const chunk of response) data += chunk;
						resolve(response.statusCode === 200 ? JSON.parse(data) : null);
					} catch (error) {
						reject(error);
					}
				},
			);
			request.on("error", reject);
		});
		if (matchesServer(status, server)) return server;
	} catch {
		return undefined;
	}
}
