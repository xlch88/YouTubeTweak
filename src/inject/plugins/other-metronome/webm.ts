import { enqueueOpusCluster } from "../../shared/opus";
import { watchVideoId } from "../../../util/watchVideoId";
import { addSegment, type Onset, type Segment } from "./tempo";
import type { videoPlayer } from "../../shared/player";

async function decodeCluster(data: Uint8Array<ArrayBuffer>, offset: number, signal: AbortSignal) {
	const frames: Onset[] = [];
	let low = 0,
		mid = 0,
		previous = [0, 0, 0];
	const decoder = new AudioDecoder({
		output(audio) {
			try {
				const pcm = new Float32Array(audio.numberOfFrames);
				audio.copyTo(pcm, { planeIndex: 0, format: "f32-planar" });
				for (let j = 0; j + 480 <= pcm.length; j += 480) {
					const energy = [0, 0, 0];
					for (let k = j; k < j + 480; k++) {
						low += 0.02 * (pcm[k] - low);
						mid += 0.2 * (pcm[k] - mid);
						energy[0] += low * low;
						energy[1] += (mid - low) ** 2;
						energy[2] += (pcm[k] - mid) ** 2;
					}
					const levels = energy.map((x) => Math.sqrt(x));
					const flux = levels.reduce((sum, x, b) => sum + Math.max(0, x - previous[b]) * (b === 0 ? 2 : 1), 0);
					previous = levels;
					frames.push([audio.timestamp / 1e6 + j / 48000, flux, levels[0]]);
				}
			} finally {
				audio.close();
			}
		},
		error() {},
	});
	function close() {
		if (decoder.state !== "closed") decoder.close();
	}
	signal.addEventListener("abort", close, { once: true });
	try {
		decoder.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 2 });
		if (!enqueueOpusCluster(decoder, data, offset)) return;
		await decoder.flush();
		return frames;
	} finally {
		signal.removeEventListener("abort", close);
		close();
	}
}

// Another extension may wrap our hook. In that case leave a passive forwarder without player or buffer references.
function interceptAppend(signal: AbortSignal, collect: ((buffer: SourceBuffer, data: BufferSource) => void) | undefined) {
	const append = SourceBuffer.prototype.appendBuffer;
	function observe(this: SourceBuffer, data: BufferSource) {
		const result = append.call(this, data);
		collect?.(this, data);
		return result;
	}
	SourceBuffer.prototype.appendBuffer = observe;
	signal.addEventListener(
		"abort",
		() => {
			collect = undefined;
			if (SourceBuffer.prototype.appendBuffer === observe) SourceBuffer.prototype.appendBuffer = append;
		},
		{ once: true },
	);
}

export function observeAudio(signal: AbortSignal, player: typeof videoPlayer.player) {
	const pending = new Set<number>();
	const segments: Segment[] = [];
	let videoId = "";
	const partial = new WeakMap<SourceBuffer, { id: string; data: Uint8Array<ArrayBuffer>; used: number; offset: number }>();
	function collect(buffer: SourceBuffer, bytes: Uint8Array) {
		const id = player?.getVideoData?.()?.video_id;
		if (!player || !id || player.classList.contains("ad-showing") || id !== watchVideoId(location.href)) return;
		if (id !== videoId) {
			segments.length = 0;
			videoId = id;
		}
		let part = partial.get(buffer);
		if (bytes[0] === 0x1f && bytes[1] === 0x43 && bytes[2] === 0xb6 && bytes[3] === 0x75) {
			partial.delete(buffer);
			if (!player.getStatsForNerds?.()?.codecs?.includes("opus")) return;
			const n = Math.clz32(bytes[4]) - 23;
			if (n > 4 || bytes.length < 4 + n) return;
			let size = bytes[4] & (255 >> n);
			for (let i = 1; i < n; i++) size = size * 256 + bytes[4 + i];
			if (size > 512000 || size < 16) return;
			part = { id, data: new Uint8Array(size + 4 + n), used: 0, offset: buffer.timestampOffset };
			partial.set(buffer, part);
		}
		if (!part) return;
		if (id !== part.id || part.used + bytes.length > part.data.length) {
			partial.delete(buffer);
			return;
		}
		part.data.set(bytes, part.used);
		part.used += bytes.length;
		if (part.used !== part.data.length) return;
		partial.delete(buffer);

		const { data, offset } = part;
		const task = window.setTimeout(() => {
			pending.delete(task);
			if (signal.aborted || id !== videoId) return;
			void decodeCluster(data, offset, signal)
				.then((features) => {
					if (features && !signal.aborted && id === videoId) addSegment(segments, features);
				})
				.catch(() => {
					/* Unsupported Opus packet. The live analyser remains connected. */
				});
		}, 0);
		pending.add(task);
	}
	if (typeof window.SourceBuffer?.prototype.appendBuffer === "function" && typeof AudioDecoder !== "undefined") {
		interceptAppend(signal, (buffer, data) => {
			try {
				const bytes = ArrayBuffer.isView(data)
					? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
					: new Uint8Array(data);
				if (partial.has(buffer) || bytes[0] === 31) collect(buffer, bytes);
			} catch {
				partial.delete(buffer);
			}
		});
		signal.addEventListener(
			"abort",
			() => {
				for (const task of pending) window.clearTimeout(task);
				pending.clear();
				segments.length = 0;
			},
			{ once: true },
		);
	}
	return (id: string) => {
		if (videoId !== id) {
			segments.length = 0;
			videoId = id;
		}
		return segments;
	};
}
