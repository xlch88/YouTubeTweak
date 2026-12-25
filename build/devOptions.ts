import { isIP } from "node:net";
import { parseArgs } from "node:util";

export function devOptions(args: string[]) {
	// dev:chrome has always reserved --port for CDP. Other scripts pass a positional target.
	const managed = !args[0] || args[0].startsWith("-");
	const browser = managed ? "chrome" : args[0];
	if (browser !== "chrome" && browser !== "firefox" && browser !== "safari") throw Error("Expected chrome, firefox or safari");
	const { values } = parseArgs({
		args: args.slice(managed ? 0 : 1),
		options: {
			host: { type: "string" },
			port: { type: "string" },
			profile: { type: "string" },
			"no-open": { type: "boolean" },
		},
	});
	if (!managed && values.profile !== undefined) throw Error("--profile is only available with dev:chrome");
	const profile = values.profile ?? process.env.CHROME_PROFILE_DIRECTORY ?? "Profile 3";
	if (managed && !/^Profile \d+$/.test(profile)) throw Error('Expected --profile "Profile 3"');
	const port = managed ? (values.port ?? "9336") : undefined;
	const vitePort = (managed ? undefined : values.port) ?? process.env.YTT_DEV_PORT ?? "3000";
	for (const value of [port, vitePort]) {
		if (value !== undefined && (!/^\d+$/.test(value) || +value < 1 || +value > 65535)) throw Error("Invalid port: " + value);
	}
	const host = values.host?.replace(/^\[(.*)\]$/, "$1");
	if (host !== undefined && !isIP(host) && !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)) throw Error("Invalid --host");
	return { browser, managed, host, port: Number(port ?? 9336), vitePort, profile, noOpen: values["no-open"] } as const;
}
