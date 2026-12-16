export function enqueueOpusCluster(decoder: AudioDecoder, data: Uint8Array<ArrayBuffer>, offset: number) {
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
	let time: number | undefined;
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
	return true;
}
