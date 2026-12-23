import { test } from "node:test";
import assert from "node:assert/strict";
const { statusFiles } = await import(new URL("../build/store/status.mjs", import.meta.url).href);

test("Markdown snapshots preserve history without time-only commits or invented approval dates", () => {
	const release = {
		tag_name: "v3.1.0",
		published_at: "2026-12-13T12:00:00Z",
		assets: [{ name: "test.dmg", created_at: "2026-12-13T13:00:00Z" }],
	};
	const states = {
		Chrome: { state: "PUBLISHED", submittedAt: release.published_at },
		Edge: { state: "PENDING_REVIEW" },
		Firefox: { state: "public" },
		iOS: { state: "READY_FOR_DISTRIBUTION" },
		macOS: { state: "WAITING_FOR_REVIEW" },
	};
	const packages = { dmg: { name: "test.dmg", status: "In Progress" } };
	const records = new Map([["store-notified/v3.1.0/Chrome", { created_at: "2026-12-13T14:15:00Z" }]]);
	const first = statusFiles(release, states, packages, records, "", "", 0);
	const root = first["README.md"],
		detail = first["releases/v3.1.0.md"];
	assert.match(root, /3\/5 stores live/);
	assert.match(root, /≤ 2026-12-13 14:15 \| 2h 15m/);
	assert.match(detail, /Notarizing/);
	assert.deepEqual(statusFiles(release, states, packages, records, root, detail, 600000), {});
	states.macOS.state = "IN_REVIEW";
	packages.dmg.status = "Accepted";
	const updated = statusFiles(release, states, packages, records, root, detail, 600000);
	assert(updated["releases/v3.1.0.md"].includes("1970-01-01 00:10 | macOS | In review"));
	assert(updated["releases/v3.1.0.md"].includes("1970-01-01 00:00 | macOS | Waiting for review"));
	assert.match(updated["README.md"], /Notarized/);
	const next = statusFiles({ ...release, tag_name: "v3.2.0" }, states, {}, records, updated["README.md"], "");
	assert.deepEqual(Object.keys(next), ["README.md", "releases/v3.2.0.md"]);
	assert(next["README.md"].includes("releases/v3.1.0.md"));
	assert.throws(() => statusFiles(release, states, packages, records, next["README.md"], detail), /version/);
	states.macOS.state = "UNAVAILABLE";
	assert.throws(() => statusFiles(release, states, packages, records, root, detail), /Incomplete/);
});

const { monitor, reviewTime, deliverRelease, packageStatus, sendTelegram } = await import(
	new URL("../build/store/monitor.mjs", import.meta.url).href
);

test("Late downloads edit the original post and wait for notarization of the matching DMG only", async () => {
	const id = "12345678-abcd-1234-abcd-123456789abc";
	const digest = "a".repeat(64);
	const receipt = { description: id + " " + digest };
	const assets = [{ name: "test.ipa" }, { name: "test.dmg", digest: "sha256:" + digest }];
	await assert.rejects(packageStatus(assets, undefined, assert.fail), /match/);
	await assert.rejects(packageStatus(assets, { description: id + " " + "b".repeat(64) }, assert.fail), /match/);
	const records = new Map([["store-channel/v3.1.0", { description: "13 final" }]]);
	const changes = { added: [{ scope: "Test", text: "Notes" }] };
	for (const status of ["In Progress", "Accepted", "Invalid", "Rejected"]) {
		const packages = await packageStatus(assets, receipt, async (path: string) => {
			assert.equal(path, "/notary/v2/submissions/" + id);
			return { data: { id, attributes: { status, createdDate: new Date(Date.now() - 660000).toISOString() } } };
		});
		await deliverRelease({
			release: { version: "3.1.0", changes: { en: changes, ja: changes, "zh-CN": changes }, packages, assetKey: " 12,34" },
			states: Object.fromEntries(["Chrome", "Edge", "Firefox", "iOS", "macOS"].map((p) => [p, { state: "PUBLISHED" }])),
			records,
			alerts: new Map(),
			save: async (key: string, description: string) => records.set(key, { description }),
			post: async (text: string, rich: boolean, message: number) => {
				assert.equal(message, 13);
				assert(rich && text.includes("download/v3.1.0/test.ipa"));
				assert.equal(text.includes("download/v3.1.0/test.dmg"), ["Accepted", "In Progress"].includes(status));
				assert(
					text.includes(
						status === "Accepted" ? "Notarized" : status === "In Progress" ? "Notarizing · 11m" : "Notarization failed",
					),
				);
				return 13;
			},
		});
		assert.equal(records.get("store-channel/v3.1.0")?.description, status === "In Progress" ? "13 active" : "13 final 12,34");
	}
});

