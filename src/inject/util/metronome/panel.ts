import type { MetronomeLabels } from "../../types";
import { meters } from "./tempo";

export function createPanel(text: MetronomeLabels, signal: AbortSignal) {
	const panel = document.createElement("section");
	panel.className = "yttweak-metronome";
	panel.setAttribute("aria-label", text.name);
	function button(title: string, caption = title) {
		const control = document.createElement("button");
		control.type = "button";
		control.textContent = caption;
		control.title = title;
		control.setAttribute("aria-label", title);
		return control;
	}
	const header = document.createElement("header");
	const close = button(text.disable, "×");
	header.append("♩ " + text.name, close);
	const label = document.createElement("strong"),
		status = document.createElement("small");
	const dial = document.createElement("div");
	dial.className = "dial";
	dial.setAttribute("aria-hidden", "true");
	for (let i = -16; i <= 16; i++) {
		const tick = document.createElement("i");
		tick.style.transform = "rotate(" + i * 2.5 + "deg)";
		dial.append(tick);
	}
	const arm = document.createElement("b"),
		dots = document.createElement("aside");
	dial.append(arm);
	const options = document.createElement("nav"),
		actions = document.createElement("nav");
	const meter = document.createElement("select"),
		division = document.createElement("select");
	meter.title = text.meter;
	meter.setAttribute("aria-label", text.meter);
	meter.add(new Option(text.auto + " · 4/4", ""));
	for (const signature of Object.keys(meters)) meter.add(new Option(signature, signature));
	division.title = text.division;
	division.setAttribute("aria-label", text.division);
	division.add(new Option(text.division, "0"));
	for (let i = 1; i <= 4; i++) division.add(new Option("♩  " + "•".repeat(i), String(i)));
	options.append(meter, division);
	const speed = button(text.speed, "1×"),
		first = button(text.first);
	actions.append(speed, first);
	const footer = document.createElement("footer");
	const mute = button(text.mute, "♫"),
		preview = button(text.preview, "▶");
	mute.setAttribute("aria-pressed", "false");
	const volume = document.createElement("input");
	volume.type = "range";
	volume.value = "30";
	volume.setAttribute("aria-label", text.volume);
	footer.append(mute, volume, preview);
	panel.append(header, label, status, dial, dots, options, actions, footer);
	panel.addEventListener("keydown", (e) => e.stopPropagation());
	document.body.append(panel);
	function position(x: number, y: number) {
		panel.style.left = Math.max(0, Math.min(innerWidth - panel.offsetWidth, x)) + "px";
		panel.style.top = Math.max(0, Math.min(innerHeight - panel.offsetHeight, y)) + "px";
		panel.style.right = "auto";
	}
	header.onpointerdown = (e) => {
		if (e.target !== header || e.button !== 0) return;
		const x = e.clientX - panel.offsetLeft,
			y = e.clientY - panel.offsetTop;
		header.setPointerCapture(e.pointerId);
		header.onpointermove = (e) => position(e.clientX - x, e.clientY - y);
		header.onlostpointercapture = () => (header.onpointermove = null);
	};
	window.addEventListener(
		"resize",
		() => {
			if (panel.style.left) position(panel.offsetLeft, panel.offsetTop);
		},
		{ signal },
	);
	signal.addEventListener("abort", () => panel.remove(), { once: true });
	return { panel, close, label, status, arm, dots, meter, division, speed, first, mute, volume, preview };
}
