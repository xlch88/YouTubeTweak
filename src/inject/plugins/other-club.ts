import { palettes } from "../../util/visualizer";
import { framePalette } from "../util/framePalette";
import config from "../config";
import { getAudioChain } from "../shared/audio";
import { createWidget, type WidgetTarget } from "../shared/widget";

let binding: AbortController | undefined;

function unmount() {
	binding?.abort();
	binding = undefined;
}

function mount({ video, player, playerSignal }: WidgetTarget) {
	if (binding) return;

	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	const chain = getAudioChain(video);
	if (!ctx || !chain) return;
	binding = new AbortController();
	const { signal } = binding;
	playerSignal?.addEventListener("abort", unmount, { once: true, signal });
	canvas.className = "yttweak-club";
	canvas.setAttribute("aria-hidden", "true");
	player.append(canvas);

	const { source, context } = chain;
	const fft = context.createAnalyser();
	fft.fftSize = 4096;
	fft.smoothingTimeConstant = 0.6;
	fft.minDecibels = -85;
	fft.maxDecibels = -15;
	source.connect(fft);
	const bins = new Uint8Array(fft.frequencyBinCount);
	// Keep the low bands distinct even when several logarithmic edges land in the same bin.
	const edges = [Math.max(1, Math.round((35 * fft.fftSize) / context.sampleRate))];
	const levels = new Float32Array(56);
	const peaks = new Float32Array(levels.length);
	for (let i = 1; i <= levels.length; i++) {
		const hz = 35 * (15000 / 35) ** (i / levels.length);
		edges.push(Math.min(bins.length, Math.max(edges[i - 1] + 1, Math.round((hz * fft.fftSize) / context.sampleRate))));
	}

	canvas.width = 1120;
	canvas.height = 630;
	let inverse: CanvasRenderingContext2D | undefined;
	let spectrum: CanvasGradient;
	let aspect = 16 / 9;
	let lights: CanvasGradient[];
	let palette = "";
	let sampleAt = 0;
	let colors = palettes.neon;
	let transition: { from: string[]; start: number } | undefined;
	let sampler: CanvasRenderingContext2D | null | undefined;
	const setColors = (colors: string[]) => {
		spectrum = ctx.createLinearGradient(0, 0, 1120, 0);
		colors.forEach((color, i) => spectrum.addColorStop(i / (colors.length - 1), color));
		lights = [colors[0], colors[3]].map((color) => {
			const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 600);
			glow.addColorStop(0, color);
			glow.addColorStop(1, "transparent");
			return glow;
		});
	};

	// Read a tiny frame outside the display canvas.
	const sampleColors = (now: number) => {
		if (sampler === undefined) {
			const sample = document.createElement("canvas");
			sample.width = 32;
			sample.height = 18;
			sampler = sample.getContext("2d", { willReadFrequently: true });
		}
		if (!sampler || video.readyState < 2) return;
		let pixels: Uint8ClampedArray;
		try {
			sampler.drawImage(video, 0, 0, 32, 18);
			pixels = sampler.getImageData(0, 0, 32, 18).data;
		} catch {
			// A cross-origin frame taints the sampler. Keep the preset until the source changes.
			sampler = null;
			return;
		}
		const next = framePalette(pixels, 32);
		if (!next || next.every((color, i) => color === colors[i])) return;
		transition = { from: colors, start: now };
		colors = next;
	};
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const size = new ResizeObserver(([{ contentRect }]) => {
		if (!contentRect.width || !contentRect.height) return;
		aspect = contentRect.width / contentRect.height;
	});
	size.observe(canvas);
	let frame = 0,
		last = 0,
		sway = 0,
		bass = 0,
		average = 0;

	const clearMotion = () => {
		video.classList.remove("yttweak-club-active");
		video.style.removeProperty("--club-zoom");
		video.style.removeProperty("--club-roll");
		video.style.removeProperty("--club-drift");
	};

	const stop = () => {
		cancelAnimationFrame(frame);
		frame = last = sway = bass = average = 0;
		levels.fill(0);
		peaks.fill(0);
		canvas.hidden = true;
		if (inverse) inverse.canvas.hidden = true;
		clearMotion();
	};

	const draw = (now: number) => {
		frame = requestAnimationFrame(draw);
		if (now - last < 1000 / 60 - 1) return;
		const dt = Math.min(0.08, (now - last) / 1000);
		last = now;
		fft.getByteFrequencyData(bins);
		let low = 0;
		for (let i = 0; i < levels.length; i++) {
			let max = 0;
			for (let j = edges[i]; j < edges[i + 1]; j++) max = Math.max(max, bins[j]);
			const level = (max / 255) ** 2;
			if (i < 8) low += level / 8;
			levels[i] = Math.max(level, levels[i] - dt * 1.7);
			peaks[i] = Math.max(levels[i], peaks[i] - dt * 0.58);
		}
		// Follow bass attacks relative to the recent floor so sustained bass leaves room for the next kick.
		average += (low - average) * (1 - Math.exp(-dt * 3));
		bass = Math.max(bass * Math.exp(-dt * 7), Math.min(1, Math.max(0, low - average) * 4));
		const t = video.currentTime;
		ctx.clearRect(0, 0, 1120, 630);
		const settings = config.getAll();
		const selected = settings["other.widgets.club.palette"];
		if (selected !== palette) {
			palette = selected;
			sampleAt = 0;
			transition = undefined;
			// Only the spectrum blends with the backdrop. Keep the light layer in normal mode.
			if (selected === "invert") {
				if (!inverse) {
					const layer = document.createElement("canvas");
					layer.className = "yttweak-club inverse";
					layer.setAttribute("aria-hidden", "true");
					layer.width = canvas.width;
					layer.height = canvas.height;
					inverse = layer.getContext("2d") ?? undefined;
					if (inverse) canvas.after(layer);
				}
				colors = palettes.neon;
			} else {
				inverse?.canvas.remove();
				inverse = undefined;
				if (selected !== "auto") colors = palettes[selected];
			}
			setColors(colors);
		}
		if (transition) {
			const progress = Math.min(1, (now - transition.start) / 900);
			if (progress === 1) {
				setColors(colors);
				transition = undefined;
			} else {
				const weight = (progress * progress * (3 - 2 * progress) * 100).toFixed(2);
				const { from } = transition;
				setColors(colors.map((color, i) => `color-mix(in oklab, ${from[i]}, ${color} ${weight}%)`));
			}
		}
		if (selected === "auto" && now >= sampleAt) {
			sampleAt = now + 1500;
			sampleColors(now);
		}
		const energy = Math.min(1, average * 2 + bass);
		if (!reduced.matches && settings["other.widgets.club.motion"]) {
			video.classList.toggle("yttweak-club-active", true);
			// Let the camera coast between kicks while the zoom responds immediately.
			sway += (Math.sqrt(energy) - sway) * (1 - Math.exp(-dt * 4));
			const roll = (4.4 * Math.sin(t * 1.85) + 1.6 * Math.sin(t * 3.7 + 0.8)) * sway;
			const x = 2.8 * Math.sin(t * 1.43) * sway;
			const y = 1.9 * Math.sin(t * 2.65 + 0.5) * sway;
			// Cover the corners of the moving frame, including portrait videos.
			const margin = Math.abs(Math.sin((roll * Math.PI) / 180)) * Math.max(aspect, 1 / aspect);
			video.style.setProperty("--club-zoom", String(1 + margin * 1.06 + sway * 0.06 + bass * 0.1));
			video.style.setProperty("--club-roll", roll + "deg");
			video.style.setProperty("--club-drift", x + "% " + y + "%");
		} else if (video.classList.contains("yttweak-club-active")) {
			clearMotion();
		}
		const glow = settings["other.widgets.club.glow"];
		canvas.classList.toggle("glow", glow);
		const spots = settings["other.widgets.club.spots"] && !reduced.matches;
		if (glow || spots) {
			for (let side = 0; side < 2; side++) {
				ctx.save();
				if (side) {
					ctx.translate(1120, 0);
					ctx.scale(-1, 1);
				}
				ctx.translate(48, 630);
				ctx.fillStyle = lights[side];
				ctx.globalAlpha = reduced.matches ? 0.32 : energy * 0.64;
				if (glow) ctx.fillRect(-48, -600, 648, 600);
				ctx.rotate(0.72 + 0.43 * Math.sin(t * 1.2 + side));
				for (let ray = 0; spots && ray < 5; ray++) {
					ctx.globalAlpha = energy * (ray % 2 ? 0.21 : 0.45);
					ctx.beginPath();
					ctx.moveTo(0, 0);
					ctx.lineTo(-9, -600);
					ctx.lineTo(24, -600);
					ctx.fill();
					ctx.rotate(0.13);
				}
				ctx.restore();
			}
		}

		const bars = inverse ?? ctx;
		if (inverse) inverse.clearRect(0, 0, 1120, 630);
		const direction = settings["other.widgets.club.direction"];
		const paired = direction === "top-bottom" || direction === "left-right";
		const sideways = direction === "left" || direction === "right" || direction === "left-right";
		const depth = sideways ? 1120 : 630;
		const barHeight = ((settings["other.widgets.club.height"] / 100) * depth) / (paired ? 2 : 1);
		bars.save();
		if (sideways) bars.transform(0, 630 / 1120, -1, 0, 0, 0);
		else bars.translate(0, 630);
		bars.fillStyle = inverse ? "#fff" : spectrum;
		bars.globalAlpha = inverse ? 1 : 0.83;
		const style = settings["other.widgets.club.style"];
		// Mirror the same analyser frame across the centre of the player.
		for (let side = 0; side < (paired ? 2 : 1); side++) {
			if (side === 1 || direction === "right" || direction === "top") {
				bars.translate(0, -depth);
				bars.scale(1, -1);
			}
			if (style === "wave") {
				bars.beginPath();
				bars.moveTo(0, 0);
			}
			for (let i = -levels.length; i < levels.length; i++) {
				const x = (i + levels.length) * 10 + 5;
				const band = i < 0 ? -i - 1 : i;
				const h = levels[band] ** 0.72 * barHeight;
				if (style === "wave") {
					bars.lineTo(x, -h);
					continue;
				}
				if (style === "bars") bars.fillRect(x - 3, -h, 6, h);
				else if (style === "dots") {
					bars.beginPath();
					for (let y = 6; y <= h; y += 9) {
						bars.moveTo(x + 3, 3 - y);
						bars.arc(x, 3 - y, 3, 0, 2 * Math.PI);
					}
					bars.fill();
				} else {
					for (let y = 5; y <= h; y += 6) bars.fillRect(x - 3, -y, 6, 4);
				}
				if (peaks[band] > 0.02) bars.fillRect(x - 3, -Math.min(barHeight, peaks[band] ** 0.72 * barHeight + 8), 6, 2);
			}
			if (style === "wave") {
				bars.lineTo(1120, 0);
				bars.fill();
			}
		}
		bars.restore();
	};

	const update = () => {
		if (video.ended || !video.currentSrc || player.classList.contains("ad-showing")) return stop();
		if (video.paused || video.readyState < 3 || document.hidden) {
			cancelAnimationFrame(frame);
			frame = 0;
			return;
		}
		if (frame) return;
		if (context.state === "suspended") void context.resume().catch(console.warn);
		canvas.hidden = false;
		if (inverse) inverse.canvas.hidden = false;
		frame = requestAnimationFrame(draw);
	};
	video.addEventListener(
		"loadedmetadata",
		() => {
			sampler = undefined;
			palette = "";
		},
		{ signal },
	);
	const ads = new MutationObserver(update);
	ads.observe(player, { attributes: true, attributeFilter: ["class"] });
	document.addEventListener("visibilitychange", update, { signal });
	video.addEventListener("playing", update, { signal });
	for (const event of ["pause", "waiting"]) video.addEventListener(event, update, { signal });
	for (const event of ["ended", "emptied"]) video.addEventListener(event, stop, { signal });
	signal.addEventListener(
		"abort",
		() => {
			stop();
			ads.disconnect();
			size.disconnect();
			source.disconnect(fft);
			canvas.remove();
			inverse?.canvas.remove();
		},
		{ once: true },
	);
	update();
}

export default { "other.widgets.club": createWidget("other.widgets.club", mount, unmount) };
