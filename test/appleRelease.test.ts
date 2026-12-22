import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

test("Apple GET retries transient failures with Retry-After but never repeats writes", async (t) => {
	const { appleClient } = await import(new URL("../build/store/apple-api.mjs", import.meta.url).href);
	const waits: number[] = [];
	const api = await appleClient(
		{ keyId: "1234567890", issuer: "test", key: generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey },
		true,
		async (ms: number) => waits.push(ms),
	);
	const queue = [502, 503, 429, 200];
	const mocked = t.mock.method(globalThis, "fetch", async () => {
		const status = queue.shift() ?? 503;
		return new Response(status === 200 ? '{"data":[]}' : "try later", {
			status,
			headers: status === 429 ? { "Retry-After": "17" } : {},
		});
	});
	assert.deepEqual(await api("/apps"), { data: [] });
	assert.deepEqual(waits, [2000, 4000, 17000]);
	await assert.rejects(api("/apps", "PATCH", {}), /503/);
	assert.equal(mocked.mock.callCount(), 5);
	queue.push(403);
	await assert.rejects(api("/apps"), /403/);
	assert.equal(mocked.mock.callCount(), 6);
	await assert.rejects(api("/apps"), /503/);
	assert.equal(mocked.mock.callCount(), 10);
});

const script = new URL("../build/store/apple-release.mjs", import.meta.url).href;

const version = "4.0.0";
const release = { version, notes: { "en-US": "New settings", ja: "設定を更新しました" } };
const platforms = ["IOS", "MAC_OS"];

test("Xcode Cloud starts once for the exact active release tag and reuses the matching commit", async () => {
	const { startCloudBuild } = await import(script);
	const tag = "v4.0.0";
	const ref = { id: "tag", attributes: { canonicalName: "refs/tags/" + tag, kind: "TAG", isDeleted: false } };
	const refs = [ref, { ...ref, id: "old", attributes: { ...ref.attributes, isDeleted: true } }];
	const runs: object[] = [];
	let requests = 0;
	const api = async (path: string, method = "GET", body?: any) => {
		if (path.includes("/buildRuns?")) return { data: runs, included: [ref] };
		if (path.endsWith("/repository")) return { data: { id: "repo" } };
		if (path === "/scmRepositories/repo/gitReferences?limit=100") return { data: refs };
		assert.equal(path, "/ciBuildRuns");
		assert.equal(method, "POST");
		assert.equal(body.relationships.workflow.data.type, "ciWorkflows");
		assert.deepEqual(body.relationships.sourceBranchOrTag.data, { type: "scmGitReferences", id: "tag" });
		requests++;
		runs.push({ attributes: { sourceCommit: { commitSha: "sha" } }, relationships: body.relationships });
		return { data: { id: "run" } };
	};
	const waits: number[] = [];
	await assert.rejects(startCloudBuild(api, "v4.0.1", "sha", async (ms: number) => waits.push(ms)), /Timed out.*v4\.0\.1/);
	assert.deepEqual(waits, Array(20).fill(30000));
	assert.equal(requests, 0);
	refs.push(ref);
	await assert.rejects(startCloudBuild(api, tag, "sha", assert.fail), /one active/);
	refs.pop();
	refs.shift();
	let retries = 0;
	await startCloudBuild(api, tag, "sha", async (ms: number) => {
		assert.equal(ms, 30000);
		assert.equal(requests, 0);
		if (++retries === 2) refs.push(ref);
	});
	assert.equal(retries, 2);
	await startCloudBuild(api, tag, "sha");
	assert.equal(requests, 1);
});

test("Xcode Cloud reuses a matching build started while the tag was syncing", async () => {
	const { startCloudBuild } = await import(script);
	const ref = { id: "tag", attributes: { canonicalName: "refs/tags/v4.0.0", kind: "TAG", isDeleted: false } };
	const run = { attributes: { sourceCommit: { commitSha: "sha" } }, relationships: { sourceBranchOrTag: { data: { id: ref.id } } } };
	let synced = false;
	const api = async (path: string, method = "GET") => {
		assert.equal(method, "GET");
		if (path.includes("/buildRuns?")) return { data: synced ? [run] : [], included: [ref] };
		if (path.endsWith("/repository")) return { data: { id: "repo" } };
		assert.equal(path, "/scmRepositories/repo/gitReferences?limit=100");
		return { data: synced ? [ref] : [] };
	};
	await startCloudBuild(api, "v4.0.0", "sha", async () => {
		assert.equal(synced, false);
		synced = true;
	});
	assert.equal(synced, true);
});

test("Apple notes require the exact version and all translations", async () => {
	const { checkNotes } = await import(script);
	const check = (notes: Record<string, string>, tag = "v4.0.0") =>
		checkNotes(version, tag, { version, notes }, Object.keys(release.notes));
	check(release.notes);
	assert.throws(() => check(release.notes, "v3.0.0"));
	assert.throws(() => check({ "en-US": "New settings" }));
	for (const ja of ["", "NEED_TRANSLATE", "New settings", "YouTube", "a".repeat(4001)])
		assert.throws(() => check({ ...release.notes, ja }));
});

