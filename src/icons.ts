const paths = {
	globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/>',
	down: '<path d="m6 9 6 6 6-6"/>',
	right: '<path d="m9 6 6 6-6 6"/>',
	out: '<path d="M6 18 18 6M6 6h12v12"/>',
	arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
	moon: '<path d="M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z"/>',
	sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
	menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
	close: '<path d="m5 5 14 14M5 19 19 5"/>',
	check: '<path d="m5 12 4 4 10-10"/>',
	stars: '<path d="M10 3c1.6 6.8 2.7 7.6 8 9-5.3 1.3-6.4 2-8 9-1.6-7-2.7-7.7-8-9 5.3-1.4 6.4-2.2 8-9Z" fill="currentColor"/><path d="M19 2v5m-2.5-2.5h5M19 17v4m-2-2h4"/>',
	github: '<path stroke="none" fill="currentColor" d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.11.79-.25.79-.56V20.6c-3.23.7-3.91-1.36-3.91-1.36-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.78 1.2 1.78 1.2 1.04 1.77 2.72 1.26 3.38.96.1-.75.4-1.26.74-1.55-2.58-.3-5.29-1.29-5.29-5.73 0-1.27.46-2.3 1.2-3.12-.12-.3-.52-1.48.12-3.08 0 0 .97-.31 3.2 1.2 1.85-.51 3.9-.51 5.8 0 2.22-1.51 3.2-1.2 3.2-1.2.63 1.6.23 2.78.11 3.08a4.5 4.5 0 0 1 1.2 3.12c0 4.45-2.72 5.43-5.31 5.72.42.36.79 1.07.79 2.16v3.15c0 .31.21.68.8.56A11.6 11.6 0 0 0 12 .7Z"/>',
	translate: '<path d="M2 5h12M8 2v3m4 0C10.8 10.5 7.4 14.3 3 16m2.5-8c1.2 2.9 3 5 5.7 6.6m.8 6.4 5-12 5 12m-8.3-4h6.6"/>',
	search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
	bell: '<path d="M4 17c3-3 2-6 2-9a6 6 0 0 1 12 0c0 3-1 6 2 9ZM10 20q2 3 4 0"/>',
	columns: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M9 4v16m6-16v16"/>',
	hide: '<path d="M3 3l18 18M9.6 5.4q7.1-1.7 12.4 6.6a20 20 0 0 1-3.3 4M6.1 6.7A17 17 0 0 0 2 12q6.1 9.3 15.1 5.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
	compare: '<path d="M12 3v18M8 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/>',
	shorts: '<path stroke="none" fill="currentColor" d="M18.7 8.9a4.3 4.3 0 0 0-3.8-7.7l-9.7 5A4.25 4.25 0 0 0 6 14.1l-.7.4a4.3 4.3 0 0 0 3.8 7.7l9.7-5A4.25 4.25 0 0 0 18 9.3Z"/><path fill="white" stroke="none" d="m10 8.8 5.5 3.2-5.5 3.2Z"/>',
	rollback: '<path d="M3 4v6h6M3.5 10A9 9 0 1 1 4 17"/><path d="M12 7v5l3.5 2"/>',
	volume: '<path d="M3 9h4l5-4v14l-5-4H3zM15.5 8a6 6 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14"/>',
	music: '<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="18" cy="15.5" rx="3" ry="2.5"/>',
	player: '<rect x="2" y="4" width="20" height="16" rx="4"/><path d="m10 9 5 3-5 3Z" fill="currentColor"/>',
	filter: '<path d="M2 4h20l-8 9v6l-4 2v-8Z"/>',
	mini: '<rect x="2" y="4" width="20" height="16" rx="3"/><rect x="12" y="11" width="7" height="6" rx="1"/><path d="m6 8 3 3m-3 0h3V8"/>',
	keyboard:
		'<rect x="1.5" y="5" width="21" height="14" rx="3"/><path d="M5 9h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M19 9h.1M5 12h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M8 15.5h8"/>',
	chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16m-13-5v-5m5 5V5m5 11V8" stroke-width="2.3"/>',
	comments: '<path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-6 3v-4a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3Z"/><path d="M8 9h8m-8 4h5"/>',
	download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
	plus: '<path d="M5 12h14M12 5v14"/>',
	cursor: '<path d="m9 9 12 4.8-5.2 2-2 5.2Z" fill="currentColor"/><path d="m4 4 1.6 1.6M10 2v2.3M2 10h2.3M14 6l1.7-1.7M6 14l-1.7 1.7"/>',
	sliders: '<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
};

export function icon(name: keyof typeof paths) {
	return `<svg class="icon ${name}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