test("Cloudflare only dispatches the main store monitor and reports rejected requests", async (t) => {
	const { default: worker } = await import(new URL("../build/store/cron/worker.mjs", import.meta.url).href);
	const event = { scheduledTime: 0 };
	const env = { GITHUB_DISPATCH_TOKEN: "test-only" };
	assert.equal(worker.fetch, undefined);
	const dispatch = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
		assert.equal(url, "https://api.github.com/repos/xlch88/YouTubeTweak/actions/workflows/store-monitor.yml/dispatches");
		assert.equal(options.method, "POST");
		assert.equal(options.redirect, "manual");
		assert.equal(new Headers(options.headers).get("Authorization"), "Bearer test-only");
		assert.deepEqual(JSON.parse(String(options.body)), { ref: "main", inputs: { notify: true, cloudflare: true } });
		return new Response(null, { status: 204 });
	});
	await assert.rejects(worker.scheduled(event, {}), /Missing GITHUB_DISPATCH_TOKEN/);
	assert.equal(dispatch.mock.callCount(), 0);
	await worker.scheduled(event, env);
	dispatch.mock.mockImplementation(async () => new Response(null, { status: 403 }));
	await assert.rejects(worker.scheduled(event, env), /HTTP 403/);
	dispatch.mock.mockImplementation(async () => new Response(null, { status: 302 }));
	await assert.rejects(worker.scheduled(event, env), /HTTP 302/);
	assert.equal(dispatch.mock.callCount(), 3);
});

test("Review duration starts at ten minutes and stops with a confirmed review", () => {
	const pending = { state: "WAITING_FOR_REVIEW", submittedAt: new Date(0).toISOString() };
	assert.equal(reviewTime(pending, 599999), "");
	assert.equal(reviewTime(pending, 600000), "10m");
	assert.equal(reviewTime(pending, 181 * 60000), "3h1m");
	assert.equal(reviewTime(pending, 1621 * 60000), "1d3h1m");
	assert.equal(reviewTime({ ...pending, state: "public", reviewedAt: new Date(600000).toISOString() }, 86400000), "10m");
	assert.equal(reviewTime({ ...pending, state: "PUBLISHED" }, 86400000), "");
	assert.equal(reviewTime({ state: "IN_REVIEW" }), "");
});
const browsers = ["Chrome", "Edge", "Firefox"];
const apple = {
	data: [
		{ attributes: { platform: "IOS", versionString: "3.0.0", appVersionState: "READY_FOR_DISTRIBUTION" } },
		{ attributes: { platform: "IOS", versionString: "3.1.0", appVersionState: "IN_REVIEW" } },
		{ attributes: { platform: "MAC_OS", versionString: "3.1.0", appVersionState: "PROCESSING_FOR_DISTRIBUTION" } },
	],
};

test("Apple checks the exact version and platform and skips prior notifications", async () => {
	const sent: string[] = [];
	const done = new Set(browsers);
	for (let i = 0; i < 2; i++)
		await monitor("3.1.0", done, { apple: async () => apple }, (p: string) => {
			sent.push(p);
			done.add(p);
		});
	assert.deepEqual(sent, ["macOS"]);
});

test("A failed store and an older listing do not block other public versions", async (t) => {
	const sent: string[] = [];
	t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
	const clients = {
		chrome: async () => ({ publishedItemRevisionStatus: { state: "PUBLISHED", distributionChannels: [{ crxVersion: "3.1.0" }] } }),
		firefox: async () => [{ version: "3.0.0", channel: "listed", file: { status: "public" } }],
		apple: async () => apple,
	};
	await assert.rejects(
		monitor("3.1.0", new Set(), clients, (p: string) => sent.push(p)),
		/failed for Edge/,
	);
	assert.deepEqual(sent, ["Chrome", "macOS"]);
});

test("Delivery failures can be retried without repeating successful platforms", async () => {
	const done = new Set(browsers);
	await assert.rejects(
		monitor("3.1.0", done, { apple: async () => apple }, async () => {
			throw Error("delivery failed");
		}),
		/failed for macOS/,
	);
	await monitor("3.1.0", done, { apple: async () => apple }, (p: string) => done.add(p));
	assert.ok(done.has("macOS"));
});

