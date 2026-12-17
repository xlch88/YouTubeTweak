import type { MetronomeMessages } from "../../../../build/injectMessages";
import { createFloatingWindow } from "../../util/floatingWindow";
import { meters } from "./tempo";

export function createPanel(i18n: MetronomeMessages, signal: AbortSignal, onClose: () => void) {
	const panel = createFloatingWindow(i18n.metronome_name, { signal, closeLabel: i18n.metronome_disable, onClose });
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
	meter.title = i18n.metronome_meter;
	meter.setAttribute("aria-label", i18n.metronome_meter);
	meter.add(new Option(i18n.metronome_auto + " · 4/4", ""));
	for (const signature of Object.keys(meters)) meter.add(new Option(signature, signature));
	division.title = i18n.metronome_division;
	division.setAttribute("aria-label", i18n.metronome_division);
	division.add(new Option(i18n.metronome_division, "0"));
	for (let i = 1; i <= 4; i++) division.add(new Option("♩  " + "•".repeat(i), String(i)));
	options.append(meter, division);
	const speed = button(i18n.metronome_speed, "1×"),
		first = button(i18n.metronome_first);
	actions.append(speed, first);
	const footer = document.createElement("footer");
	const mute = button(i18n.metronome_mute, "♫"),
		preview = button(i18n.metronome_preview, "▶");
	mute.setAttribute("aria-pressed", "false");
	const volume = document.createElement("input");
	volume.type = "range";
	volume.value = "30";
	volume.setAttribute("aria-label", i18n.metronome_volume);
	footer.append(mute, volume, preview);
	panel.append(label, status, dial, dots, options, actions, footer);
	return { panel, label, status, arm, dots, meter, division, speed, first, mute, volume, preview };
}
