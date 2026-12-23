<template>
	<template v-if="action === 'popup' && ready">
		<header>
			<div class="brand">
				<a
					class="item logo"
					dir="ltr"
					:aria-label="branding.displayName"
					target="_blank"
					href="https://yttweak.com/"
				>
					<img :src="branding.logo" alt="logo" />
					<span
						><small>{{ branding.isSafari ? "You" : "YouTube" }}</small
						>Tweak</span
					>
				</a>
			</div>
			<div class="tabs">
				<button
					v-for="(item, key) in tabs"
					:key="key"
					class="item"
					:class="{ active: tab === key }"
					:title="$t(`tabs.${key}.title`)"
					:aria-label="$t(`tabs.${key}.title`)"
					@click="tabClick(key)"
				>
					<span>
						<svg
							class="tab-icon"
							:class="{ 'tab-icon-filled': item.filled }"
							:viewBox="item.viewBox"
							:stroke-width="item.strokeWidth"
							aria-hidden="true"
						>
							<path :d="item.icon" />
						</svg>
						<span>{{ $t(`tabs.${key}.title`) }}</span>
					</span>
				</button>
			</div>
			<div class="actions">
				<small class="version" dir="ltr">v{{ version }}</small>
				<template v-if="demo">
					<span class="demo-label">Demo</span>
					<a v-if="standaloneDemo" class="install-link" href="https://yttweak.com/" target="_blank" rel="noopener noreferrer">
						{{ $t("installExtension") }}<span aria-hidden="true">↗</span>
					</a>
				</template>
				<button
					v-else-if="!params.has('sourceWindow') && canOpenSettingsWindow()"
					:disabled="opening"
					class="item open-window"
					:title="$t('openWindow')"
					:aria-label="$t('openWindow')"
					@click="openWindow"
				>
					<svg class="tab-icon" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
						<path d="M14 4h6v6M20 4l-9 9M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" />
					</svg>
				</button>
			</div>
		</header>

		<transition name="slide-fade" mode="out-in">
			<InsightsLayout v-if="tab === 'insights'" :key="sourceRevision" />
			<GeneralLayout v-else-if="tab === 'general'" :key="'general.' + sourceRevision" />
			<PanelLayout v-else :key="tab + sourceRevision" :tab="tab" :panels="panels[tab]" />
		</transition>
	</template>
	<installed v-else-if="action === 'installed'"></installed>
	<div v-if="message" class="page-toast" role="status">{{ message }}</div>
</template>

<script setup lang="ts">
import { useFeedback, toastKey } from "./util/feedback";
import useConfigStore, { initConfig, saveErrorKey } from "./util/config";
import { useI18n } from "vue-i18n";
import { branding, getActiveTab, params, sourceRevision, watchVideoId } from "./util/popup";
import { canOpenSettingsWindow } from "@/util/settingsWindow";
import { panels } from "./pages";
import PanelLayout from "./pages/PanelLayout.vue";
import { ref, provide, defineAsyncComponent, onBeforeUnmount } from "vue";
import { cleanupLanguageVersionsCache, renewLanguageVersionsCache } from "./util/insightsLanguageCache";
import { isExtensionIncognito } from "@/util/telemetry";

const { version } = window.__APP_INFO__;
const demo = import.meta.env.MODE === "demo";
const standaloneDemo = demo && window.self === window.top;
const Installed = demo ? null : defineAsyncComponent(() => import("./pages/installed.vue"));
const GeneralLayout = defineAsyncComponent(() => import("./pages/general/GeneralLayout.vue"));
const { message, show } = useFeedback(1500);
const { t } = useI18n();
const ready = ref(demo);
provide(toastKey, show);
const InsightsLayout = defineAsyncComponent(() => import("./pages/insights/InsightsLayout.vue"));
const activeTab = getActiveTab();
if (!demo) {
	const popupOpenedAt = Date.now();
	cleanupLanguageVersionsCache();
	void activeTab
		.then((tab) => {
			const videoId = watchVideoId(tab?.url);
			if (videoId) renewLanguageVersionsCache(videoId, popupOpenedAt);
		})
		.catch((error) => console.warn("Unable to renew language versions cache for the active tab:", error));
}

