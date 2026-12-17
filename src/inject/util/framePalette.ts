type Pixel = { r: number; g: number; b: number; x: number };

function distance(a: Pixel, b: Pixel) {
	return (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
}

// Cluster the sampled frame, keeping the left-to-right placement of its main colors.
export function framePalette(pixels: Uint8ClampedArray, width: number) {
	const colorful: Pixel[] = [];
	const neutral: Pixel[] = [];
	for (let i = 0; i < pixels.length; i += 4) {
		const r = pixels[i],
			g = pixels[i + 1],
			b = pixels[i + 2];
		const high = Math.max(r, g, b);
		if (high < 24 || !pixels[i + 3]) continue;
		const group = high - Math.min(r, g, b) >= 22 ? colorful : neutral;
		group.push({ r, g, b, x: (i / 4) % width });
	}
	const points = colorful.length >= pixels.length / 100 ? colorful : neutral;
	if (!points.length) return null;

	// Deterministic farthest-point seeds avoid flicker and stop early for simple scenes.
	const centers = [points[Math.floor(points.length / 2)]];
	const nearest = new Float32Array(points.length).fill(Infinity);
	while (centers.length < 5) {
		const last = centers[centers.length - 1];
		let farthest = 0;
		for (let i = 0; i < points.length; i++) {
			nearest[i] = Math.min(nearest[i], distance(points[i], last));
			if (nearest[i] > nearest[farthest]) farthest = i;
		}
		if (nearest[farthest] < 32 ** 2) break;
		centers.push(points[farthest]);
	}

	const counts = new Uint16Array(centers.length);
	for (let pass = 0; pass < 8; pass++) {
		counts.fill(0);
		const sums = centers.map(() => ({ r: 0, g: 0, b: 0, x: 0 }));
		for (const point of points) {
			let best = 0;
			for (let i = 1; i < centers.length; i++) if (distance(point, centers[i]) < distance(point, centers[best])) best = i;
			counts[best]++;
			const sum = sums[best];
			sum.r += point.r;
			sum.g += point.g;
			sum.b += point.b;
			sum.x += point.x;
		}
		let stable = true;
		for (const [i, sum] of sums.entries()) {
			const n = counts[i];
			if (!n) continue;
			const next = { r: sum.r / n, g: sum.g / n, b: sum.b / n, x: sum.x / n };
			if (distance(next, centers[i]) > 1) stable = false;
			centers[i] = next;
		}
		if (stable) break;
	}

	const shades = centers.filter((_, i) => counts[i] >= points.length * 0.04).sort((a, b) => a.x - b.x);
	// Preserve hue while lifting dark colors and slightly increasing contrast around the gray axis.
	return Array.from({ length: 5 }, (_, i) => {
		const { r, g, b } = shades[Math.round((i * (shades.length - 1)) / 4)];
		const high = Math.max(r, g, b);
		const gain = Math.min(255 / high, 1 + 55 / high);
		return (
			"#" +
			[r, g, b]
				.map((c) =>
					Math.round(Math.max(0, high - (high - c) * 1.12) * gain)
						.toString(16)
						.padStart(2, "0"),
				)
				.join("")
		);
	});
}