test("Cloud builds match the same tag, SHA, version and both platforms", async () => {
	const { findBuilds } = await import(script);
	const run = {
		attributes: { sourceCommit: { commitSha: "sha" }, executionProgress: "COMPLETE", completionStatus: "SUCCEEDED", number: 42 },
		relationships: { sourceBranchOrTag: { data: { id: "tag" } } },
	};
	const runs = { data: [run], included: [{ id: "tag", attributes: { canonicalName: "refs/tags/v4.0.0" } }] };
	const builds = {
		data: platforms.map((id) => ({
			id,
			attributes: { version: "42", usesNonExemptEncryption: false, processingState: "VALID" },
			relationships: { preReleaseVersion: { data: { id } } },
		})),
		included: platforms.map((platform) => ({ id: platform, attributes: { platform, version } })),
	};
	const find = (sha = "sha", tag = "v4.0.0") =>
		findBuilds(async (path: string) => (path.startsWith("/builds?") ? builds : runs), tag, sha, version);
	assert.deepEqual(Object.keys(await find()), platforms);
	assert.equal(await find("other"), undefined);
	assert.equal(await find("sha", "v4.0.1"), undefined);
	builds.data[1].attributes.usesNonExemptEncryption = true;
	await assert.rejects(find(), /compliance/);
	builds.data.pop();
	assert.equal(await find(), undefined);
	runs.data.push(run);
	await assert.rejects(find(), /Ambiguous/);
	runs.data.pop();
	run.attributes.completionStatus = "FAILED";
	await assert.rejects(find(), /failed/);
	Object.assign(run.attributes, { startReason: "MANUAL_REBUILD", completionStatus: "SUCCEEDED", createdDate: "2026-12-01T10:01:00Z" });
	const previous = {
		...run,
		attributes: {
			...run.attributes,
			startReason: "GIT_REF_CHANGE",
			number: 41,
			completionStatus: "FAILED",
			finishedDate: "2026-12-01T10:00:00Z",
		},
	};
	runs.data.push(previous);
	builds.data.push({ ...builds.data[0], id: "MAC_OS", relationships: { preReleaseVersion: { data: { id: "MAC_OS" } } } });
	assert.deepEqual(Object.keys(await find()), platforms);
	previous.attributes.startReason = "MANUAL";
	assert.deepEqual(Object.keys(await find()), platforms);
	previous.attributes.completionStatus = "SUCCEEDED";
	await assert.rejects(find(), /Ambiguous/);
	previous.attributes.completionStatus = "CANCELED";
	previous.attributes.finishedDate = "2026-12-01T10:02:00Z";
	await assert.rejects(find(), /Ambiguous/);
});

test("Skip queued versions and block unrelated drafts", async () => {
	const { plansFor } = await import(script);
	const rows = platforms.map((platform) => ({ attributes: { platform, versionString: version, appVersionState: "WAITING_FOR_REVIEW" } }));
	const live = platforms.map((platform) => ({
		attributes: { platform, versionString: "3.0.0", appVersionState: "READY_FOR_DISTRIBUTION" },
	}));
	const reviews: { attributes: { platform: string; state: string }; relationships: object }[] = [];
	const api = async (path: string) => ({ data: path.includes("reviewSubmissions") ? reviews : [...rows, ...live] });
	assert.deepEqual(await plansFor(api, version), []);
	rows.pop();
	assert.equal((await plansFor(api, version))[0].platform, "MAC_OS");
	reviews.push({ attributes: { platform: "MAC_OS", state: "READY_FOR_REVIEW" }, relationships: { items: { data: [{}] } } });
	await assert.rejects(plansFor(api, version), /unrelated/);
});

