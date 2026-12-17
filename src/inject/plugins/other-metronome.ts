import { watchVideoId } from "../../util/watchVideoId";
import { i18n } from "../i18n";
import { getAudioChain } from "../shared/audio";
import { videoPlayer } from "../shared/player";
import { createWidget, type WidgetTarget } from "../shared/widget";
import wirelessRedstone from "../wirelessRedstone";
import type { StartMetronome } from "../../entrypoints/metronome";

let loadingId = "";
let failures = 0;
let binding: AbortController | undefined;
let resetTrack: ReturnType<StartMetronome> | undefined;

function unmount(reason?: "disabled") {
	if (reason === "disabled") loadingId = "";
	binding?.abort();
	binding = undefined;
	resetTrack = undefined;
}

function requestScript(signal: AbortSignal, done: (start?: StartMetronome) => void) {
	const request = crypto.randomUUID();
	const ready = "yttweak-metronome-" + request;
	const timeout = window.setTimeout(() => {
		cancel();
		done();
	}, 10000);
	function cancel() {
		window.clearTimeout(timeout);
		document.removeEventListener(ready, receive);
		signal.removeEventListener("abort", cancel);
		wirelessRedstone.send("loadMetronome", null);
	}
	function receive(event: Event) {
		signal.removeEventListener("abort", cancel);
		window.clearTimeout(timeout);
		done((event as CustomEvent<StartMetronome>).detail);
	}
	signal.addEventListener("abort", cancel, { once: true });
	document.addEventListener(ready, receive, { once: true });
	wirelessRedstone.send("loadMetronome", request);
}

function mount({ id, video, player, playerSignal }: WidgetTarget) {
	if (resetTrack) return resetTrack(id);
	// Player controls can be rebuilt on the same video. Only a new video or an explicit retry resets failures.
	if (loadingId !== id) {
		unmount();
		loadingId = id;
		failures = 0;
	}
	if (binding) return;
	binding = new AbortController();
	const { signal } = binding;
	playerSignal?.addEventListener("abort", () => unmount(), { signal, once: true });

	if (failures >= 2) return showLoadError(signal);
	requestScript(signal, (start) => {
		if (signal.aborted) return;
		if (location.pathname !== "/watch" || watchVideoId(location.href) !== id || !video.isConnected || videoPlayer.videoStream !== video)
			return unmount();
		if (typeof start !== "function") {
			failures++;
			if (failures >= 2) return showLoadError(signal);
			const retry = window.setTimeout(() => {
				if (signal.aborted) return;
				unmount();
				widget.videoSrcChange();
			}, 1000);
			signal.addEventListener("abort", () => window.clearTimeout(retry), { once: true });
			return;
		}
		failures = 0;
		try {
			const chain = getAudioChain(video);
			if (!chain) return unmount();
			if (chain.context.state === "suspended") void chain.context.resume().catch(console.warn);
			resetTrack = start(chain, player, signal, () => {
				widget.disable();
				wirelessRedstone.send("setConfig", { settings: { "other.widgets.metronome": false } });
			});
			resetTrack(id);
		} catch (error) {
			unmount();
			console.warn("[YTTweak] Metronome initialization failed", error);
		}
	});
}

function showLoadError(signal: AbortSignal) {
	const notice = document.createElement("div");
	notice.className = "yttweak-load-error";
	notice.setAttribute("role", "alert");
	const message = document.createElement("span");
	message.textContent = "♫ " + i18n.extension_unavailable;
	const retry = document.createElement("button");
	retry.type = "button";
	retry.textContent = i18n.retry_translation;
	retry.addEventListener(
		"click",
		() => {
			unmount();
			failures = 0;
			widget.videoSrcChange();
		},
		{ signal },
	);
	const dismiss = document.createElement("button");
	dismiss.type = "button";
	dismiss.textContent = "×";
	dismiss.setAttribute("aria-label", i18n.close);
	dismiss.onclick = () => notice.remove();
	notice.append(message, retry, dismiss);
	document.body.append(notice);
	signal.addEventListener("abort", () => notice.remove(), { once: true });
}

const widget = createWidget("other.widgets.metronome", mount, unmount);
export default { "other.widgets.metronome": widget };
