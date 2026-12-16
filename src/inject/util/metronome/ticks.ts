export function createTicks(ctx: AudioContext) {
	// Render the escapement impact and the wooden case's resonances once per timbre.
	return [0.96, 1.04, 1.15, 1.22, 0.88].map((pitch, kind) => {
		const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (kind === 3 ? 0.26 : 0.1)), ctx.sampleRate);
		const samples = buffer.getChannelData(0);
		let peak = 0;
		for (let i = 0; i < samples.length; i++) {
			const t = i / ctx.sampleRate;
			const phase = 2 * Math.PI * t * pitch;
			const impact = (Math.random() * 2 - 1) * (0.65 * Math.exp(-t * 800) + 0.24 * Math.exp(-Math.abs(t - 0.006) * 1250));
			const wood =
				0.42 * Math.sin(phase * 492) * Math.exp(-t * 110) +
				0.68 * Math.sin(phase * 1123) * Math.exp(-t * 136) +
				0.48 * Math.sin(phase * 2347) * Math.exp(-t * 202) +
				0.22 * Math.sin(phase * 3751) * Math.exp(-t * 330);
			const bell = kind === 3 ? (0.38 * Math.sin(phase * 1579) + 0.14 * Math.sin(phase * 2631)) * Math.exp(-t * 25) : 0;
			samples[i] = (impact + wood + bell) * Math.min(1, i / 8, (samples.length - i) / 128);
			peak = Math.max(peak, Math.abs(samples[i]));
		}
		for (let i = 0; i < samples.length; i++) samples[i] *= [0.78, 0.78, 0.88, 1, 0.4][kind] / peak;
		return buffer;
	});
}
