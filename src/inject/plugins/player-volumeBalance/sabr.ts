// SABR uses protobuf requests and a UMP response containing interleaved media parts.
// Preserve unfamiliar request fields byte-for-byte, including 64-bit values.
function* fields(data: Uint8Array) {
	let i = 0;
	function read() {
		let value = 0;
		for (let shift = 0; shift < 70 && i < data.length; shift += 7) {
			const byte = data[i++];
			value += (byte & 127) * 2 ** shift;
			if (byte < 128) return value;
		}
		throw Error("Invalid SABR integer");
	}
	while (i < data.length) {
		const start = i;
		const tag = read();
		let value: number | Uint8Array | undefined;
		switch (tag & 7) {
			case 0:
				value = read();
				break;
			case 1:
				i += 8;
				break;
			case 2: {
				const size = read();
				value = data.subarray(i, i + size);
				i += size;
				break;
			}
			case 5:
				i += 4;
				break;
			default:
				throw Error("Unsupported SABR field");
		}
		if (i > data.length) throw Error("Short SABR message");
		yield { key: tag >>> 3, value, raw: data.subarray(start, i) };
	}
}

function rewrite(data: Uint8Array, updates: Record<number, number | Uint8Array | null>) {
	const out: number[] = [];
	function write(value: number) {
		while (value >= 128) {
			out.push(128 + (value % 128));
			value = Math.floor(value / 128);
		}
		out.push(value);
	}
	for (const { key, raw } of fields(data)) if (!(key in updates)) out.push(...raw);
	for (const [key, value] of Object.entries(updates)) {
		if (value === null) continue;
		if (typeof value === "number") {
			write(+key * 8);
			write(value);
		} else {
			write(+key * 8 + 2);
			write(value.length);
			out.push(...value);
		}
	}
	return new Uint8Array(out);
}

function numbers(data: Uint8Array) {
	const values: Record<number, number> = {};
	for (const { key, value } of fields(data)) if (typeof value === "number") values[key] = value;
	return values;
}

export function audioRequest(data: Uint8Array) {
	let state: Uint8Array | undefined;
	let format: Uint8Array | undefined;
	for (const { key, value } of fields(data)) {
		if (!(value instanceof Uint8Array)) continue;
		if (key === 1) state = value;
		if (key === 2 && [249, 250, 251].includes(numbers(value)[1])) format = value;
	}
	if (!state || !format) return;
	const { 1: itag, 2: modified } = numbers(format);
	return { itag, modified, state, format, data };
}

type AudioRequest = NonNullable<ReturnType<typeof audioRequest>>;

export function audioBody(request: AudioRequest, time: number) {
	const state = rewrite(request.state, { 28: time, 40: 1 });
	// Start a separate audio-only buffer. Do not inherit player ranges or partial segments.
	return rewrite(request.data, { 1: state, 2: null, 3: null, 4: time, 6: null, 16: request.format, 17: null });
}

function* mediaParts(bytes: Uint8Array) {
	let i = 0;
	function read() {
		const first = bytes[i++];
		const count = first < 128 ? 0 : first < 192 ? 1 : first < 224 ? 2 : first < 240 ? 3 : 4;
		if (i + count > bytes.length) throw Error("Short UMP integer");
		if (count === 4) {
			i += 4;
			return new DataView(bytes.buffer, bytes.byteOffset + i - 4, 4).getUint32(0, true);
		}
		let value = first & (127 >> count);
		for (let j = 0; j < count; j++) value += bytes[i++] * 2 ** (7 - count + 8 * j);
		return value;
	}
	while (i < bytes.length) {
		const type = read();
		const size = read();
		if (i + size > bytes.length) throw Error("Short UMP part");
		yield { type, data: bytes.subarray(i, i + size) };
		i += size;
	}
}

export async function* audioClusters(source: Request, audio: AudioRequest, length: number, signal: AbortSignal) {
	let offset = 0,
		time = 0;
	while (offset < length) {
		signal.throwIfAborted();
		const before = offset;
		const response = await fetch(source.url, {
			method: "POST",
			headers: source.headers,
			credentials: source.credentials,
			body: audioBody(audio, time),
			signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
		});
		if (!response.ok) throw Error("Audio HTTP " + response.status);
		let header: Record<number, number> | undefined;
		let buffer: Uint8Array<ArrayBuffer> | undefined;
		let used = 0;
		for (const { type, data } of mediaParts(new Uint8Array(await response.arrayBuffer()))) {
			if (type === 20) {
				header = numbers(data);
				if (header[3] !== audio.itag || header[4] !== audio.modified || !(header[14] > 0 && header[14] <= 2097152))
					throw Error("Unexpected audio format");
				buffer = new Uint8Array(header[14]);
				used = 0;
			} else if (type === 21 && buffer) {
				buffer.set(data.subarray(1), used);
				used += data.length - 1;
			} else if (type === 22 && header && buffer) {
				if (used !== buffer.length) throw Error("Incomplete audio segment");
				if (header[6] >= offset) {
					if (header[6] !== offset || offset + used > length) throw Error("Non-contiguous audio");
					offset += used;
					if (header[9]) {
						time = header[11] + header[12] + 20;
						if (!Number.isSafeInteger(time)) throw Error("Missing timestamp");
						yield buffer;
					}
				}
				buffer = undefined;
			}
		}
		if (before === offset) throw Error("Audio stream stalled");
	}
}
