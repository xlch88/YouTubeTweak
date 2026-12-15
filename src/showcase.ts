import { content } from "./content.ts";
import { icon } from "./icons.ts";

export function renderFeatures(lang: keyof typeof content) {
	const t = content[lang];
	const original = lang === "en" ? "ja" : "en";
	const figures = [
		["player", `<div class="quality"><strong>4K</strong>${t.qualityLock}<i class="switch"></i></div>`],
		[
			"translate",
			`<div class="translation"><span lang="${original}">${content[original].caption}</span><span>${t.caption}</span></div>`,
		],
		[
			"filter",
			`<div class="filters"><span>${t.hideShorts}<i class="switch"></i></span><span>${t.keywords}<i class="switch"></i></span></div>`,
		],
		["mini", '<div class="watch-page"><i></i><i></i><i></i><span class="cover tokyo"></span></div>'],
		["keyboard", `<div class="shortcut"><kbd>Shift</kbd>${icon("plus")}<kbd>M</kbd></div>`],
		[
			"chart",
			'<div class="stats"><div><i></i><i></i><i></i><i></i><i></i></div><strong>2160p · 60 FPS</strong><span>VP9 · 18.4 Mbps</span></div>',
		],
		["zoom", '<div class="landscape cover coast"><i></i></div>'],
		[
			"comments",
			`<div class="comment"><i class="cover fuji"></i><strong>Mika <small>@Mika</small></strong><span lang="${original}">${content[original].comment}</span><span>${t.comment}</span></div>`,
		],
		["download", '<div class="files"><span>SRT</span><span>VTT</span><span>TXT</span></div>'],
	] as const;

	return `<div class="cards">${figures
		.map(([name, figure]) => {
			const [title, description] = t.features[name];
			return `
			<article class="${name}">
				<h3>${icon(name)}${title}</h3>
				<p>${description}</p>
				<div class="example" aria-hidden="true">${figure}</div>
			</article>`;
		})
		.join("")}</div>`;
}
