import { mount } from "../inject/plugins/other-metronome/index";
import styles from "../inject/plugins/other-metronome.scss?inline";

export type StartMetronome = (
	chain: Parameters<typeof mount>[0],
	player: Parameters<typeof mount>[1],
	signal: AbortSignal,
	close: () => void,
) => ReturnType<typeof mount>;

function register(request: string, labels: Record<string, string>) {
	const messages = { ...__METRONOME_MESSAGES__, ...labels };
	const start: StartMetronome = (chain, player, signal, close) => {
		const style = document.createElement("style");
		style.textContent = styles;
		document.head.append(style);
		signal.addEventListener("abort", () => style.remove(), { once: true });
		return mount(chain, player, signal, close, messages);
	};
	document.dispatchEvent(new CustomEvent("yttweak-metronome-" + request, { detail: start }));
}

if (__PRELOAD_METRONOME__) {
	if (window === window.top && location.hostname === "www.youtube.com") {
		document.addEventListener("yttweak-load-metronome", (event) => {
			if (!(event instanceof CustomEvent) || typeof event.detail !== "string") return;
			try {
				const { request, labels } = JSON.parse(event.detail);
				if (typeof request === "string") register(request, labels);
			} catch {
				// Ignore unrelated page events.
			}
		});
	}
} else {
	const script = document.currentScript as HTMLScriptElement | null;
	if (script?.isConnected && script.dataset.request) register(script.dataset.request, JSON.parse(script.dataset.messages!));
}
