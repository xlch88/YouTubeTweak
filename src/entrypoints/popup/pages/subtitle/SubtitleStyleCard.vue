<template>
	<div id="player-subtitle-style" class="grouped-settings">
		<SettingsPreview compact pinned>
			<div
				class="caption-scene"
				:style="{
					'--max-scale': enabled ? Math.max(100, primary.scale ?? 100, showSecondary ? (secondary.scale ?? 100) : 100) : 100,
				}"
			>
				<span :style="subtitleStyle(enabled ? primary : native)">{{ $t("player.subtitles.style.sample") }}</span>
				<span v-if="showSecondary" :style="subtitleStyle(enabled ? secondary : native)">{{
					locale.startsWith("en") ? "晚风吹过山谷，星星亮了起来" : "Stars appear above the valley"
				}}</span>
			</div>
		</SettingsPreview>
		<div class="card">
			<SettingSwitch
				v-model="config['player.settings.subtitleStyle']"
				label-key="player.subtitles.style.enable"
				help="player-subtitle-style"
			/>
		</div>
		<template v-if="enabled">
			<SettingsTabs
				v-if="showSecondary"
				v-model="selectedRole"
				:items="tabs"
				sliding
				:label="$t('player.subtitles.style.title')"
				v-slot="{ item }"
			>
				{{ $t("player.subtitles.style." + item) }}
			</SettingsTabs>
			<SettingsPanels :index="tabs.indexOf(role)">
				<div class="style-layout" :key="role">
					<div class="card">
						<SettingSwitch v-if="role === 'secondary'" v-model="inherit" label-key="player.subtitles.style.inherit" />
						<SettingsTabs
							:items="names"
							:model-value="selected"
							:label="$t('player.subtitles.style.title')"
							:item-label="
								(name) =>
									['variety', 'cinema', 'blue', 'minimal'].includes(name)
										? $t('player.subtitles.style.' + name)
										: $t('player.subtitles.style.title') + ' ' + (names.indexOf(name) + 1)
							"
							@update:model-value="applyPreset"
						>
							<template #default="{ item }">
								<span class="caption-swatch"><span :style="subtitleStyle(presets[item])">Aa</span></span>
							</template>
						</SettingsTabs>
					</div>
					<div class="style-columns">
						<div v-for="(column, index) in controls" :key="index" class="card">
							<template v-if="index === 0">
								<div class="form-item">
									<span>{{ $t("player.subtitles.style.font") }}</span>
									<LanguagePicker
										:label="t('player.subtitles.style.font')"
										:items="fonts"
										:selected="appearance.font || ''"
										:search-label="t('player.subtitles.style.searchFonts')"
										:empty-label="t('player.subtitles.style.emptyFonts')"
										@open="loadFonts"
										@select="(font) => save({ ...appearance, font })"
									>
										<span class="font-name" :style="{ fontFamily: captionFont(appearance.font) }">{{
											fonts.find((item) => item.code === (appearance.font || ""))?.name
										}}</span>
										<template #option="{ item }">
											<span :style="{ fontFamily: captionFont(item.code) }">{{ item.name }}</span>
											<span :style="{ fontFamily: captionFont(item.code) }">Aa</span>
										</template>
										<template v-if="fontError" #footer>
											<small role="alert">{{ t("player.subtitles.style.fontError") }}</small>
										</template>
									</LanguagePicker>
								</div>
								<SettingSwitch v-model="bold" label-key="player.subtitles.style.bold" />
							</template>
							<template v-for="[key, range, min, max] in column" :key="key">
								<label class="form-item colors">
									{{ $t("player.subtitles.style." + key) }}
									<input
										type="color"
										:value="appearance[key] ?? appearance.background"
										@input="
											draft = {
												...appearance,
												outlineColor: appearance.outlineColor ?? appearance.background,
												[key]: ($event.target as HTMLInputElement).value,
											}
										"
										@change="save()"
										@blur="save()"
									/>
								</label>
								<RangeInput
									:id="'subtitle-' + range"
									:label="$t('player.subtitles.style.' + range)"
									:min="min"
									:max="max"
									:value="appearance[range] ?? 100"
									@input="(value) => (draft = { ...appearance, [range]: value })"
									@change="save()"
								/>
							</template>
						</div>
					</div>
					<details class="shadow card">
						<summary class="form-item">
							{{ t("player.subtitles.style.shadowColor") }}
							<svg
								viewBox="0 0 16 16"
								width="16"
								height="16"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
								aria-hidden="true"
							>
								<path d="m3 6 5 5 5-5" />
							</svg>
						</summary>
						<div class="style-columns">
							<div>
								<div class="form-item colors">
									<label
										>{{ t("player.subtitles.style.shadowColor") }}
										<input
											type="color"
											:value="shadow.shadowColor"
											@input="draft = { ...appearance, shadowColor: ($event.target as HTMLInputElement).value }"
											@change="save()"
											@blur="save()"
										/>
									</label>
								</div>
								<RangeInput
									v-for="key in ['shadowOpacity', 'shadowBlur'] as const"
									:key="key"
									:id="'subtitle-' + key"
									:label="t('player.subtitles.style.' + key)"
									:min="0"
									:max="key === 'shadowOpacity' ? 100 : 50"
									:value="shadow[key]"
									@input="(value) => (draft = { ...appearance, [key]: value })"
									@change="save()"
								/>
							</div>
							<div class="form-item offset">
								<span>{{ t("player.subtitles.style.offset") }}</span>
								<div
									class="pad"
									aria-hidden="true"
									@pointerdown="startOffset"
									@pointermove="moveOffset"
									@lostpointercapture="save()"
								>
									<i :style="{ left: 50 + shadow.shadowX + '%', top: 50 + shadow.shadowY + '%' }"></i>
								</div>
								<label v-for="axis in ['X', 'Y'] as const" :key="axis"
									>{{ axis }}
									<input
										type="number"
										min="-50"
										max="50"
										:value="shadow[`shadow${axis}`]"
										@change="setOffset(axis, $event)"
									/>
								</label>
							</div>
						</div>
					</details>
				</div>
			</SettingsPanels>
		</template>
	</div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import defaults from "@/defaultConfig";