type Tab = keyof typeof panels | "insights" | "general";
const tabs: Record<Tab, { icon: string; viewBox: string; filled?: boolean; strokeWidth?: number }> = {
	player: {
		icon: "M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M10 9l5 3-5 3Z",
		viewBox: "3.15 4.15 17.7 15.7",
		strokeWidth: 1.8,
	},
	translate: {
		icon: "M966.40846532 1011.8493111c-18.17633896 0-31.80859289-9.08816895-40.89676184-27.26450789l-63.61718581-127.23436948h-295.36550188l-63.61718474 127.23436948c-9.08816895 22.72042289-36.35267685 31.80859289-59.07310079 18.17633895-27.2645079-9.08816895-36.35267685-36.35267685-22.7204229-54.5290158l77.24943869-149.95479343 154.49887844-308.99775582c13.63225395-22.72042289 36.35267685-40.89676184 63.61718474-40.89676184s49.98493079 13.63225395 63.61718475 40.89676184l154.49887844 308.99775582 77.24943868 149.95479343c9.08816895 22.72042289 0 49.98493079-18.17633788 59.07310081-13.63225395 4.544085-18.17633896 4.544085-27.2645079 4.54408393z m-354.43860267-240.83648607h204.48380922l-104.51394765-204.48380924-99.96986157 204.48380924zM57.59153468 866.43860267c-18.17633896 0-31.80859289-9.08816895-40.89676185-27.26450789-9.08816895-22.72042289 0-49.98493079 22.72042396-59.0731008 99.96986265-49.98493079 190.85155528-118.14620054 263.55690897-199.93972424-49.98493079-68.16126974-90.88169264-136.32253949-118.14620054-204.48380923-9.08816895-22.72042289 4.544085-49.98493079 27.26450791-59.07310081 22.72042289-9.08816895 49.98493079 4.544085 59.07310081 27.26450792 22.72042289 54.52901579 49.98493079 109.0580316 86.33760761 159.04296343 63.61718473-90.88169264 109.0580316-190.85155528 136.32253949-299.90958687H57.59153468c-27.2645079 0-45.44084685-18.17633896-45.44084578-45.44084685s18.17633896-45.44084685 45.44084578-45.44084686h259.01282502V57.59153468c0-27.2645079 18.17633896-45.44084685 45.44084686-45.44084578s45.44084685 18.17633896 45.44084685 45.44084578v54.52901579h254.46874003c27.2645079 0 45.44084685 18.17633896 45.44084686 45.44084686s-18.17633896 45.44084685-45.44084686 45.44084685h-72.70535475c-27.2645079 136.32253949-90.88169264 263.55691003-172.67521634 372.61494055l27.26450791 27.26450791c18.17633896 18.17633896 18.17633896 45.44084685 0 63.61718581-18.17633896 18.17633896-45.44084685 18.17633896-63.61718475 0l-18.17633895-18.17633896c-77.24943869 86.3376087-172.67521634 159.04296239-281.73324793 213.57197818-9.08816895 0-18.17633896 4.544085-22.72042395 4.544085z",
		viewBox: "0 0 1024 1024",
		filled: true,
	},
	other: {
		icon: "M7 6h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z M14 6h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z M7 13h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z M14 13h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z",
		viewBox: "4.15 4.15 15.7 15.7",
		strokeWidth: 1.6,
	},
	insights: {
		icon: "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z",
		viewBox: "1.65 5.15 20.7 13.7",
		strokeWidth: 2.1,
	},
	general: {
		icon: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
		viewBox: "1.15 1.15 21.7 21.7",
		strokeWidth: 2.2,
	},
};

// Keep existing settings links and the last open subtitle page working after the move.
const initialTab =
	[params.get("tab"), localStorage.getItem("tab")].find(
		(key): key is Tab | "subtitle" => !!key && (key === "subtitle" || Object.hasOwn(tabs, key)),
	) ?? "player";
const tab = ref<Tab>(initialTab === "subtitle" ? "player" : initialTab);
const initialPanel = params.get("panel") ?? localStorage.getItem("panel." + initialTab);
const movedPanel = new Map([
	["player.subtitles.title", "tabs.subtitle.settings"],
	["translate.subtitle.title", "player.subtitles.priority.title"],
	["tabs.subtitle.translation", "player.subtitles.priority.title"],
	["player.subtitles.style.secondary", "player.subtitles.priority.title"],
]).get(initialPanel ?? "");
if (initialTab === "subtitle" || (movedPanel && (initialTab === "player" || initialTab === "translate"))) {
	if (!params.has("tab")) localStorage.setItem("tab", "player");
	tab.value = "player";
	params.set("tab", "player");
	params.set("panel", movedPanel ?? initialPanel ?? "tabs.subtitle.settings");
}
function tabClick(key: Tab) {
	tab.value = key;
	localStorage.setItem("tab", key);
}
const action = demo ? "popup" : params.get("action") || "popup";

const isPopup =
	!demo && !params.has("sourceWindow") && window === window.top && browser.extension?.getViews?.({ type: "popup" })?.includes(window);

const opening = ref(false);
async function openWindow() {
	if (opening.value) return;
	opening.value = true;
	try {
		const opened = await browser.runtime.sendMessage({
			type: "openSettingsWindow",
			create: true,
			sourceWindow: (await activeTab).windowId,
			tab: tab.value,
			panel: document.querySelector<HTMLElement>("[data-panel][aria-current]")?.dataset.panel,
			target: document.querySelector<HTMLElement>("[data-settings-target]")?.dataset.settingsTarget,
		});
		if (!opened) throw new Error("Could not open settings window");
		if (isPopup) window.close();
	} catch (error) {
		console.warn(error);
		show(t("openWindowFailed"));
	} finally {
		opening.value = false;
	}
}

