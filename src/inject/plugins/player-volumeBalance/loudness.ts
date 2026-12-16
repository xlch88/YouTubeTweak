import { enqueueOpusCluster } from "../../shared/opus";

// BS.1770 K-weighting at 48 kHz. Keep filter state across Opus packets and clusters.
class Channel {
	x1 = 0;
	x2 = 0;
	y1 = 0;
	y2 = 0;
	z1 = 0;
	z2 = 0;

	filter(x: number) {
		const y =
			1.53512485958697 * x -
			2.69169618940638 * this.x1 +
			1.19839281085285 * this.x2 +
			1.69065929318241 * this.y1 -
			0.73248077421585 * this.y2;
		const z = y - 2 * this.y1 + this.y2 + 1.99004745483398 * this.z1 - 0.99007225036621 * this.z2;
		this.x2 = this.x1;
		this.x1 = x;
		this.y2 = this.y1;
		this.y1 = y;
		this.z2 = this.z1;
		this.z1 = z;
		return z;
	}
}

export class LoudnessMeter {
	private left = new Channel();
	private right = new Channel();
	private sums = new Float64Array(4);
	private blocks: number[] = [];
	samples = 0;

	push(left: Float32Array, right: Float32Array) {
		for (let i = 0; i < left.length; i++) {
			const l = this.left.filter(left[i]);
			const r = this.right.filter(right[i]);
			const slot = Math.floor(this.samples / 4800) % 4;
			this.sums[slot] += l * l + r * r;
			// 400 ms windows, 100 ms stride. Discard silence below -70 LUFS.
			if (++this.samples % 4800) continue;
			if (this.samples >= 19200) {
				const power = (this.sums[0] + this.sums[1] + this.sums[2] + this.sums[3]) / 19200;
				if (power > 10 ** ((-70 + 0.691) / 10)) this.blocks.push(power);
			}
			this.sums[(slot + 1) % 4] = 0;
		}
	}

	integrated() {
		if (!this.blocks.length) return null;
		const gate = this.blocks.reduce((sum, x) => sum + x, 0) / this.blocks.length / 10;
		let total = 0,
			count = 0;
		for (const power of this.blocks) {
			if (power < gate) continue;
			total += power;
			count++;
		}
		return count ? -0.691 + 10 * Math.log10(total / count) : null;
	}
}

type LoudnessMetadata = {
	trackAbsoluteLoudnessLkfs?: number;
	perceptualLoudnessDb?: number;
	loudnessTargetLkfs?: number;
	loudnessDb?: number;
};

export type AudioFormat = LoudnessMetadata & {
	itag: number;
	lastModified: string;
	contentLength?: string;
	approxDurationMs?: string;
	audioChannels?: number;
	mimeType: string;
	audioTrack?: { id: string };
};

export function selectedAudioFormat(formats: AudioFormat[], itag: number, request?: { itag: number; modified: number }, volume?: string) {
	// Original, DRC and dubbed tracks can all share the same itag.
	const candidates = formats.filter((f) => f.itag === (itag || request?.itag) && f.mimeType?.startsWith("audio/"));
	if (request && (!itag || itag === request.itag)) {
		const match = candidates.find((f) => f.lastModified === String(request.modified));
		if (match) return match;
	}
	if (itag && candidates.length === 1) return candidates[0];
	// Stats report the active track to one decimal before the first SABR request.
	const content = volume?.match(/cont\.\s*(-?\d+(?:\.\d+)?)\s*dB/i);
	if (itag && content) {
		const matching = candidates.filter(
			(f) => typeof f.trackAbsoluteLoudnessLkfs === "number" && Math.abs(f.trackAbsoluteLoudnessLkfs - Number(content[1])) <= 0.051,
		);
		if (matching.length === 1) return matching[0];
	}
}

export function playerLoudness(config?: LoudnessMetadata, format?: LoudnessMetadata) {
	for (const source of [format, config]) {
		if (!source) continue;
		for (const value of [source.trackAbsoluteLoudnessLkfs, source.perceptualLoudnessDb]) {
			if (typeof value === "number" && value >= -70 && value <= 12) return value;
		}
		const target = source.loudnessTargetLkfs ?? config?.loudnessTargetLkfs;
		if (typeof source.loudnessDb === "number" && typeof target === "number") {
			const value = source.loudnessDb + target;
			if (value >= -70 && value <= 12) return value;
		}
	}
}

export function balanceDb(lufs: number) {
	return Math.min(14, -16 - lufs);
}

export function balanceLabel(lufs: number) {
	const multiplier = 10 ** (balanceDb(lufs) / 20);
	const value = multiplier.toFixed(multiplier < 0.1 || (multiplier !== 1 && multiplier.toFixed(1) === "1.0") ? 2 : 1);
	return (Number(value) === 1 ? "" : multiplier > 1 ? "↑ " : "↓ ") + value + "x";
}

export function balanceGain(lufs: number, slider: number, mediaVolume: number) {
	if (!Number.isFinite(lufs) || !(slider > 0 && slider <= 100 && mediaVolume > 0)) return 1;
	// Remove the player's own attenuation without moving its volume slider.
	return (10 ** (balanceDb(lufs) / 20) * (slider / 100)) / mediaVolume;
}

export async function measureTrack(clusters: AsyncIterable<Uint8Array<ArrayBuffer>>, durationMs: number, signal: AbortSignal) {
	const meter = new LoudnessMeter();
	let failed = false;
	const decoder = new AudioDecoder({
		output(frame) {
			try {
				if (frame.sampleRate !== 48000 || frame.numberOfChannels !== 2) {
					failed = true;
					return;
				}
				const left = new Float32Array(frame.numberOfFrames);
				const right = new Float32Array(frame.numberOfFrames);
				frame.copyTo(left, { planeIndex: 0, format: "f32-planar" });
				frame.copyTo(right, { planeIndex: 1, format: "f32-planar" });
				meter.push(left, right);
			} catch {
				failed = true;
			} finally {
				frame.close();
			}
		},
		error() {
			failed = true;
		},
	});
	function close() {
		if (decoder.state !== "closed") decoder.close();
	}
	signal.addEventListener("abort", close, { once: true });
	try {
		decoder.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 2 });
		for await (const cluster of clusters) {
			signal.throwIfAborted();
			if (!enqueueOpusCluster(decoder, cluster, 0)) return null;
			await decoder.flush();
			if (failed) return null;
		}
		// Never cache a partial measurement. Opus padding can extend the final packet.
		return Math.abs(meter.samples / 48 - durationMs) < 100 ? meter.integrated() : null;
	} finally {
		signal.removeEventListener("abort", close);
		close();
	}
}