import { bilingualCaptions } from "@/util/subtitleTracks";
import { captionFont, shadowDefaults, subtitleStyle, type SubtitleAppearance } from "@/util/subtitleStyle";
import LanguagePicker from "../../components/LanguagePicker.vue";
import RangeInput from "../../components/RangeInput.vue";
import SettingsPreview from "../../components/SettingsPreview.vue";
import SettingsPanels from "../../components/SettingsPanels.vue";
import { usePanel } from "../../util/navigation";
import SettingsTabs from "../../components/SettingsTabs.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";

const config = useConfigStore();
const { locale, t } = useI18n();
const enabled = computed(() => config["player.settings.subtitleStyle"]);
const native = { color: "#ffffff", background: "#080808", opacity: 75, outline: 0 };
const controls = [
	[["background", "opacity", 0, 100]],
	[
		["color", "scale", 60, 200],
		["outlineColor", "outline", 0, 40],
	],
] as const;
const presets: Record<string, SubtitleAppearance> = {
	plain: defaults["player.settings.subtitleAppearance"],
	variety: {
		color: "#ffffff",
		background: "#000000",
		opacity: 0,
		outline: 12,
		bold: true,
		font: "kai",
		shadowX: 8,
		shadowY: 10,
		shadowBlur: 8,
		shadowOpacity: 90,
	},
	minimal: { color: "#ffffff", background: "#000000", opacity: 0, outline: 0, shadowOpacity: 0 },
	cinema: { color: "#ffdf69", background: "#18100b", opacity: 0, outline: 11 },
	midnight: { color: "#b9fff4", background: "#081c32", opacity: 80, outline: 0 },
	rose: { color: "#fff1f5", background: "#722349", opacity: 78, outline: 0 },
	paper: { color: "#201d29", background: "#fff5dc", opacity: 93, outline: 0 },
	blue: { color: "#ffffff", background: "#00336c", opacity: 0, outline: 16, bold: true },
	gray: { color: "#ffffff", background: "#2f2f2f", opacity: 0, outline: 16, bold: true, scale: 67 },
};
const names = Object.keys(presets);
const tabs = ["primary", "secondary"] as const;
const selectedRole = usePanel("player.subtitles.style", tabs);
const showSecondary = computed(() => bilingualCaptions(config));
const role = computed(() => (showSecondary.value ? selectedRole.value : "primary"));
const draft = ref<SubtitleAppearance>();
watch(role, () => {
	draft.value = undefined;
});
const primary = computed(() => (role.value === "primary" && draft.value ? draft.value : config["player.settings.subtitleAppearance"]));
const secondary = computed(() => {
	if (role.value === "secondary" && draft.value) return draft.value;
	const style = config["player.settings.secondaryAppearance"];
	return style === "inherit" ? primary.value : style;
});
const appearance = computed(() => (role.value === "primary" ? primary.value : secondary.value));
const shadow = computed(() => ({ ...shadowDefaults, ...appearance.value }));
const families = ref<{ fontId: string; displayName: string }[]>([]);
const loading = ref(false);
const fontError = ref(false);
const fonts = computed(() => {
	const items = new Map([
		["", "YouTube"],
		["system-ui", t("player.subtitles.style.system")],
		["sans-serif", t("player.subtitles.style.sans")],
		["serif", t("player.subtitles.style.serif")],
		["kai", t("player.subtitles.style.kai")],
	]);
	for (const { fontId, displayName } of families.value) {
		if (fontId && fontId.length <= 128 && !items.has(fontId)) items.set(fontId, displayName || fontId);
	}
	const selected = appearance.value.font;
	if (selected && !items.has(selected)) items.set(selected, selected);
	return Array.from(items, ([code, name]) => ({ code, name }));
});
async function loadFonts() {
	if (!browser.fontSettings?.getFontList || loading.value || families.value.length) return;
	loading.value = true;
	fontError.value = false;
	try {
		const local = await browser.fontSettings.getFontList();
		const collator = new Intl.Collator(locale.value);
		families.value = local.sort((a, b) => collator.compare(a.displayName, b.displayName));
		fontError.value = !families.value.length;
	} catch {
		fontError.value = true;
	} finally {
		loading.value = false;
	}
}

