export function watchVideoId(url?: string) {
	if (!url) return "";
	const shorts = /^https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})\/?(?:[?#]|$)/.exec(url);
	if (shorts) return shorts[1];
	if (!/^https:\/\/(www|m)\.youtube\.com\/watch\?/.test(url)) return "";
	const id = new URL(url).searchParams.get("v") || "";
	return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : "";
}