test("Only matching approved Chrome revisions and enabled listed Firefox versions notify", async () => {
	const sent: string[] = [];
	const done = new Set(["Edge", "iOS", "macOS"]);
	for (const state of ["PENDING_REVIEW", "PUBLISHED_TO_TESTERS", "REJECTED", "STAGED"]) {
		await monitor(
			"3.1.0",
			done,
			{
				chrome: async () => ({
					publishedItemRevisionStatus: { state: "PUBLISHED", distributionChannels: [{ crxVersion: "3.0.0" }] },
					submittedItemRevisionStatus: { state, distributionChannels: [{ crxVersion: "3.1.0" }] },
				}),
				firefox: async () => [
					{ version: "3.1.0", channel: "unlisted", file: { status: "public" } },
					{
						version: "3.1.0",
						channel: "listed",
						is_disabled: state === "REJECTED",
						file: { status: state === "STAGED" || state === "REJECTED" ? "public" : "awaiting-review" },
					},
				],
			},
			(p: string) => sent.push(state + " " + p),
		);
	}
	assert.deepEqual(sent, ["STAGED Chrome", "STAGED Firefox"]);
});
test("Edge only notifies for the matching public package", async (t) => {
	const sent: string[] = [];
	for (const version of ["3.0.0", "3.1.0"]) {
		const mock = t.mock.method(globalThis, "fetch", async () => Response.json({ crxId: "eebgfpfoggpnfolkknkdkbjkbejdoedg", version }));
		await monitor("3.1.0", new Set(["Chrome", "Firefox", "iOS", "macOS"]), {}, (p: string) => sent.push(version + " " + p));
		mock.mock.restore();
	}
	assert.deepEqual(sent, ["3.1.0 Edge"]);
});

test("Edge starts only at the first successful submission for this exact tag", async (t) => {
	const done = new Set(["Chrome", "Firefox", "iOS", "macOS"]);
	const submission = {
		app: { slug: "github-actions" },
		name: "browsers / edge v3.1.0 submission",
		conclusion: "success",
		completed_at: "2026-12-13T17:55:06Z",
	};
	const checks = [
		{ ...submission, conclusion: "failure" },
		{ ...submission, name: "browsers / edge v3.1.0 draft" },
		{ ...submission, name: "browsers / edge v3.0.0 submission" },
		{ ...submission, app: { slug: "other" } },
	];
	let version = "3.0.0";
	t.mock.method(globalThis, "fetch", async () => Response.json({ crxId: "eebgfpfoggpnfolkknkdkbjkbejdoedg", version }));
	const sent: string[] = [];
	const run = () =>
		monitor("3.1.0", done, { checks, firstSeen: async () => "2026-12-14T20:56:06Z" }, (_p: string, _r: string, time: string) =>
			sent.push(time),
		);
	assert.equal((await run()).Edge.state, "NOT_LIVE");
	checks.push({ ...submission, completed_at: "2026-12-13T18:00:00Z" }, submission);
	const pending = (await run()).Edge;
	assert.equal(pending.state, "PENDING_REVIEW");
	assert.equal(pending.submittedAt, submission.completed_at);
	assert.deepEqual(sent, []);
	version = "3.1.0";
	const live = (await run()).Edge;
	assert.equal(live.state, "PUBLISHED");
	assert.deepEqual(sent, ["1d3h1m"]);
	assert.equal(reviewTime(live, Date.parse("2026-12-20T12:00:00Z")), "1d3h1m");
});

test("Apple uses the latest submission of this version even after the review completes", async () => {
	const states = await monitor(
		"3.1.0",
		new Set([...browsers, "macOS"]),
		{
			apple: async (path: string) =>
				path.includes("reviewSubmissions")
					? {
							data: [
								["ios", "2026-12-10T00:00:00Z"],
								["ios", "2026-12-12T00:00:00Z"],
								["mac", "2026-12-12T00:55:00Z"],
							].map(([id, submittedDate]) => ({
								relationships: { appStoreVersionForReview: { data: { id } } },
								attributes: { state: "COMPLETE", submittedDate },
							})),
						}
					: {
							data: [
								{
									id: "ios",
									attributes: { platform: "IOS", versionString: "3.1.0", appVersionState: "READY_FOR_DISTRIBUTION" },
								},
							],
						},
			firstSeen: async () => "2026-12-12T01:01:00Z",
		},
		() => {},
	);
	assert.equal(reviewTime(states.iOS), "1h1m");
});

