import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

const { notarize } = await import(new URL("../build/store/apple-notary.mjs", import.meta.url).href);
const { publishAsset, matchingAsset } = await import(new URL("../build/store/apple-distribution.mjs", import.meta.url).href);
const { appleClient } = await import(new URL("../build/store/apple-api.mjs", import.meta.url).href);
const { downloadExport } = await import(new URL("../build/store/apple-download.mjs", import.meta.url).href);
const id = "11111111-2222-3333-4444-555555555555",
	digest = "a".repeat(64),
	tag = "v3.3.0",
	receipt = id + " " + digest;
const file = "YouTweak.dmg";
const record = () => assert.fail("unexpected status write");

test("Notary REST uses Apple's flat request and does not retry POST on timeout", async (t) => {
	const api = await appleClient(
		{ keyId: "1234567890", issuer: "test", key: generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey },
		true,
	);
	const post = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
		assert.equal(url, "https://appstoreconnect.apple.com/notary/v2/submissions");
		assert.deepEqual(JSON.parse(String(init.body)), { submissionName: "youtube-tweak-3.3.0-macos.dmg", sha256: digest });
		throw new TypeError("timeout");
	});
	const writes: string[] = [];
	await assert.rejects(notarize({ api, file, digest, tag, record: (s: string, d: string) => writes.push(s + " " + d) }), /timeout/);
	assert.deepEqual(writes, ["pending creating " + digest]);
	await assert.rejects(notarize({ api, file, digest, tag, record, pending: "creating " + digest }), /Unconfirmed/);
	assert.equal(post.mock.callCount(), 1);
});

test("Notary recovery persists ID before PUT, reconciles accepted uploads and skips confirmed submissions", async () => {
	const events: string[] = [];
	const api = async (path: string, method = "GET") => {
		events.push(method);
		return { data: { id, attributes: { status: "Accepted" } } };
	};
	const options = {
		api,
		file,
		tag,
		digest,
		record: (s: string, d: string) => events.push(s + " " + d),
		put: async () => {
			events.push("PUT");
			throw Error("lost connection");
		},
	};
	await assert.rejects(notarize(options), /lost connection/);
	assert.deepEqual(events, ["pending creating " + digest, "POST", "pending " + receipt, "PUT"]);
	events.length = 0;
	assert.equal(await notarize({ ...options, pending: receipt }), id);
	assert.deepEqual(events, ["GET", "success " + receipt]);
	events.length = 0;
	await notarize({ ...options, previous: receipt });
	assert.deepEqual(events, ["GET"]);
	await assert.rejects(notarize({ ...options, previous: id + " stale" }), /conflicts/);
});

test("Uncertain uploads need an explicit digest to resubmit, invalid submissions stay blocked", async () => {
	let posts = 0;
	const api = async (_: string, method = "GET") => {
		if (method === "POST") posts++;
		return { data: { id, attributes: { status: "In Progress" } } };
	};
	const opts = { file, tag, digest, api, record, pending: receipt };
	await assert.rejects(notarize({ ...opts, retryDigest: "wrong" }), /Unconfirmed/);
	assert.equal(posts, 0);
	const states: string[] = [];
	await notarize({ ...opts, retryDigest: digest, put: async () => {}, record: (s: string) => states.push(s) });
	assert.equal(posts, 1);
	assert.deepEqual(states, ["pending", "pending", "success"]);
	await assert.rejects(
		notarize({ ...opts, api: async () => ({ data: { id, attributes: { status: "Invalid" } } }), retryDigest: digest }),
		/Invalid/,
	);
});

test("Release handles lost upload response and partial retries without overwriting attachments", async () => {
	const asset = { name: file, state: "uploaded", digest: "sha256:" + digest };
	const assets: (typeof asset)[] = [];
	let calls = 0;
	const opts = {
		file,
		digest,
		list: async () => assets,
		wait: async () => {},
		upload: async () => {
			if (++calls === 2) assets.push(asset);
			throw Error("timeout");
		},
	};
	await publishAsset(opts);
	await publishAsset(opts);
	assert.equal(calls, 2);
	assert.throws(() => matchingAsset([asset], file, "different"), /Conflicting/);
	assert.throws(() => matchingAsset([{ ...asset, state: "starter" }], file, digest), /incomplete/);
});

test("Recovery rejects cross-workflow, cross-commit and iOS overrides", async () => {
	const api = async () => ({ data: { id, attributes: { sourceCommit: { commitSha: "sha" } } }, included: [] });
	await assert.rejects(downloadExport(api, tag, "sha", ".", "macOS", id), /Expected DMG Recovery/);
	await assert.rejects(downloadExport(api, tag, "other", ".", "macOS", id), /Expected DMG Recovery/);
	await assert.rejects(downloadExport(api, tag, "sha", ".", "iOS", id), /Invalid recovery/);
});
test("DMG recovery retries transient downloads with a fresh URL and no Apple auth header", async (t) => {
	const api = async (path: string) => {
		if (path.includes("?include="))
			return {
				data: {
					id,
					attributes: {
						sourceCommit: { commitSha: "sha" },
						number: 123,
						executionProgress: "COMPLETE",
						completionStatus: "SUCCEEDED",
					},
				},
				included: [
					{ type: "ciProducts", id: "66C3EF87-5039-4A5E-B706-B5FCFFF1E58E" },
					{ type: "ciWorkflows", id: "8114b8ca-11c6-4ce6-a567-a60889ac7e37" },
					{ type: "scmGitReferences", attributes: { canonicalName: "refs/tags/" + tag } },
				],
			};
		if (path.endsWith("/actions"))
			return {
				data: [{ id: "archive", attributes: { actionType: "ARCHIVE", name: "Archive - macOS", completionStatus: "SUCCEEDED" } }],
			};
		assert.equal(path, "/ciBuildActions/archive/artifacts");
		return {
			data: [
				{
					attributes: {
						fileType: "ARCHIVE",
						fileName: "test.xcarchive.zip",
						fileSize: 256,
						downloadUrl: "https://example.icloud-content.com/" + ++reads,
					},
				},
			],
		};
	};
	let reads = 0;
	const urls: string[] = [];
	t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
		urls.push(url.pathname);
		assert.equal(init.headers, undefined);
		assert.equal(init.redirect, "error");
		return new Response("", { status: 503 });
	});
	await assert.rejects(
		downloadExport(api, tag, "sha", ".", "macOS", id, async () => {}),
		/after 4 attempts/,
	);
	assert.deepEqual(urls, ["/1", "/2", "/3", "/4"]);
});
