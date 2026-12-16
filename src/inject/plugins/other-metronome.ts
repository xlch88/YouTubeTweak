import { i18n } from "../i18n";
import { watchVideoId } from "../../util/watchVideoId";
import config from "../config";
import { ensureAudioChain, type AudioChain } from "../shared/audio";
import { videoPlayer } from "../shared/player";
import type { Plugin } from "../types";
import { createPanel } from "./other-metronome/panel";
import { alignPulse, detectTempo, guessMeter, meters, playbackOffset, type Onset, type Segment } from "./other-metronome/tempo";
import { createTicks } from "./other-metronome/ticks";
import { observeAudio } from "./other-metronome/webm";

let enabled: AbortController | undefined;
let binding: AbortController | undefined;
let boundVideo: HTMLVideoElement | null = null;
let getSegments: ReturnType<typeof observeAudio> | undefined;
let resetTrack: ((id: string) => void) | undefined;

function unmount() {
	binding?.abort();
	binding = undefined;
	boundVideo = null;
	resetTrack = undefined;
}

function disable() {
	enabled?.abort();
	enabled = undefined;
	getSegments = undefined;
	unmount();
}

async function sync() {
	const { videoStream: video, player } = videoPlayer;
	const id = watchVideoId(location.href);
	if (!enabled || !getSegments || !id || location.pathname !== "/watch" || !player || !video?.isConnected)
		return unmount();
	if (video === boundVideo) {
		resetTrack?.(id);
		return;
	}
	unmount();
	boundVideo = video;
	binding = new AbortController();
	const { signal } = binding;
	const chain = await ensureAudioChain(video);
	if (signal.aborted) return;
	if (!chain) {
		unmount();
		return;
	}
	resetTrack = mount(chain, getSegments, signal);
	resetTrack(watchVideoId(location.href));
}

export default {
	"other.widgets.metronome": {
		enable() {
			if (enabled || window.top !== window || location.hostname !== "www.youtube.com") return;
			enabled = new AbortController();
			getSegments = observeAudio(enabled.signal);
			document.addEventListener("yt-navigate-finish", sync, { signal: enabled.signal });
			void sync();
		},
		disable,
		initPlayer(signal) {
			signal.addEventListener("abort", unmount, { once: true });
			return sync();
		},
		videoSrcChange: sync,
	},
} satisfies Record<string, Plugin>;