test("Telegram retries only the original edit and keeps the bot URL out of diagnostics", async (t) => {
	const token = "12345:secret-test-token";
	const warnings = t.mock.method(console, "warn", () => {});
	const waits: number[] = [];
	const wait = async (ms: number) => waits.push(ms);
	const fetchMock = t.mock.method(globalThis, "fetch", async (url: string) => {
		switch (waits.length) {
			case 0:
				throw new TypeError(url, { cause: { code: "ECONNRESET", message: url } });
			case 1:
				return new Response(url, { status: 502 });
			case 2:
				throw new DOMException(url, "TimeoutError");
			default:
				return Response.json({ ok: false, description: "Bad Request: message is not modified" }, { status: 400 });
		}
	});
	assert.equal(await sendTelegram(token, "77", "status", true, 15, wait), 15);
	assert.deepEqual(waits, [2000, 5000, 10000]);
	assert.equal(fetchMock.mock.callCount(), 4);
	for (const {
		arguments: [url, init],
	} of fetchMock.mock.calls) {
		assert.match(String(url), /\/editMessageText$/);
		assert.deepEqual(JSON.parse(String(init?.body)), { chat_id: "77", message_id: 15, rich_message: { markdown: "status" } });
	}
	const log = JSON.stringify(warnings.mock.calls.map((call) => call.arguments));
	assert.match(log, /TypeError ECONNRESET/);
	assert.match(log, /HTTP 502/);
	assert.match(log, /TimeoutError/);
	assert.doesNotMatch(log, /secret-test-token|api\.telegram\.org/);
});

test("Telegram respects confirmed flood control, caps retries and stops on permanent errors", async (t) => {
	const waits: number[] = [];
	const wait = async (ms: number) => waits.push(ms);
	const fetchMock = t.mock.method(globalThis, "fetch", async () =>
		Response.json({ ok: false, error_code: 429, parameters: { retry_after: 7 } }, { status: 429 }),
	);
	fetchMock.mock.mockImplementationOnce(async () => Response.json({ ok: true, result: { message_id: 42, chat: { id: 77 } } }), 1);
	assert.equal(await sendTelegram("token", "77", "alert", false, undefined, wait), 42);
	assert.deepEqual(waits, [7000]);
	for (const status of [400, 401, 403, 429]) {
		fetchMock.mock.mockImplementation(async () => Response.json({ ok: false, description: "secret-test-token" }, { status }));
		await assert.rejects(sendTelegram("token", "77", "status", true, 15, wait), {
			message: "Telegram editMessageText failed: HTTP " + status,
		});
	}
	assert.equal(fetchMock.mock.callCount(), 6);
	fetchMock.mock.mockImplementation(async () => Response.json({ ok: false }, { status: 503 }));
	await assert.rejects(sendTelegram("token", "77", "status", true, 15, wait), /HTTP 503/);
	assert.deepEqual(waits, [7000, 2000, 5000, 10000]);
	assert.equal(fetchMock.mock.callCount(), 10);
	fetchMock.mock.mockImplementation(async () =>
		Response.json({ ok: false, error_code: 429, parameters: { retry_after: 65 } }, { status: 429 }),
	);
	await assert.rejects(sendTelegram("token", "77", "announcement", true, undefined, wait), /HTTP 429/);
	assert.deepEqual(waits.slice(4), [65000]);
	assert.equal(fetchMock.mock.callCount(), 12);
});

test("Uncertain Telegram sends keep both sending receipts and never post again on the next run", async (t) => {
	const errors = t.mock.method(console, "error", () => {});
	const fetchMock = t.mock.method(globalThis, "fetch", async (url: string) => {
		if (url.endsWith("/sendRichMessage")) throw Object.assign(new Error(url), { code: url });
		return new Response(url, { status: 503 });
	});
	const changes = { added: [{ scope: "Test", text: "Notes" }] };
	const records = new Map<string, { description: string }>();
	const run = () =>
		deliverRelease({
			release: { version: "3.2.1", changes: { en: changes, ja: changes, "zh-CN": changes } },
			states: Object.fromEntries([...browsers, "iOS", "macOS"].map((p) => [p, { state: "PUBLISHED" }])),
			alerts: new Map([["Firefox", "approved"]]),
			records,
			save: async (key: string, description: string) => records.set(key, { description }),
			post: (text: string, rich: boolean, id?: number) => sendTelegram("12345:secret-test-token", "77", text, rich, id, assert.fail),
		});
	await assert.rejects(run(), /announcement, Firefox/);
	assert.equal(records.get("store-channel/v3.2.1")?.description, "sending");
	assert.equal(records.get("store-notified/v3.2.1/Firefox")?.description, "sending");
	await assert.rejects(run(), /announcement, Firefox/);
	assert.equal(fetchMock.mock.callCount(), 2);
	const log = JSON.stringify(errors.mock.calls.map((call) => call.arguments));
	assert.match(log, /sendRichMessage failed: RequestError/);
	assert.match(log, /sendMessage failed: HTTP 503/);
	assert.doesNotMatch(log, /secret-test-token|api\.telegram\.org/);
});

