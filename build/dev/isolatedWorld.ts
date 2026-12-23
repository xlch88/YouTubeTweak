import "@/entrypoints/isolatedWorld.content";
import css from "@/inject/style.scss?inline";

// Development only. Replace the stylesheet in place without interrupting playback.
const style = document.createElement("style");
style.dataset.youtweakDev = "";
style.textContent = css;
if (document.documentElement) document.documentElement.append(style);
else {
	const root = new MutationObserver(() => {
		if (!document.documentElement) return;
		root.disconnect();
		document.documentElement.append(style);
	});
	root.observe(document, { childList: true });
}
browser.runtime.onMessage.addListener((message, sender, respond) => {
	if (message?.type !== "dev:styles" || sender.id !== browser.runtime.id) return;
	style.textContent = message.css;
	respond(true);
});
