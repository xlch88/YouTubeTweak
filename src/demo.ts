export function launchDemo(launch: HTMLButtonElement) {
	if (launch.hasAttribute("aria-busy")) return;
	const label = launch.querySelector<HTMLElement>("[aria-live]")!;
	if (location.protocol === "file:") {
		label.textContent = launch.dataset.local!;
		return;
	}

	launch.setAttribute("aria-busy", "true");
	label.textContent = launch.dataset.loading!;
	const frame = document.createElement("iframe");
	frame.title = document.documentElement.dataset.brand + " · " + document.getElementById("demo-title")!.textContent;
	frame.src = "./demo/?lang=" + encodeURIComponent(document.documentElement.lang);
	frame.inert = true;

	// Vue may add placeholder comments before the popup header is ready.
	const observer = new MutationObserver(() => {
		if (frame.contentDocument?.querySelector("#app > header")) finish(true);
	});
	// The single-file demo downloads every panel before Vue can mount.
	let timeout = setTimeout(() => finish(false), 90_000);
	function finish(ready: boolean) {
		clearTimeout(timeout);
		observer.disconnect();
		frame.onload = null;
		if (!ready) {
			frame.remove();
			launch.removeAttribute("aria-busy");
			label.textContent = launch.dataset.retry!;
			return;
		}
		frame.inert = false;
		if (document.activeElement === launch) frame.focus({ preventScroll: true });
		launch.remove();
	}

	frame.onload = () => {
		const app = frame.contentDocument?.getElementById("app");
		if (!app) return finish(false);
		if (app.querySelector(":scope > header")) finish(true);
		else {
			clearTimeout(timeout);
			timeout = setTimeout(() => finish(false), 20_000);
			observer.observe(app, { childList: true });
		}
	};
	launch.after(frame);
}