type SettingsRoute = { tab: Tab; panel: string; target?: string };
function navigateSettings(route: SettingsRoute) {
	params.set("tab", route.tab);
	params.set("panel", route.panel);
	if (route.target) params.set("target", route.target);
	else params.delete("target");
	history.replaceState(null, "", location.pathname + "?" + params);
	tab.value = route.tab;
	sourceRevision.value++;
}

if (isPopup && action === "popup") {
	function onNavigate(message: SettingsRoute & { type: string; sourceWindow: number }, _sender: unknown, reply: (ok: boolean) => void) {
		if (message?.type !== "navigateSettingsPopup" || !Object.hasOwn(tabs, message.tab)) return;
		void activeTab.then(
			(source) => {
				if (source?.windowId !== message.sourceWindow) return reply(false);
				navigateSettings(message);
				reply(true);
			},
			() => reply(false),
		);
		return true;
	}
	browser.runtime.onMessage.addListener(onNavigate);
	onBeforeUnmount(() => browser.runtime.onMessage.removeListener(onNavigate));
}

if (!demo && params.has("sourceWindow") && canOpenSettingsWindow() && browser.windows.getCurrent) {
	const current = browser.windows.getCurrent().catch(() => null);
	let settingsWindowId: number | undefined;
	let lastSource = activeTab;
	void current.then((win) => {
		if (win?.type !== "popup" || win.id == null) return;
		settingsWindowId = win.id;
		if (!win.width || !win.height) return;
		return browser.windows
			.update(win.id, {
				width: win.width + 800 - window.innerWidth,
				height: win.height + 600 - window.innerHeight,
			})
			.catch(() => {});
	});
	function onSource(
		message: { type: string; id: number; sourceWindow: number; tab?: Tab; panel?: string; target?: string },
		_sender: unknown,
		reply: (ok: boolean) => void,
	) {
		if (message?.type === "identifySettingsWindow" && settingsWindowId != null && message.id === settingsWindowId) {
			reply(true);
			return;
		}
		if (message?.type !== "settingsSource") return;
		void current.then(async (win) => {
			if (!win || message.id !== win.id) return;
			params.set("sourceWindow", String(message.sourceWindow));
			const previous = lastSource;
			const next = getActiveTab();
			lastSource = next;
			if (message.tab && Object.hasOwn(tabs, message.tab) && message.panel) {
				navigateSettings({ tab: message.tab, panel: message.panel, target: message.target });
				return;
			}
			const [before, after] = await Promise.all([previous.catch(() => undefined), next.catch(() => undefined)]);
			if (next !== lastSource || (before && before.id === after?.id && before.url === after?.url)) return;
			if (tab.value === "insights") {
				params.set("tab", tab.value);
				const panel = document.querySelector<HTMLElement>("[data-panel][aria-current]")?.dataset.panel;
				if (panel) params.set("panel", panel);
			}
			history.replaceState(null, "", location.pathname + "?" + params);
			if (tab.value !== "general") sourceRevision.value++;
		});
	}
	browser.runtime.onMessage.addListener(onSource);
	onBeforeUnmount(() => browser.runtime.onMessage.removeListener(onSource));
}

if (!demo && action === "popup") {
	const config = useConfigStore();
	// A toolbar click can race window creation or a background restart.
	void (async () => {
		if (isPopup && canOpenSettingsWindow()) {
			const source = await activeTab.catch(() => undefined);
			if (
				source &&
				(await browser.runtime.sendMessage({ type: "openSettingsWindow", sourceWindow: source.windowId }).catch(() => false))
			) {
				window.close();
				return;
			}
		}
		if (!isExtensionIncognito()) {
			void browser.runtime.sendMessage({ type: "telemetry:popupOpened", incognito: false }).catch(() => {});
		}
		await initConfig(config, (error) => show(t(saveErrorKey(error))));
		ready.value = true;
	})();
}

if (branding.isSafari && !demo && action === "popup" && !params.has("sourceWindow") && window === window.top) {
	document.body.classList.add("safari-popup");
} else if (!isPopup) {
	document.body.style.width = "initial";
	document.body.style.height = "initial";
}

provide("setTab", (v: Tab) => {
	tab.value = v;
});
</script>

<style lang="scss">
@use "./style/selection";

.page-toast {
	position: fixed;
	z-index: 10000;
	left: 50%;
	bottom: 50px;
	transform: translateX(-50%);
	max-width: calc(100% - 100px);
	width: max-content;
	padding: 8px 12px;
	border-radius: 6px;
	background: var(--settings-scrim);
	color: var(--settings-surface);
	font-size: 13px;
	line-height: 1.4;
	text-align: center;
	pointer-events: none;
}

