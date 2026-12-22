const CONFETTI_COLORS = ["#ab42ff", "#ff5b8f", "#fbbf24", "#34d399", "#38bdf8", "#f97316", "#f43f5e", "#fde047"];

export function launchConfetti(anchor: HTMLElement, intensity: 1 | 2 = 1): Promise<void> {
	if (typeof document === "undefined" || typeof window === "undefined") return Promise.resolve();
	if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();

	const root = anchor.getRootNode();
	const mountTarget = root instanceof ShadowRoot ? root : document.body || document.documentElement;
	if (!mountTarget) return Promise.resolve();

	const rect = anchor.getBoundingClientRect();
	const baseX = rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
	const baseY = rect.height > 0 ? rect.top + rect.height * 0.45 : window.innerHeight / 2;

	const overlay = document.createElement("div");
	overlay.setAttribute("aria-hidden", "true");
	Object.assign(overlay.style, {
		position: "fixed",
		inset: "0",
		overflow: "hidden",
		pointerEvents: "none",
		zIndex: "2147483647",
	});
	mountTarget.append(overlay);

	const waves =
		intensity === 2
			? [
					{ count: 28, delayBase: 0, offsetX: 0, offsetY: 0, spreadX: 380, liftY: 280 },
					{ count: 18, delayBase: 280, offsetX: -120, offsetY: -30, spreadX: 320, liftY: 250 },
					{ count: 18, delayBase: 560, offsetX: 120, offsetY: -30, spreadX: 320, liftY: 250 },
				]
			: [
					{ count: 22, delayBase: 0, offsetX: 0, offsetY: 0, spreadX: 260, liftY: 210 },
					{ count: 14, delayBase: 260, offsetX: 0, offsetY: -20, spreadX: 240, liftY: 190 },
				];

	const animations: Animation[] = [];

	for (const wave of waves) {
		const waveOriginX = Math.max(40, Math.min(window.innerWidth - 40, baseX + wave.offsetX));
		const waveOriginY = Math.max(80, Math.min(window.innerHeight - 60, baseY + wave.offsetY));

		for (let i = 0; i < wave.count; i++) {
			const piece = document.createElement("span");
			const shape = i % 3;
			const size = 6 + Math.random() * 6;
			const color = CONFETTI_COLORS[(i + Math.floor(Math.random() * CONFETTI_COLORS.length)) % CONFETTI_COLORS.length];

			const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
			const power = 0.45 + Math.random() * 0.75;
			const dxMid = Math.cos(angle) * wave.spreadX * power * 0.65;
			const dxEnd = dxMid + (Math.random() - 0.5) * wave.spreadX * 0.6;
			const dyPeak = -(wave.liftY * power + 40);
			const dyFall = dyPeak + 340 + Math.random() * (intensity === 2 ? 280 : 190);
			const spin = (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540);
			const delay = wave.delayBase + Math.random() * 140;
			const duration = (intensity === 2 ? 2100 : 1700) + Math.random() * 1000;

			Object.assign(piece.style, {
				position: "fixed",
				left: `${waveOriginX}px`,
				top: `${waveOriginY}px`,
				width: shape === 2 ? `${size * 1.45}px` : `${size}px`,
				height: shape === 0 ? `${size}px` : `${Math.max(4, size * 0.5)}px`,
				borderRadius: shape === 0 ? "50%" : "2px",
				backgroundColor: color,
				opacity: "0",
				willChange: "transform, opacity",
			});
			overlay.append(piece);

			if (typeof piece.animate === "function") {
				const anim = piece.animate(
					[
						{ transform: "translate3d(0, 0, 0) scale(0.35) rotate(0deg)", opacity: 0 },
						{
							transform: `translate3d(${dxMid * 0.55}px, ${dyPeak * 0.85}px, 0) scale(1.05) rotate(${spin * 0.25}deg)`,
							opacity: 1,
							offset: 0.18,
						},
						{
							transform: `translate3d(${dxMid}px, ${dyPeak}px, 0) scale(1) rotate(${spin * 0.5}deg)`,
							opacity: 1,
							offset: 0.36,
						},
						{
							transform: `translate3d(${(dxMid + dxEnd) * 0.5}px, ${dyPeak + (dyFall - dyPeak) * 0.55}px, 0) scale(0.95) rotate(${spin * 0.78}deg)`,
							opacity: 0.9,
							offset: 0.74,
						},
						{ transform: `translate3d(${dxEnd}px, ${dyFall}px, 0) scale(0.8) rotate(${spin}deg)`, opacity: 0 },
					],
					{
						duration,
						delay,
						easing: "cubic-bezier(0.16, 0.78, 0.25, 1)",
						fill: "forwards",
					},
				);
				animations.push(anim);
			}
		}
	}

	if (!animations.length) {
		return new Promise((resolve) => {
			setTimeout(() => {
				overlay.remove();
				resolve();
			}, 2600);
		});
	}

	const fallbackTimer = setTimeout(() => {
		overlay.remove();
	}, 4500);

	return Promise.allSettled(animations.map((a) => a.finished)).then(() => {
		clearTimeout(fallbackTimer);
		overlay.remove();
	});
}
