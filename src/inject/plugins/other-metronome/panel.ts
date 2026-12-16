import type { MetronomeLabels } from "../../types";
import { createFloatingWindow } from "../../util/floatingWindow";
import { meters } from "./tempo";

export function createPanel(text: MetronomeLabels, signal: AbortSignal, onClose: () => void) {
	const panel = createFloatingWindow(text.name, { signal, closeLabel: text.disable, onClose });
	panel.classList.add("yttweak-metronome");

	function button(title: string, caption = title) {
		const control = document.createElement("button");
		control.type = "button";
		control.textContent = caption;
		control.title = title;
		control.setAttribute("aria-label", title);
		return control;
	}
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
	panel.append(label, status, dial, dots, options, actions, footer);
	return { panel, label, status, arm, dots, meter, division, speed, first, mute, volume, preview };
}