.panel-slide-enter-active,
.panel-slide-leave-active,
.slide-fade-enter-active,
.slide-fade-leave-active {
	transition:
		transform 0.14s ease,
		opacity 0.14s ease;
}

.panel-slide-enter-from,
.panel-slide-leave-to {
	transform: translateX(12px);
	opacity: 0;
	&:dir(rtl) {
		transform: translateX(-12px);
	}
}

@media (prefers-reduced-motion: reduce) {
	.slide-fade-enter-active,
	.slide-fade-leave-active,
	.panel-slide-enter-active,
	.panel-slide-leave-active {
		transition: none;
	}
}

.slide-fade-enter-from,
.slide-fade-leave-to {
	transform: translateY(-6px);
	opacity: 0;
}

.slide-fade-enter-to,
.slide-fade-leave-from {
	transform: translateY(0);
	opacity: 1;
}

header {
	position: fixed;
	z-index: 9999;
	height: 44px;
	width: 100%;
	top: 0;
	display: flex;
	border-bottom: 1px solid var(--settings-divider);
	box-shadow: 0 2px 12px var(--settings-shadow-soft);
	background: var(--settings-surface);

	> div {
		display: flex;
		align-items: center;

		&.brand {
			flex: 0 0 var(--sidebar-width);
			justify-content: center;
			border-inline-end: 1px solid #00000008;
		}

		&.tabs {
			margin-inline-start: 16px;
			gap: 2px;
			overflow-x: auto;
			@media (max-width: 560px) {
				margin-inline-start: 6px;
			}
		}

		&.actions {
			margin-inline-start: auto;
			padding-inline-end: 8px;
			gap: 6px;
			flex-shrink: 0;

			.version {
				font-size: 10px;
				line-height: 1;
				color: var(--settings-disabled);
			}

			.demo-label {
				color: var(--settings-badge);
				background: var(--settings-badge-bg);
				border-radius: 6px;
				padding: 3px 7px;
				font-size: 11px;
				font-weight: 600;
			}

			.install-link {
				color: var(--settings-accent-ink);
				font-size: 12px;
				font-weight: 600;
				text-decoration: none;

				&:hover {
					text-decoration: underline;
				}
			}
		}
	}

	.item {
		appearance: none;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 5px 0;
		height: 100%;
		line-height: normal;
		text-align: center;
		border: none;
		background: none;
		color: var(--settings-text);
		cursor: pointer;
		word-break: keep-all;
		white-space: nowrap;
		font-size: 12px;
		font-weight: 500;
		flex: 0 0 auto;

		&.open-window {
			width: 32px;
			transition: color 0.18s;
		}

		&:is(button) > span {
			display: flex;
			align-items: center;
			gap: 6px;
			height: 30px;
			padding: 4px 10px;
			border-radius: 6px;
			@include selection.menu-transition;
			@media (min-width: 726px) and (max-width: 900px) {
				padding-inline: 6px;
				gap: 4px;
			}
			@media (max-width: 725px) {
				padding-inline: 8px;
			}
		}
		@media (max-width: 725px) {
			&:is(button):not(.active) > span > span {
				display: none;
			}
		}
		@media (max-width: 480px) {
			&:is(button).active > span > span {
				display: none;
			}
		}

		.tab-icon {
			width: 16px;
			height: 16px;
			flex: 0 0 auto;
			fill: none;
			stroke: currentColor;
			stroke-linecap: round;
			stroke-linejoin: round;

			&.tab-icon-filled {
				fill: currentColor;
				stroke: none;
			}
		}

		&:hover {
			color: var(--settings-accent-ink);

			&:not(.active):is(button) > span {
				background-color: var(--settings-bg);
			}
		}

		&.active > span {
			@include selection.menu;
		}

		&:focus-visible {
			outline: 2px solid var(--settings-accent);
			outline-offset: -3px;
			border-radius: 7px;
		}

		&.logo {
			display: flex;
			width: auto;
			flex: 0 0 auto;
			align-items: center;
			justify-content: flex-start;
			background: transparent;
			color: var(--settings-text);
			cursor: pointer;

			img {
				width: 28px;
				height: 28px;
				margin-right: 5px;
			}

			span {
				font-weight: 700;
				font-size: 15px;
				line-height: 12px;
				font-family: "Trebuchet MS", serif;
				display: flex;
				flex-direction: column;
				text-align: left;

				small {
					font-size: 7px;
					line-height: 7px;
					color: var(--settings-muted);
				}
			}

			@media (max-width: 560px) {
				img {
					margin: 0;
				}
				span {
					display: none;
				}
			}
		}
	}
}
</style>
