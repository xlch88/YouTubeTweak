import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { test } from "node:test";
import { createFloatingWindow } from "../src/inject/util/floatingWindow";

test("a dragged window keeps its position while hidden and fits the viewport when shown again", (t) => {
	let resized!: () => void;
	let disconnected = false;
	class Node extends EventTarget {
		style = {};
		children: unknown[] = [];
		append(...nodes: unknown[]) {
			this.children.push(...nodes);
		}
		setAttribute() {}
		setPointerCapture() {}
		closest() {
			return null;
		}
		remove() {}
	}
	const globals = {
		window: new EventTarget(),
		innerWidth: 800,
		innerHeight: 600,
		Element: Node,
		document: { createElement: () => new Node(), body: new Node() },
		ResizeObserver: class {
			constructor(callback: () => void) {
				resized = callback;
			}
			observe() {}
			disconnect() {
				disconnected = true;
			}
		},
	};
	Object.assign(globalThis, globals);
	t.after(() => {
		for (const key of Object.keys(globals)) Reflect.deleteProperty(globalThis, key);
	});
	const controller = new AbortController();
	const onClose = t.mock.fn();
	const panel = createFloatingWindow("Test", { signal: controller.signal, closeLabel: "Close", onClose });
	const header = panel.children[0] as HTMLElement;
	Object.assign(panel, { offsetLeft: 0, offsetTop: 0, offsetWidth: 200, offsetHeight: 150 });
	header.onpointerdown!({ button: 0, target: new Node(), clientX: 0, clientY: 0 } as unknown as PointerEvent);
	header.onpointermove!({ clientX: 480, clientY: 300 } as PointerEvent);
	panel.hidden = true;
	Object.assign(panel, { offsetWidth: 0, offsetHeight: 0 });
	Object.assign(globalThis, { innerWidth: 500 });
	window.dispatchEvent(new Event("resize"));
	resized();
	assert.equal(panel.style.left, "480px");
	assert.equal(panel.style.top, "300px");
	panel.hidden = false;
	Object.assign(panel, { offsetLeft: 480, offsetTop: 300, offsetWidth: 200, offsetHeight: 150 });
	resized();
	assert.equal(panel.style.left, "300px");
	assert.equal(panel.style.top, "300px");
	controller.abort();
	assert.ok(disconnected);
	assert.equal(getEventListeners(globals.window, "resize").length, 0);
	assert.equal(onClose.mock.callCount(), 0);
});
