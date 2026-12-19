import type { MetronomeMessages } from "../../../../build/injectMessages";
import { watchVideoId } from "../../../util/watchVideoId";
import type { AudioChain } from "../../shared/audio";
import type { videoPlayer } from "../../shared/player";
import { createPanel } from "./panel";
import { alignPulse, beatShift, detectTempo, guessMeter, meters, playbackFactor, playbackOffset, type Onset, type Segment } from "./tempo";
import { createTicks } from "./ticks";
import { observeAudio } from "./webm";

export function mount(
	chain: AudioChain,
	player: NonNullable<typeof videoPlayer.player>,
	signal: AbortSignal,
	onClose: () => void,
	i18n: MetronomeMessages,
) {
	const { video, context: ctx, source } = chain;
	const segmentsFor = observeAudio(signal, player);
	const { panel, label, status, arm, dots, volume, meter, division, speed, first, mute } = createPanel(i18n, signal, onClose);
	let videoId = "",
		segments: Segment[] = [];

	const fft = ctx.createAnalyser();
	fft.fftSize = 2048;
	fft.smoothingTimeConstant = 0;
	const bins = new Float32Array(fft.frequencyBinCount);
	const prev = new Float32Array(300);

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

	function updateVolume() {
		volume.title = volume.value + "%";
		volume.style.setProperty("--level", volume.value + "%");
		output.gain.setTargetAtTime(sound ? Number(volume.value) * 0.009 : 0, ctx.currentTime, 0.004);
	}
	output.gain.value = 0;
	volume.oninput = updateVolume;
	updateVolume();
	const hits = new Set<AudioBufferSourceNode>();
	function strike(kind: number, when: number) {
		const hit = ctx.createBufferSource();
		hit.buffer = ticks[kind];
		hit.connect(output);
		hits.add(hit);
		hit.onended = () => {
			hits.delete(hit);
			hit.disconnect();
		};
		hit.start(when);
		return hit;
	}

	function showAutoMeter(signature: string) {
		meter.options[0].textContent = "✧ " + signature;
		meter.options[0].setAttribute("aria-label", i18n.metronome_auto + " " + signature);
	}
	function resetMeter() {
		signature = meter.value || "4/4";
		showAutoMeter("4/4");
		matches = offset = 0;
		candidate = "";
		manualStart = false;
		first.setAttribute("aria-pressed", "false");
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
		click?.stop();
		beats = undefined;
		origin = video.currentTime;
		offset = 0;
		manualStart = true;
		first.setAttribute("aria-pressed", "true");
		next = 0;
	};
	mute.onclick = () => {
		sound = !sound;
		mute.setAttribute("aria-pressed", String(!sound));
		updateVolume();
		if (!sound) click?.stop();
	};

	function showPending(description: string) {
		label.textContent = "...";
		label.setAttribute("aria-label", description);
		status.removeAttribute("title");
	}

	function reset() {
		click?.stop();
		beats = undefined;
		frames.length = 0;
		prev.fill(0);
		resetMeter();
		checked = -1;
		next = locked = bpm = origin = last = pendingTempo = 0;
		showPending(i18n.metronome_waiting);
		dots.replaceChildren();
		arm.style.transform = "";
	}
	let buffered = false;
	let calibration = 0;
	let beats: number[] | undefined;
	let activeDot: Element | undefined;
	function update() {
		const t = video.currentTime,
			rate = video.playbackRate;
		if (video.paused || video.seeking || video.readyState < 3 || t < last || t - last > 0.3) {
			click?.stop();
			next = 0;
			if (video.seeking || t < last || t - last > 0.3) reset();
			last = t;
			if (!bpm && label.textContent !== "...") showPending(i18n.metronome_waiting);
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
			const segment = segments.find((s) => s.start <= t && t < s.end);
			const cached = segment?.grid;
			// A short live sample can miss alternate beats. Allow a longer fit to correct it.
			let result = cached ?? detectTempo(frames, true);
			if (!cached && result && bpm && t - frames[0][0] < 20) result = alignPulse(result, [bpm, 0, origin], t);
			const confirmed =
				result && result[1] > 11 && ((!bpm && cached) || Math.abs(result[0] - bpm) < 2 || Math.abs(result[0] - pendingTempo) < 1);
			pendingTempo = result && result[1] > 11 ? result[0] : 0;
			if (confirmed && result) {
				locked = t;
				const [tempo, , phase] = result;
				if (!bpm || Math.abs(tempo - bpm) >= 2) {
					click?.stop();
					calibration = 0;
					bpm = tempo;
					origin = phase;
					resetMeter();
					next = 0;
				} else {
					const beat = Math.round(((t - origin) * bpm) / 60);
					const predicted = origin + (beat * 60) / bpm;
					const observed = phase + (Math.round(((predicted - phase) * tempo) / 60) * 60) / tempo;
					// Limit the change in actual click time, including any change of beat map.
					const transition =
						!manualStart && beats !== segment?.beats
							? beatShift(beats, predicted, 60 / bpm) - beatShift(segment?.beats, observed, 60 / tempo)
							: 0;
					bpm += (cached ? 1 : 0.45) * (tempo - bpm);
					// A weak passage has no new timing information. Keep the last
					// measured offset until the playback graph provides a better one.
					calibration = cached && !manualStart ? playbackOffset(frames, phase, 60 / tempo, segment?.beats, calibration) : 0;
					// A syncopated fill must not move the next click by half a beat.
					const error = observed - predicted - transition + calibration;
					const correction = manualStart || Math.abs(error) > (0.35 * 60) / bpm ? 0 : Math.max(-0.018, Math.min(0.018, error));
					origin = predicted + transition + correction - (beat * 60) / bpm;
				}
				beats = manualStart ? undefined : segment?.beats;
				if (!meter.value && !manualStart) {
					const guess = guessMeter(frames, origin, 60 / (bpm * playbackFactor(bpm, rate, factor)));
					const key = guess ? guess.signature + ":" + guess.offset : "";
					matches = key === candidate ? matches + 1 : 1;
					candidate = key;
					if (guess && matches >= 3) {
						signature = guess.signature;
						offset = guess.offset;
						showAutoMeter(signature);
					}
				}
				buffered = !!cached;
			} else if (t - locked > 5) bpm = 0;
		}
		if (!bpm) {
			if (label.getAttribute("aria-label") !== i18n.metronome_listening) {
				showPending(i18n.metronome_listening);
				dots.replaceChildren();
				arm.style.transform = "";
			}
			return;
		}
		const basePeriod = 60 / bpm;
		const period = basePeriod / playbackFactor(bpm, rate, factor);
		const beat = (t - origin - beatShift(beats, t, basePeriod)) / period;
		const { count, unit, accents } = meters[signature];
		const parts = +division.value || unit;
		const position = (beat - offset) * unit;
		const active = ((Math.floor(position) % count) + count) % count;
		const tempo = String(Number(((60 * rate) / period).toFixed(1)));
		if (label.textContent !== tempo || t === checked) {
			label.textContent = tempo;
			label.removeAttribute("aria-label");
			const ahead = buffered ? Math.floor(segments.reduce((end, s) => Math.max(end, s.end), t) - t) : 0;
			status.title = rate + "×" + (ahead > 0 ? " · +" + ahead + "″" : "");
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
		const n = Math.ceil(((renderTime - origin - beatShift(beats, renderTime, basePeriod)) * parts) / period);
		const target = origin + (n * period) / parts;
		const whenInVideo = target + beatShift(beats, target, basePeriod);
		const delay = (whenInVideo - renderTime) / rate;
		if (sound && +volume.value && delay >= 0 && delay < Math.min(0.065, (period / rate / parts) * 0.8) && renderTime >= next) {
			next = whenInVideo + (0.35 * period) / parts;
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
		panel.hidden = player.classList.contains("ad-showing") || !videoId || videoId !== watchVideoId(location.href);
		if (!panel.hidden && !video.paused && !video.ended) {
			last = video.currentTime;
			timer = window.setInterval(update, 10);
		} else if (!bpm) showPending(i18n.metronome_waiting);
	}
	for (const event of ["playing", "pause", "ended", "ratechange"]) video.addEventListener(event, followPlayback, { signal });
	video.addEventListener("seeking", reset, { signal });
	const adObserver = new MutationObserver(() => {
		if (player.classList.contains("ad-showing") !== panel.hidden) followPlayback();
	});

	signal.addEventListener(
		"abort",
		() => {
			window.clearInterval(timer);
			adObserver.disconnect();
			for (const hit of hits) {
				hit.onended = null;
				hit.stop();
				hit.disconnect();
			}
			hits.clear();
			output.disconnect();
			source.disconnect(fft);
		},
		{ once: true },
	);
	source.connect(fft);
	output.connect(ctx.destination);
	adObserver.observe(player, { attributes: true, attributeFilter: ["class"] });
	return (id: string) => {
		if (videoId !== id) {
			videoId = id;
			segments = segmentsFor(id);
			reset();
		}
		followPlayback();
	};
}