test("One announcement per version, edit the same post and send each approval once", async () => {
	const changes = { added: [{ scope: "Test", text: "Notes" }] };
	const release = { version: "3.1.0", date: "2026-12-14", changes: { en: changes, ja: changes, "zh-CN": changes } };
	const records = new Map<string, { description: string }>();
	const alerts = new Map([
		["Chrome", "chrome"],
		["Firefox", "firefox"],
	]);
	const states = Object.fromEntries(
		[...browsers, "iOS", "macOS"].map((p) => [p, { state: alerts.has(p) ? "PUBLISHED" : "WAITING_FOR_REVIEW" }]),
	);
	const posts: string[] = [];
	const run = () =>
		deliverRelease({
			release,
			states,
			alerts,
			records,
			save: async (key: string, description: string) => records.set(key, { description }),
			post: async (text: string, rich: boolean, id?: number) => {
				if (rich) {
					assert.match(text, /<details open><summary>\*\*English/);
					assert.equal(text.match(/<details/g)?.length, 3);
					posts.push(id ? "edit " + id : "new");
					return id ?? 99;
				}
				posts.push(text);
				return posts.length;
			},
		});
	await run();
	assert.deepEqual(posts, ["new", "chrome", "firefox"]);
	for (const p of ["Edge", "iOS", "macOS"]) {
		states[p].state = "READY_FOR_DISTRIBUTION";
		alerts.set(p, p);
	}
	await run();
	await run();
	assert.deepEqual(posts, ["new", "chrome", "firefox", "edit 99", "Edge", "iOS", "macOS", "edit 99"]);
	assert.equal(records.get("store-channel/v3.1.0")?.description, "99 final");
	records.set("store-channel/v3.1.0", { description: "sending" });
	records.set("store-notified/v3.1.0/Chrome", { description: "sending" });
	await assert.rejects(run(), /needs attention/);
	assert.equal(posts.length, 8);
});

test("Superseding an unfinished announcement only edits the previous post once", async () => {
	const { closePreviousRelease } = await import(new URL("../build/store/monitor.mjs", import.meta.url).href);
	const changes = { added: [{ scope: "Test", text: "Notes" }] };
	const release = { version: "3.1.0", date: "2026-12-14", changes: { en: changes, ja: changes, "zh-CN": changes } };
	const key = "store-channel/v3.1.0";
	const records = new Map<string, { description: string }>();
	const posts: string[] = [];
	let states = Object.fromEntries([...browsers, "iOS", "macOS"].map((p) => [p, { state: "PENDING_REVIEW" }]));
	const close = () =>
		closePreviousRelease({
			release,
			replacedBy: "v3.2.0",
			records,
			readStates: async () => structuredClone(states),
			edit: async (text: string, id: number) => {
				assert.equal(id, 13);
				posts.push(text);
			},
			save: async (k: string, description: string) => records.set(k, { description }),
		});
	await close();
	records.set(key, { description: "13 final" });
	await close();
	assert.equal(posts.length, 0);
	records.set(key, { description: "13 active" });
	states.Edge.state = "UNAVAILABLE";
	await assert.rejects(close(), /Cannot confirm/);
	assert.equal(records.get(key)?.description, "13 active");
	states.Edge.state = "PENDING_REVIEW";
	await close();
	await close();
	assert.equal(posts.length, 1);
	assert.match(posts[0], /superseded by \[v3\.2\.0\]/);
	assert.doesNotMatch(posts[0], /Install & update|Pending|Cancelled/);
	assert.equal(posts[0].match(/<details/g)?.length, 3);
	records.set(key, { description: "13 active" });
	records.set("store-notified/v3.1.0/Chrome", { description: "sent 1338" });
	states.Firefox.state = "public";
	states.iOS = {
		state: "PENDING_APPLE_RELEASE",
		submittedAt: "2026-12-10T00:00:00Z",
		reviewedAt: "2026-12-10T01:01:00Z",
	} as typeof states.iOS;
	await close();
	assert.match(posts[1], /\[Chrome\].*Approved/);
	assert.match(posts[1], /\[Firefox\].*Live/);
	assert.match(posts[1], /Approved · 1h1m/);
	assert.equal(posts[1].match(/Cancelled/g)?.length, 2);
	assert.doesNotMatch(posts[1], /\[Edge\]|Pending|In review/);
	assert.equal(records.get(key)?.description, "13 superseded");
});
