// @ts-ignore
import crx3 from "crx3";
import { access } from "node:fs/promises";
import pkg from "../package.json";

// crx3 silently generates another key when keyPath is missing.
const keyPath = process.env.CRX_SIGNING_PATH || `${process.cwd()}/.secret/chrome-web-store.pem`;
await access(keyPath).catch((error: NodeJS.ErrnoException) => {
	if (error.code === "ENOENT") process.exit(0);
	throw error;
});

await crx3([`${process.cwd()}/.output/chrome-mv3/manifest.json`], {
	keyPath,
	crxPath: `${process.cwd()}/.output/${pkg.name}-${pkg.version}-chrome.crx`,
});