function startOffset(event: PointerEvent) {
	if (event.button !== 0 || !event.isPrimary) return;
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	moveOffset(event);
}
function moveOffset(event: PointerEvent) {
	const pad = event.currentTarget as HTMLElement;
	if (!pad.hasPointerCapture(event.pointerId)) return;
	const rect = pad.getBoundingClientRect();
	const offset = (n: number) => Math.max(-50, Math.min(50, Math.round(n * 100) - 50));
	draft.value = {
		...appearance.value,
		shadowX: offset((event.clientX - rect.left) / rect.width),
		shadowY: offset((event.clientY - rect.top) / rect.height),
	};
}
function setOffset(axis: "X" | "Y", event: Event) {
	const input = event.target as HTMLInputElement;
	const value = Math.max(-50, Math.min(50, Math.round(input.valueAsNumber || 0)));
	input.value = String(value);
	save({ ...appearance.value, [`shadow${axis}`]: value });
}
const inherit = computed({
	get: () => config["player.settings.secondaryAppearance"] === "inherit",
	set: (value: boolean) => (config["player.settings.secondaryAppearance"] = value ? "inherit" : { ...primary.value }),
});
const bold = computed({
	get: () => !!appearance.value.bold,
	set: (value: boolean) => save({ ...appearance.value, bold: value }),
});
const selected = computed(() => {
	const style = JSON.stringify(subtitleStyle(appearance.value));
	return names.find((name) => JSON.stringify(subtitleStyle(presets[name])) === style) ?? "";
});

