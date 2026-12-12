import { onBeforeUnmount } from "vue";

export function useDelayedSave(save: () => void) {
	let timer: number | undefined;
	function flush() {
		if (timer === undefined) return;
		window.clearTimeout(timer);
		timer = undefined;
		save();
	}
	function schedule() {
		window.clearTimeout(timer);
		timer = window.setTimeout(flush, 300);
	}
	window.addEventListener("pagehide", flush);
	onBeforeUnmount(() => {
		window.removeEventListener("pagehide", flush);
		flush();
	});
	return { schedule, flush };
}
