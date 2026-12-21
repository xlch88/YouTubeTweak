import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

async function upload(file, digest, credentials) {
	const { bucket, object, awsAccessKeyId, awsSecretAccessKey, awsSessionToken } = credentials;
	if (
		!/^[a-z0-9-]+$/.test(bucket) ||
		![awsAccessKeyId, awsSecretAccessKey, awsSessionToken].every((x) => typeof x === "string" && /^[a-z0-9/+_=.-]+$/i.test(x))
	)
		throw Error("Invalid Apple upload parameters");
	const url = "https://" + bucket + ".s3-accelerate.amazonaws.com/" + object.split("/").map(encodeURIComponent).join("/");
	// Pass temporary credentials through stdin, never command arguments, logs or a file.
	const config =
		[
			'user = "' + awsAccessKeyId + ":" + awsSecretAccessKey + '"',
			'header = "x-amz-security-token: ' + awsSessionToken + '"',
			'header = "x-amz-content-sha256: ' + digest + '"',
		].join("\n") + "\n";
	for (let attempt = 0; attempt < 4; attempt++) {
		if (attempt) await delay(3000 * 2 ** (attempt - 1));
		const result = spawnSync(
			process.platform === "win32" ? "curl.exe" : "curl",
			[
				"--disable",
				"--silent",
				"--max-time",
				"150",
				"--config",
				"-",
				"--aws-sigv4",
				"aws:amz:us-west-2:s3",
				"--upload-file",
				file,
				"--write-out",
				"%{http_code}",
				"--output",
				process.platform === "win32" ? "NUL" : "/dev/null",
				url,
			],
			{ input: config, encoding: "utf8" },
		);
		if (result.status === 0 && result.stdout === "200") return;
		if (attempt === 3 || ["400", "401", "403"].includes(result.stdout))
			throw Error("Notary upload failed: curl " + result.status + ", HTTP " + result.stdout);
	}
}

// Only a confirmed upload gets the public monitor receipt. Persist ambiguous writes
// separately so re-running the job cannot silently create duplicate submissions.
export async function notarize({ api, file, digest, tag, previous, pending, record, retryDigest, put = upload }) {
	const path = "/notary/v2/submissions";
	const receipt = previous ?? pending;
	if (receipt) {
		const [id, hash] = receipt.split(" ");
		if (hash !== digest || (id !== "creating" && !/^[a-f0-9-]{36}$/i.test(id))) throw Error("Notary receipt conflicts with this DMG");
		if (id !== "creating") {
			const { data } = await api(path + "/" + id);
			if (data.id !== id) throw Error("Unexpected notary submission");
			const status = data.attributes.status;
			if (status === "Accepted" || (previous && status === "In Progress")) {
				if (!previous) await record("success", receipt);
				return id;
			}
			if (status !== "In Progress") throw Error("Notarization " + id + ": " + status);
		}
		if (previous || retryDigest !== digest)
			throw Error("Unconfirmed notary upload. Check Apple before explicitly retrying: " + receipt);
	}
	await record("pending", "creating " + digest);
	const { data } = await api(path, "POST", { submissionName: "youtube-tweak-" + tag.slice(1) + "-macos.dmg", sha256: digest });
	if (!/^[a-f0-9-]{36}$/i.test(data.id)) throw Error("Missing notary submission ID");
	const description = data.id + " " + digest;
	await record("pending", description);
	await put(file, digest, data.attributes);
	await record("success", description);
	return data.id;
}
