export default {
	async scheduled(event, env) {
		if (!env.GITHUB_DISPATCH_TOKEN) throw Error("Missing GITHUB_DISPATCH_TOKEN");
		const response = await fetch("https://api.github.com/repos/xlch88/YouTubeTweak/actions/workflows/store-monitor.yml/dispatches", {
			method: "POST",
			redirect: "manual",
			headers: {
				Accept: "application/vnd.github+json",
				Authorization: "Bearer " + env.GITHUB_DISPATCH_TOKEN,
				"Content-Type": "application/json",
				"User-Agent": "YouTubeTweak-store-monitor",
				"X-GitHub-Api-Version": "2022-11-28",
			},
			body: JSON.stringify({ ref: "main", inputs: { notify: true, cloudflare: true } }),
		});
		if (!response.ok) throw Error("GitHub dispatch failed: HTTP " + response.status);
		console.log("Store monitor dispatched", new Date(event.scheduledTime).toISOString());
	},
};
