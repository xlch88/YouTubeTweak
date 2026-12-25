export interface DevServerInfo {
	project: "youtweak";
	browser: string;
	build: string;
	origin: string;
	port: number;
	pid: number;
}

export function matchesServer(status: DevServerInfo | null, expected: DevServerInfo) {
	return (
		status?.project === "youtweak" &&
		status.browser === expected.browser &&
		status.build === expected.build &&
		status.origin === expected.origin &&
		status.port === expected.port &&
		status.pid === expected.pid
	);
}

// An extension in split mode has a separate background worker for each context.
export class TabRefresh {
	private seen = new Set<boolean>();

	claim(privateWindow: boolean) {
		if (this.seen.has(privateWindow)) return false;
		this.seen.add(privateWindow);
		return true;
	}

	reset() {
		this.seen.clear();
	}
}