function applyPreset(name: string) {
	if (showSecondary.value && role.value === "primary" && inherit.value && (name === "blue" || name === "gray")) {
		config.$patch((state) => {
			state["player.settings.secondaryAppearance"] = { ...primary.value };
			state["player.settings.subtitleAppearance"] = { ...presets[name] };
		});
	} else save({ ...presets[name] });
}

function save(next: SubtitleAppearance | undefined = draft.value) {
	if (next) config[role.value === "primary" ? "player.settings.subtitleAppearance" : "player.settings.secondaryAppearance"] = next;
	draft.value = undefined;
}
</script>

<style scoped lang="scss">
@use "../../../../inject/plugins/player-subtitle-style" as subtitle;

#player-subtitle-style {
	> .settings-tabs {
		margin: 0;
	}
	.style-layout {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.style-columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
		gap: 12px;
		:deep(.numeric) {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(52px, 0.85fr) 50px;
			gap: 6px;
			padding-inline: 12px;
			span {
				font-size: 13px;
				line-height: 1.2;
			}
			input[type="number"],
			input[type="range"] {
				width: 100%;
				min-width: 0;
				box-sizing: border-box;
			}
		}
	}
	.font-name {
		max-width: 155px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.shadow {
		summary {
			cursor: pointer;
			list-style: none;
			justify-content: space-between;
		}
		&[open] summary svg {
			transform: rotate(180deg);
		}
		.offset {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 4px 14px;
			border-inline-start: 1px solid var(--settings-hover);
			span {
				grid-column: 2;
			}
			label {
				display: flex;
				gap: 6px;
				align-items: center;
			}
			input {
				width: 64px;
			}
			.pad {
				grid-column: 1;
				grid-row: 1/4;
				position: relative;
				width: 100px;
				height: 100px;
				cursor: crosshair;
				touch-action: none;
				border-radius: 9px;
				margin-inline: 6px;
				background:
					linear-gradient(var(--settings-border) 0 0) center / 1px 100% no-repeat,
					linear-gradient(var(--settings-border) 0 0) center / 100% 1px no-repeat,
					var(--settings-control);
				i {
					position: absolute;
					width: 12px;
					height: 12px;
					border-radius: 50%;
					transform: translate(-50%, -50%);
					background: var(--settings-accent);
					box-shadow: 0 0 0 2px var(--settings-surface);
					pointer-events: none;
				}
			}
		}
	}
}
.caption-scene,
.caption-swatch {
	display: grid;
	place-items: center;
	background:
		radial-gradient(circle at 73% 34%, #ffefd0 0 4cqh, transparent 4.3cqh),
		linear-gradient(160deg, transparent 58%, #283357 58.5%) right bottom / 53% 75% no-repeat,
		linear-gradient(17deg, #19223e 30%, transparent 30.5%) left bottom / 80% 75% no-repeat,
		linear-gradient(165deg, #323f76, #bd8298 48%, #ffd092 77%, #885775);
	span {
		@include subtitle.caption;
		padding: 0.04em 0.24em;
	}
}
.caption-scene {
	height: 100%;
	align-content: center;
	font-size: min(4cqw, 24px, calc(3600cqh / var(--max-scale)), calc(630cqw / var(--max-scale)));
	line-height: 1.24;
	text-align: center;
}
.caption-swatch {
	background: linear-gradient(135deg, #454974, #c48c92);
	border-radius: 5px;
	height: 38px;
	font:
		21px Arial,
		sans-serif;
}
.colors {
	justify-content: space-between;
	gap: 8px;
	flex-wrap: wrap;
	label {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex: 1;
		gap: 6px;
	}
	input {
		width: 38px;
		height: 26px;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
		&::-webkit-color-swatch-wrapper {
			padding: 0;
		}
		&::-webkit-color-swatch {
			border: 1px solid var(--settings-control);
			border-radius: 6px;
		}
	}
}
</style>