function mount(chain: AudioChain, segmentsFor: ReturnType<typeof observeAudio>, signal: AbortSignal) {
	const { video, context: ctx, source } = chain;
	const { panel, label, status, arm, dots, volume, meter, division, speed, first, mute, preview } = createPanel(i18n, signal, () => {
		disable();
		config.set("other.widgets.metronome", false);
	});
	let videoId = "",
		segments: Segment[] = [];

	const fft = ctx.createAnalyser();
	fft.fftSize = 2048;
	fft.smoothingTimeConstant = 0;
	const bins = new Float32Array(fft.frequencyBinCount);
	const prev = new Float32Array(300);
	source.connect(fft);
	const frames: Onset[] = [];
	function sample(time: number) {
		fft.getFloatFrequencyData(bins);
		let flux = 0,
			bass = 0;
		for (let i = 1; i < prev.length; i++) {
			const power = 10 ** (bins[i] / 35);
			flux += Math.max(0, power - prev[i]) * (i < 9 ? 4 : 1);
			if (i < 7) bass += power;
			prev[i] = power;
		}
		frames.push([time, flux, bass]);
	}

	let bpm = 0,
		origin = 0,
		signature = "4/4",
		offset = 0,
		manualStart = false,
		candidate = "",
		matches = 0,
		factor = 1,
		sound = true,
		next = 0,
		last = 0,
		checked = -1,
		click: AudioBufferSourceNode | undefined,
		locked = 0,
		pendingTempo = 0;

	const ticks = createTicks(ctx);
	const output = ctx.createGain();
	output.connect(ctx.destination);
	function updateVolume() {
		volume.title = i18n.metronome_volume + " " + volume.value + "%";
		output.gain.setTargetAtTime(sound ? Number(volume.value) * 0.009 : 0, ctx.currentTime, 0.004);
	}
	output.gain.value = 0;
	volume.oninput = updateVolume;
	updateVolume();
	function strike(kind: number, when: number) {
		const hit = ctx.createBufferSource();
		hit.buffer = ticks[kind];
		hit.connect(output);
		hit.start(when);
		return hit;
	}
	let previewHit: AudioBufferSourceNode | undefined;
	preview.onclick = async () => {
		if (!sound || !+volume.value) return;
		await ctx.resume();
		if (signal.aborted) return;
		previewHit?.stop();
		strike(3, ctx.currentTime);
		previewHit = strike(1, ctx.currentTime + 0.45);
	};

	function resetMeter() {
		signature = meter.value || "4/4";
		meter.options[0].textContent = i18n.metronome_auto + " · 4/4";
		matches = offset = 0;
		candidate = "";
		manualStart = false;
	}
	meter.onchange = resetMeter;
	speed.onclick = () => {
		factor = factor === 1 ? 0.5 : factor === 0.5 ? 2 : 1;
		resetMeter();
		speed.textContent = factor + "×";
		next = 0;
	};
	first.onclick = () => {
		if (!bpm) return;
		origin = video.currentTime;
		offset = 0;
		manualStart = true;
		next = 0;
	};
	mute.onclick = () => {
		sound = !sound;
		mute.setAttribute("aria-pressed", String(!sound));
		updateVolume();
		if (!sound) {
			click?.stop();
			previewHit?.stop();
		}
	};

	function reset() {
		click?.stop();
		frames.length = 0;
		prev.fill(0);
		resetMeter();
		checked = -1;
		next = locked = bpm = origin = last = pendingTempo = 0;
		label.textContent = "—";
		status.textContent = i18n.metronome_waiting;
		dots.replaceChildren();
		arm.style.transform = "";
	}
	let buffered = false;
	let activeDot: Element | undefined;
	function update() {
		const t = video.currentTime,
			rate = video.playbackRate;
		if (video.paused || video.seeking || video.readyState < 3 || t < last || t - last > 0.3) {
			click?.stop();
			next = 0;
			if (video.seeking || t < last || t - last > 0.3) reset();
			last = t;
			status.textContent = i18n.metronome_waiting;
			return;
		}
		if (t === last) return;
		last = t;
		// The graph renders ahead of playback. Timestamp the centre of the FFT window in media time.
		const renderTime = t + ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * rate;
		sample(renderTime - (fft.fftSize * rate) / (2 * ctx.sampleRate));
		while (frames[0][0] < t - 44) frames.shift();
		if (t - checked >= (bpm ? 1 : 0.5)) {
			checked = t;
			const cached = segments.find((s) => s.start <= t && t < s.end)?.grid;
			// A short live sample can miss alternate beats. Allow a longer fit to correct it.
			let result = cached ?? detectTempo(frames.filter((f) => f[0] >= t - 30), true);
			if (!cached && result && bpm && t - frames[0][0] < 20) result = alignPulse(result, [bpm, 0, origin], t);
			const confirmed =
				result && result[1] > 11 && ((!bpm && cached) || Math.abs(result[0] - bpm) < 2 || Math.abs(result[0] - pendingTempo) < 1);
			pendingTempo = result && result[1] > 11 ? result[0] : 0;
			if (confirmed && result) {
				locked = t;
				const [tempo, , phase] = result;
				if (!bpm || Math.abs(tempo - bpm) >= 2) {
					click?.stop();
					bpm = tempo;
					origin = phase;
					resetMeter();
					next = 0;
				} else {
					const beat = Math.round(((t - origin) * bpm) / 60);
					const predicted = origin + (beat * 60) / bpm;
					const observed = phase + (Math.round(((predicted - phase) * tempo) / 60) * 60) / tempo;
					bpm += (cached ? 1 : 0.45) * (tempo - bpm);
					// A syncopated fill must not move the next click by half a beat.
					const error = observed - predicted + (cached && !manualStart ? playbackOffset(frames, phase, 60 / tempo) : 0);
					const correction = manualStart || Math.abs(error) > (0.35 * 60) / bpm ? 0 : Math.max(-0.018, Math.min(0.018, error));
					origin = predicted + correction - (beat * 60) / bpm;
				}
				if (!meter.value && !manualStart) {
					const guess = guessMeter(frames, origin, 60 / (bpm * factor));
					const key = guess ? guess.signature + ":" + guess.offset : "";
					matches = key === candidate ? matches + 1 : 1;
					candidate = key;
					if (guess && matches >= 3) {
						signature = guess.signature;
						offset = guess.offset;
						meter.options[0].textContent = i18n.metronome_auto + " · " + signature;
					}
				}
				buffered = !!cached;
			} else if (t - locked > 5) bpm = 0;
		}
		if (!bpm) {
			if (status.textContent !== i18n.metronome_listening) {
				label.textContent = "—";
				status.textContent = i18n.metronome_listening;
				dots.replaceChildren();
				arm.style.transform = "";
			}
			return;
		}
		const period = 60 / (bpm * factor);
		const beat = (t - origin) / period;
		const { count, unit, accents } = meters[signature];
		const parts = +division.value || unit;
		const position = (beat - offset) * unit;
		const active = ((Math.floor(position) % count) + count) % count;
		const tempo = (bpm * factor * rate).toFixed(1);
		if (label.textContent !== tempo || t === checked) {
			label.textContent = tempo;
			const ahead = buffered ? Math.floor(segments.reduce((end, s) => Math.max(end, s.end), t) - t) : 0;
			status.textContent = "BPM · " + rate + "×" + (ahead > 0 ? " · +" + ahead + "s" : "");
		}
		arm.style.transform = "rotate(" + 32 * Math.cos(Math.PI * beat) + "deg)";
		if (!dots.childElementCount || dots.dataset.signature !== signature) {
			dots.dataset.signature = signature;
			dots.replaceChildren(
				...Array.from({ length: count }, (_, i) => {
					const dot = document.createElement("i");
					if (accents.includes(i)) dot.className = "group";
					return dot;
				}),
			);
		}
		if (activeDot !== dots.children[active]) {
			activeDot?.classList.remove("on");
			activeDot = dots.children[active];
			activeDot.classList.add("on");
		}
		const n = Math.ceil(((renderTime - origin) * parts) / period);
		const delay = (origin + (n * period) / parts - renderTime) / rate;
		if (sound && +volume.value && delay < Math.min(0.065, (period / rate / parts) * 0.8) && renderTime >= next) {
			next = origin + ((n + 0.35) / parts) * period;
			const when = ctx.currentTime + delay;
			const index = ((((n / parts - offset) * unit) % count) + count) % count;
			const accent = index === 0;
			const sub = n % parts !== 0;
			const secondary = accents.includes(index);
			click = strike(accent ? 3 : sub ? 4 : secondary ? 2 : Math.abs(n / parts) % 2, when);
		}
	}

	let timer: number | undefined;
	function followPlayback() {
		window.clearInterval(timer);
		click?.stop();
		next = 0;
		checked = -1;
		const player = videoPlayer.player;
		panel.hidden = !player || player.classList.contains("ad-showing") || !videoId || videoId !== watchVideoId(location.href);
		if (!panel.hidden && !video.paused && !video.ended) {
			last = video.currentTime;
			timer = window.setInterval(update, 10);
		} else status.textContent = i18n.metronome_waiting;
	}
	for (const event of ["playing", "pause", "ended", "ratechange"]) video.addEventListener(event, followPlayback, { signal });
	video.addEventListener("seeking", reset, { signal });
	const adObserver = new MutationObserver(() => {
		if (videoPlayer.player?.classList.contains("ad-showing") !== panel.hidden) followPlayback();
	});
	if (videoPlayer.player) adObserver.observe(videoPlayer.player, { attributes: true, attributeFilter: ["class"] });
	signal.addEventListener(
		"abort",
		() => {
			window.clearInterval(timer);
			adObserver.disconnect();
			click?.stop();
			previewHit?.stop();
			source.disconnect(fft);
			output.disconnect();
		},
		{ once: true },
	);
	return (id: string) => {
		if (videoId !== id) {
			videoId = id;
			segments = segmentsFor(id);
			reset();
		}
		followPlayback();
	};
}
