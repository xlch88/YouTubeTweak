export function matchBrowser(install: HTMLAnchorElement) {
	const agent = navigator.userAgent;
	const browser = /Edg\//.test(agent)
		? "Edge"
		: /Firefox\//.test(agent)
			? "Firefox"
			: /Safari\//.test(agent) && !/Chrome|Chromium|CriOS|Android/.test(agent)
				? "Safari"
				: "Chrome";

	if (/Android|iPhone|iPod/.test(agent) && !/iPad/.test(agent)) {
		install.hidden = true;
		document.querySelector<HTMLElement>(".mobile-install")!.hidden = false;
		document.querySelector<HTMLElement>(".alternatives span")!.hidden = true;
		document.querySelector<HTMLElement>('[data-browser="Chrome"]')!.hidden = false;
	} else if (browser !== "Chrome") {
		const link = document.querySelector<HTMLAnchorElement>(`[data-browser="${browser}"]`)!;
		install.href = link.href;
		install.querySelector("img")!.src = link.querySelector("img")!.src;
		install.querySelector("span")!.textContent =
			document.documentElement.lang === "ja" ? browser + install.dataset.add : install.dataset.add + " " + browser;
		link.hidden = true;
		document.querySelector<HTMLElement>('[data-browser="Chrome"]')!.hidden = false;
	}
}

export function initFeed(feed: HTMLElement) {
	const tweaks = document.querySelector<HTMLFieldSetElement>(".tweaks fieldset")!;
	const compare = document.querySelector<HTMLButtonElement>("#compare")!;

	// Comparing the unmodified feed leaves the visitor's choices intact.
	function previewFeed() {
		feed.dataset.columns = tweaks.disabled ? "2" : tweaks.querySelector<HTMLButtonElement>('.columns [aria-pressed="true"]')!.textContent!;
		feed.classList.toggle("translated", !tweaks.disabled && tweaks.querySelector("#titles")!.getAttribute("aria-checked") === "true");
		feed.querySelector<HTMLElement>(".shorts")!.hidden =
			!tweaks.disabled && tweaks.querySelector("#shorts")!.getAttribute("aria-checked") === "true";
	}

	compare.onclick = () => {
		tweaks.disabled = !tweaks.disabled;
		compare.setAttribute("aria-pressed", String(tweaks.disabled));
		previewFeed();
	};

	const choices = tweaks.querySelectorAll<HTMLButtonElement>(".columns button");
	choices.forEach((button) => {
		button.onclick = () => {
			choices.forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));
			previewFeed();
		};
	});
	tweaks.querySelectorAll<HTMLButtonElement>('[role="switch"]').forEach((button) => {
		button.onclick = () => {
			button.setAttribute("aria-checked", String(button.getAttribute("aria-checked") !== "true"));
			previewFeed();
		};
	});
}