test("Both drafts verified before submission, only whatsNew changes on listings", async () => {
	const { submit } = await import(script);
	const builds = Object.fromEntries(platforms.map((id) => [id, { id, attributes: { version: "42" } }]));
	const plans = () => platforms.map((platform) => ({ platform }));
	const submitted: string[] = [];
	let conflict = true;
	let pending = 1;
	const api = async (path: string, method = "GET", data?: any) => {
		const [, type, id, relation] = path.split("/");
		if (path === "/appStoreVersions" && method === "POST") {
			assert.equal(data.attributes.releaseType, "AFTER_APPROVAL");
			assert.equal(data.relationships.build.data.id, data.attributes.platform);
			return { data: { id: data.attributes.platform } };
		}
		if (relation?.startsWith("appStoreVersionLocalizations"))
			return {
				data: Object.keys(release.notes).map((locale) => ({
					id: locale,
					type: "appStoreVersionLocalizations",
					attributes: { locale, description: "Test", supportUrl: "https://example.com" },
				})),
			};
		if (type === "appStoreVersionLocalizations") {
			assert.deepEqual(Object.keys(data.attributes), ["whatsNew"]);
			return { data };
		}
		if (type === "appStoreVersions")
			return {
				data: {
					attributes: {
						versionString: version,
						platform: id.split("?")[0],
						releaseType: "AFTER_APPROVAL",
						appVersionState: !id.includes("?") && pending-- > 0 ? "READY_FOR_REVIEW" : "WAITING_FOR_REVIEW",
					},
					relationships: { build: { data: { id: id.split("?")[0] } } },
				},
			};
		if (path === "/reviewSubmissions") return { data: { id: data.attributes.platform } };
		if (path === "/reviewSubmissionItems") return;
		if (relation?.startsWith("items"))
			return {
				data: [
					{
						attributes: { state: "READY_FOR_REVIEW" },
						relationships: { appStoreVersion: { data: { id: conflict && id === "MAC_OS" ? "wrong" : id } } },
					},
				],
			};
		if (type === "reviewSubmissions" && method === "PATCH" && data.attributes.submitted) {
			submitted.push(id);
			return;
		}
		throw Error("Unexpected request " + path);
	};
	await assert.rejects(submit(api, plans(), builds, release), /submission items/);
	assert.equal(submitted.length, 0);
	conflict = false;
	const waits: number[] = [];
	await submit(api, plans(), builds, release, async (ms: number) => waits.push(ms));
	assert.deepEqual(waits, [5000]);
	assert.deepEqual(submitted, platforms);
	pending = 100;
	await assert.rejects(
		submit(api, plans(), builds, release, async () => {}),
		/review not confirmed/,
	);
	assert.deepEqual(submitted, ["IOS", "MAC_OS", "IOS"]);
});

test("Replace only an older, single-version review after both builds and listings are ready", async () => {
	const { plansFor, submit } = await import(script);
	const old = {
		id: "older",
		attributes: { platform: "IOS", versionString: "3.0.0", appVersionState: "IN_REVIEW" },
		relationships: { build: { data: { id: "old-build" } } },
	};
	const live = platforms.map((platform) => ({
		attributes: { platform, versionString: "2.1.0", appVersionState: "READY_FOR_DISTRIBUTION" },
	}));
	const review = {
		id: "queue",
		attributes: { platform: "IOS", state: "IN_REVIEW" },
		relationships: { items: { data: [{}] }, appStoreVersionForReview: { data: { id: old.id } } },
	};
	const builds = Object.fromEntries(platforms.map((p) => [p, { id: p, attributes: { processingState: "VALID" } }]));
	const writes: string[] = [];
	let delayed = true;
	const api = async (path: string, method = "GET", data?: any) => {
		if (method !== "GET") writes.push(path);
		if (path.includes("/appStoreVersions?")) return { data: [old, ...live] };
		if (path.includes("/reviewSubmissions?")) return { data: [review] };
		if (path.includes("/appStoreVersionLocalizations?"))
			return {
				data: Object.keys(release.notes).map((locale) => ({
					attributes: { locale, description: "desc", supportUrl: "https://example.com" },
				})),
			};
		if (path.includes("/items?")) return { data: [{ relationships: { appStoreVersion: { data: { id: old.id } } } }] };
		if (path === "/reviewSubmissions/queue") {
			if (method === "PATCH") assert.deepEqual(data.attributes, { canceled: true });
			return { data: { attributes: { state: "COMPLETE" } } };
		}
		if (path.endsWith("?include=build")) {
			if (delayed) {
				delayed = false;
				return { data: old };
			}
			return { data: { ...old, attributes: { ...old.attributes, appVersionState: "DEVELOPER_REJECTED" } } };
		}
		if (path === "/appStoreVersions/older" && method === "PATCH") {
			assert.equal(data.attributes.versionString, version);
			assert.equal(data.relationships.build.data.id, "IOS");
			assert.equal(data.attributes.releaseType, "AFTER_APPROVAL");
			throw Error("rebound");
		}
		throw Error("Unexpected request " + path);
	};
	await assert.rejects(plansFor(api, "2.9.0"), /conflicting/);
	review.relationships.items.data.push({});
	await assert.rejects(plansFor(api, version), /cannot safely/);
	review.relationships.items.data.pop();
	const plans = await plansFor(api, version);
	await assert.rejects(submit(api, plans, { IOS: builds.IOS }, release), /Both builds/);
	await assert.rejects(submit(api, plans, builds, { version, notes: { ja: "test" } }), /localizations/);
	assert.deepEqual(writes, []);
	await assert.rejects(
		submit(api, plans, builds, release, async () => {}),
		/rebound/,
	);
	assert.deepEqual(writes, ["/reviewSubmissions/queue", "/appStoreVersions/older"]);
});
