import { watchVideoId } from "../../../util/watchVideoId";
import { addSegment, type Onset, type Segment } from "./tempo";
import { videoPlayer } from "../../shared/player";

async function decodeCluster(data: Uint8Array<ArrayBuffer>, offset: number) {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	let i = 4;
	function vint() {
		const first = view.getUint8(i++);
		const bytes = Math.clz32(first) - 23;
		if (bytes > 4) throw Error("Unsupported WebM length");
		let value = first & (255 >> bytes);
		for (let j = 1; j < bytes; j++) value = value * 256 + view.getUint8(i++);
		return value;
	}
	const size = vint();
	if (i + size !== data.length) return;
	const frames: Onset[] = [];
	let time: number | undefined,
		low = 0,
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
	try {
		decoder.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 2 });
		while (i < data.length) {
			const tag = data[i++],
				length = vint(),
				end = i + length;
			if (end > data.length) return;
			if (tag === 0xe7) {
				time = 0;
				while (i < end) time = time * 256 + data[i++];
			}
			if (tag === 0xa3 && time !== undefined) {
				const track = vint();
				if (track !== 1 || (data[i + 2] & 0x86) !== 0x80 || i + 3 >= end) return;
				const timestamp = (time + view.getInt16(i)) * 1000 + offset * 1e6;
				decoder.decode(new EncodedAudioChunk({ type: "key", timestamp, data: data.subarray(i + 3, end) }));
			}
			i = end;
		}
		await decoder.flush();
		return frames;
	} finally {
		if (decoder.state !== "closed") decoder.close();
	}
}

export function observeAudio(signal: AbortSignal) {
	const segments: Segment[] = [];
	let videoId = "";
	const partial = new WeakMap<SourceBuffer, { id: string; data: Uint8Array<ArrayBuffer>; used: number; offset: number }>();
	const append = window.SourceBuffer?.prototype.appendBuffer;
	function collect(buffer: SourceBuffer, bytes: Uint8Array) {
		const player = videoPlayer.player ?? document.querySelector<NonNullable<typeof videoPlayer.player>>("#movie_player");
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
		setTimeout(() => {
			if (signal.aborted || id !== videoId) return;
			void decodeCluster(data, offset)
				.then((features) => {
					if (features && !signal.aborted && id === videoId) addSegment(segments, features);
				})
				.catch(() => {
					/* Unsupported Opus packet. The live analyser remains connected. */
				});
		}, 0);
	}
	function observe(this: SourceBuffer, data: BufferSource) {
		const result = append.call(this, data);
		try {
			if (signal.aborted) return result;
			const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
			if (partial.has(this) || bytes[0] === 31) collect(this, bytes);
		} catch {
			partial.delete(this);
		}
		return result;
	}

	if (typeof append === "function" && typeof AudioDecoder !== "undefined") {
		SourceBuffer.prototype.appendBuffer = observe;
		signal.addEventListener(
			"abort",
			() => {
				if (SourceBuffer.prototype.appendBuffer === observe) SourceBuffer.prototype.appendBuffer = append;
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
