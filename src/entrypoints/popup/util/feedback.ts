import { type InjectionKey, onBeforeUnmount, ref } from "vue";

export const toastKey: InjectionKey<(text: string) => void> = Symbol("toast");

export function useFeedback(duration: number) {
	const message = ref("");
	let timer: number | undefined;
	function show(text: string) {
		window.clearTimeout(timer);
		message.value = text;
		timer = window.setTimeout(() => (message.value = ""), duration);
	}
	onBeforeUnmount(() => window.clearTimeout(timer));
	return { message, show };
}

export async function copyText(value: string) {
	try {
		await navigator.clipboard.writeText(value);
		return true;
	} catch {
		return false;
	}
}

export function downloadJson(filename: string, content: string) {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
	link.download = filename;
	link.click();
	window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
