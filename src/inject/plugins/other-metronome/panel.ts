import type { MetronomeMessages } from "../../../../build/injectMessages";
import { createFloatingWindow } from "../../util/floatingWindow";
import { meters } from "./tempo";

export function createPanel(i18n: MetronomeMessages, signal: AbortSignal, onClose: () => void) {
	const heading = document.createElement("div");
	const label = document.createElement("strong");
	const status = document.createElement("small");
	label.textContent = "...";
	status.textContent = "BPM";
	heading.append(label, status);
	const panel = createFloatingWindow(i18n.metronome_name, { signal, closeLabel: i18n.metronome_disable, onClose, heading });
	panel.classList.add("yttweak-metronome");
	panel.dir = "ltr";

	function button(title: string, ...paths: string[]) {
		const control = document.createElement("button");
		control.type = "button";
		control.setAttribute("aria-label", title);
		if (paths.length) {
			const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("viewBox", "0 0 24 24");
			svg.setAttribute("aria-hidden", "true");
			for (const d of paths) {
				const path = document.createElementNS(svg.namespaceURI, "path");
				path.setAttribute("d", d);
				svg.append(path);
			}
			control.append(svg);
		}
		return control;
	}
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
	const pivot = document.createElement("span");
	pivot.className = "pivot";
	dial.append(arm, pivot);
	const options = document.createElement("nav");
	const meter = document.createElement("select"),
		division = document.createElement("select");
	meter.setAttribute("aria-label", i18n.metronome_meter);
	meter.add(new Option("✧ 4/4", ""));
	meter.options[0].setAttribute("aria-label", i18n.metronome_auto + " 4/4");
	for (const signature of Object.keys(meters)) meter.add(new Option(signature, signature));
	division.setAttribute("aria-label", i18n.metronome_division);
	division.add(new Option("✧ ♩", "0"));
	division.options[0].setAttribute("aria-label", i18n.metronome_auto);
	for (let i = 1; i <= 4; i++) {
		const option = new Option("•".repeat(i), String(i));
		option.setAttribute("aria-label", String(i));
		division.add(option);
	}
	const speed = button(i18n.metronome_speed);
	speed.textContent = "1×";
	const first = button(i18n.metronome_first, "M5 5v14 M19 5 9 12l10 7Z");
	options.append(meter, division, speed, first);
	const footer = document.createElement("footer");
	const mute = button(i18n.metronome_mute, "M3 9h4l5-4v14l-5-4H3Z", "M16 9a4.5 4.5 0 0 1 0 6 M19 6a9 9 0 0 1 0 12", "M16 10l5 5m0-5-5 5");
	mute.setAttribute("aria-pressed", "false");
	const volume = document.createElement("input");
	volume.type = "range";
	volume.value = "30";
	volume.setAttribute("aria-label", i18n.metronome_volume);
	footer.append(mute, volume);
	panel.append(dial, dots, options, footer);
	return { panel, label, status, arm, dots, meter, division, speed, first, mute, volume };
}
