import { ref } from "vue";

export function useButtonHighlight() {
	const highlighted = ref("");
	function highlightEvents(icon: string) {
		return {
			mouseenter: () => (highlighted.value = icon),
			mouseleave: () => (highlighted.value = ""),
			focusin: () => (highlighted.value = icon),
			focusout: () => (highlighted.value = ""),
		};
	}
	return { highlighted, highlightEvents };
}
