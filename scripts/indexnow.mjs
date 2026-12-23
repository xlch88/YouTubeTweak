import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

// Public proof of ownership, served at https://<host>/<key>.txt.
const keys = {
	"youtweak.org": "2f8acff383674bca9c04103e13a0c907",
	"pineapple.youtweak.org": "df05759083894e1d949a8f08dde92a1c",
};

export function pageHashes(host, release) {
	const hashes = {};
	const sitemap = readFileSync("dist/sitemap.xml", "utf8");
	for (const [, url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
		const { pathname } = new URL(url);
		if (url !== "https://" + host + pathname || pathname.startsWith("/demo/")) throw new Error("Invalid sitemap URL: " + url);
		const html = readFileSync("dist" + pathname + (pathname.endsWith("/") ? "index.html" : ""));
		const hash = createHash("sha256").update(html);
		// Changelog entries are fetched at runtime, so the HTML alone misses new releases.
		if (pathname.startsWith("/changelog/")) hash.update(release);
		hashes[url] = hash.digest("hex");
	}
	if (!Object.keys(hashes).length) throw new Error("No canonical pages in sitemap");
	return hashes;
}

export async function notify(host, pages, previous, request = fetch) {
	const key = keys[host];
	const urls = new Set([...Object.keys(pages), ...Object.keys(previous)]);
	const urlList = [...urls].filter((url) => pages[url] !== previous[url]);
	if (!urlList.length) {
		console.log("No page changes for " + host);
		return false;
	}
	if (!key || urlList.some((url) => new URL(url).origin !== "https://" + host)) throw new Error("Unexpected IndexNow host");

	const keyLocation = `https://${host}/${key}.txt`;
	const proof = await request(keyLocation, { redirect: "error", signal: AbortSignal.timeout(15000) });
	if (!proof.ok || (await proof.text()).trim() !== key) throw new Error("IndexNow verification file unavailable for " + host);

	const response = await request("https://api.indexnow.org/indexnow", {
		method: "POST",
		headers: { "Content-Type": "application/json; charset=utf-8" },
		body: JSON.stringify({ host, key, keyLocation, urlList }),
		redirect: "error",
		signal: AbortSignal.timeout(30000),
	});
	if (![200, 202].includes(response.status)) throw new Error(`IndexNow HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
	console.log(`IndexNow HTTP ${response.status} for ${host}: ${urlList.length} URLs`, urlList);
	return true;
}

if (import.meta.main) {
	const host = process.argv[3];
	if (!Object.hasOwn(keys, host)) throw new Error("Unknown site");
	if (process.argv[2] === "prepare") {
		const pages = pageHashes(host, process.env.YTT_RELEASE);
		writeFileSync(`dist/${keys[host]}.txt`, keys[host]);
		console.log("pages=" + JSON.stringify(pages));
	} else if (process.argv[2] === "submit") {
		const pages = JSON.parse(process.env.PAGES);
		const state = ".indexnow.json";
		const previous = existsSync(state) ? JSON.parse(readFileSync(state, "utf8")) : {};
		// A successful deployment can precede the CDN switch.
		for (let attempt = 0; ; attempt++) {
			const live = await fetch(`https://${host}/revision.txt`, { redirect: "error", signal: AbortSignal.timeout(10000) });
			if (live.ok && (await live.text()).trim() === process.env.REVISION) break;
			if (attempt === 11) throw new Error("Deployed revision not visible on " + host);
			await sleep(10000);
		}
		if (await notify(host, pages, previous)) {
			writeFileSync(state, JSON.stringify(pages));
			appendFileSync(process.env.GITHUB_OUTPUT, "accepted=true\n");
		}
	} else {
		throw new Error("Expected prepare or submit");
	}
}
