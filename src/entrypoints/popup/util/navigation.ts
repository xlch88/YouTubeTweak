import { onBeforeUnmount, shallowRef, watch, type Ref } from "vue";
import { params } from "./popup";

export function usePanel<T extends string>(tab: string, options: readonly T[]) {
	const key = "panel." + tab;
	const requested = params.get("tab") === tab ? params.get("panel") : null;
	if (requested) params.delete("panel");
	const initial = requested?.replace(/^insights\.label\.lists\./, "") ?? localStorage.getItem(key);
	const selected = shallowRef(options.find((option) => option === initial) ?? options[0]);
	watch(selected, (value) => localStorage.setItem(key, value), { immediate: !!requested });
	return selected;
}

export function useScrollPosition(container: Ref<HTMLElement | undefined | null>, id: () => string) {
	let active = "";

	function save() {
		const el = container.value;
		if (active && el?.isConnected && el.scrollHeight > el.clientHeight) {
			localStorage.setItem("scroll." + active, String(el.scrollTop));
		}
	}

	function restore() {
		if (!container.value) return;
		active = id();
		container.value.scrollTop = Number(localStorage.getItem("scroll." + active)) || 0;
	}

	// Snapshot the outgoing panel before the transition removes it, even mid-scroll.
	watch(id, save, { flush: "sync" });
	window.addEventListener("pagehide", save);
	onBeforeUnmount(() => {
		save();
		window.removeEventListener("pagehide", save);
	});
	watch(
		container,
		(el, _, onCleanup) => {
			if (!el) return;
			restore();
			el.addEventListener("scrollend", save);
			onCleanup(() => el.removeEventListener("scrollend", save));
		},
		{ flush: "post" },
	);
	return restore;
}
