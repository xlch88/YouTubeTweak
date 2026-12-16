// A host may create its iframe before the visitor scrolls to it or opens the dialog.
if (window !== window.top && "IntersectionObserver" in window) {
	await new Promise<void>((resolve) => {
		const observer = new IntersectionObserver(([entry]) => {
			if (!entry.isIntersecting) return;
			observer.disconnect();
			resolve();
		});
		observer.observe(document.documentElement);
	});
}

await import("@/entrypoints/popup/main");
