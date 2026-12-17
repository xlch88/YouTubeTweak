export function createFloatingWindow(
	title: string,
	{ signal, closeLabel, onClose, heading }: { signal?: AbortSignal; closeLabel: string; onClose?: () => void; heading?: HTMLElement },
) {
	const panel = document.createElement("section");
	if (signal?.aborted) return panel;
	panel.className = "yttweak-floating-window";
	panel.setAttribute("aria-label", title);
	const header = document.createElement("header");
	const close = document.createElement("button");
	close.type = "button";
	close.textContent = "×";
	if (!heading) close.title = closeLabel;
	close.setAttribute("aria-label", closeLabel);
	header.append(heading ?? title, close);
	panel.append(header);
	panel.addEventListener("keydown", (e) => e.stopPropagation());
	document.body.append(panel);

	function position(x: number, y: number) {
		panel.style.left = Math.max(0, Math.min(innerWidth - panel.offsetWidth, x)) + "px";
		panel.style.top = Math.max(0, Math.min(innerHeight - panel.offsetHeight, y)) + "px";
		panel.style.right = "auto";
	}
	header.onpointerdown = (e) => {
		if (e.button !== 0 || (e.target instanceof Element && e.target.closest("button, a, input, select, textarea, [contenteditable]")))
			return;
		const x = e.clientX - panel.offsetLeft,
			y = e.clientY - panel.offsetTop;
		header.setPointerCapture(e.pointerId);
		header.onpointermove = (e) => position(e.clientX - x, e.clientY - y);
		header.onlostpointercapture = () => (header.onpointermove = null);
	};

	function resize() {
		if (!panel.style.left || panel.hidden || (!panel.offsetWidth && !panel.offsetHeight)) return;
		position(panel.offsetLeft, panel.offsetTop);
	}

	// Recheck the bounds when a hidden panel becomes visible in a smaller viewport.
	const observer = new ResizeObserver(resize);
	observer.observe(panel);

	function remove() {
		observer.disconnect();
		window.removeEventListener("resize", resize);
		signal?.removeEventListener("abort", remove);
		close.onclick = null;
		panel.remove();
	}

	close.onclick = () => {
		remove();
		onClose?.();
	};
	window.addEventListener("resize", resize);
	signal?.addEventListener("abort", remove, { once: true });
	return panel;
}
