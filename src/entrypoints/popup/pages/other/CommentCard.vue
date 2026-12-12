<template>
	<div id="other-comment" class="grouped-settings">
		<SettingsPreview v-if="visibleAuthors.length">
			<div class="comments-preview">
				<article v-for="author in visibleAuthors" :key="author.handle">
					<div class="avatar">{{ author.nickname[0] }}</div>
					<div>
						<strong>
							<template v-if="config['comment.nickname']">{{ author.nickname }}</template>
							<span :class="{ muted: config['comment.nickname'] }">{{ author.handle }}</span>
							<time>{{ relativeTime.format(-author.days, "day") }}</time>
						</strong>
						<template v-if="author.long">
							<div dir="auto">{{ example.translated.title }} 🌅</div>
							<div><span class="timestamp">0:24</span> {{ example.translated.sunset }}</div>
							<Transition name="disclosure"
								><div v-if="config['comment.autoShowMore'] || expanded">
									<div><span class="timestamp">2:16</span> {{ example.translated.lake }}</div>
									<div dir="auto">{{ example.translated.visit }}</div>
								</div></Transition
							>
							<button
								v-if="!config['comment.autoShowMore']"
								type="button"
								:aria-expanded="expanded"
								@click="expanded = !expanded"
							>
								{{ $t(expanded ? "translate.watch.less" : "translate.watch.more") }}
							</button>
						</template>
						<div v-else dir="auto">{{ example.translated.beautiful }} ✨</div>
					</div>
				</article>
			</div>
		</SettingsPreview>
		<section>
			<div class="card">
				<SettingSwitch
					v-model="config['comment.nickname']"
					label-key="other.comment.checkbox.showNickname"
					help="other-comment-nickname"
				/>
				<SettingSwitch
					v-model="config['comment.autoShowMore']"
					label-key="comment.context.checkbox.autoShowMore"
					help="other-comment-auto-more"
					@change="expanded = false"
				/>
			</div>
		</section>
		<section class="blocked-users">
			<details class="card" @toggle="revealList">
				<summary class="form-item">
					<span>{{ $t("other.comment.blockedUsers") }}</span>
					<DocsHelpLink anchor="other-comment-blocked-users" />
					<output>{{ blocked.size }}</output>
					<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
						<path d="m6 3 5 5-5 5" />
					</svg>
				</summary>
				<div class="accounts" :inert="saving">
					<div v-for="[key, handle] of blocked" :key="key" class="form-item">
						<span dir="auto">{{ handle }}</span><RemoveItem :name="handle" @click="remove(key)" />
					</div>
				</div>
				<button
					type="button"
					class="form-item add divided"
					v-if="!editing"
					@click="
						editing = true;
						nextTick(() => input?.focus());
					"
				>
					<AddIcon />
					{{ $t("other.comment.addAccount") }}
				</button>
				<div class="form-item editor divided" v-else>
					<textarea
						ref="input"
						:readonly="saving"
						v-model="draft"
						:rows="Math.min(4, draft.split('\n').length)"
						placeholder="@username"
						:aria-label="$t('other.comment.addAccount')"
						aria-describedby="blocked-hint"
						spellcheck="false"
						autocapitalize="off"
						@keydown.enter.exact="submit"
						@keydown.esc="cancel"
					/>
					<button type="button" :disabled="saving || !pending.size" @click="submit">
						{{ $t("other.shortcuts.button.confirmAdd") }}
					</button>
					<button type="button" :disabled="saving" @click="cancel" :aria-label="$t('other.shortcuts.button.cancel')">×</button>
				</div>
			</details>
			<p id="blocked-hint">{{ $t("other.comment.blockedHint", { at: "@" }) }}</p>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import AddIcon from "../../components/AddIcon.vue";
import { computed, ref, nextTick, inject } from "vue";
import { useI18n } from "vue-i18n";
import { relativeTime } from "../../util/i18n";
import { parseBlockedUsers } from "@/util/blockedUsers";
import RemoveItem from "../../components/RemoveItem.vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import DocsHelpLink from "../../components/DocsHelpLink.vue";
import useConfigStore, { saveErrorKey, saveSettings } from "../../util/config";
import { toastKey } from "../../util/feedback";
import { useTranslationPreview } from "../translate/preview";
const config = useConfigStore();
const { t } = useI18n();
const toast = inject(toastKey)!;
const example = useTranslationPreview();
const authors = [
	{ nickname: "Mika Tanaka", handle: "@Mika", days: 2, long: true },
	{ nickname: "Sora Films", handle: "@Sora", days: 1 },
];
const expanded = ref(false);
const blocked = computed(() => parseBlockedUsers(config["comment.blockedUsers"]));
const visibleAuthors = computed(() => authors.filter((author) => !blocked.value.has(author.handle.toLowerCase())));
async function revealList(event: Event) {
	const details = event.target as HTMLDetailsElement;
	if (!details.open) return;
	await Promise.allSettled(
		details
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSTransition)
			.map((animation) => animation.finished),
	);
	if (details.open && details.isConnected) details.parentElement?.scrollIntoView({ block: "nearest" });
}
const editing = ref(false);
const input = ref<HTMLTextAreaElement>();
const draft = ref("");
const saving = ref(false);
const pending = computed(() => {
	const entries = parseBlockedUsers(draft.value);
	for (const key of entries.keys()) if (blocked.value.has(key)) entries.delete(key);
	return entries;
});
async function submit(event: KeyboardEvent | MouseEvent) {
	if (event instanceof KeyboardEvent && event.isComposing) return;
	event.preventDefault();
	if (saving.value || !pending.value.size) return;
	saving.value = true;
	try {
		await saveSettings({
			"comment.blockedUsers": [config["comment.blockedUsers"], ...pending.value.values()].filter(Boolean).join("\n"),
		});
		draft.value = "";
	} catch (error) {
		toast(t(saveErrorKey(error)));
	} finally {
		saving.value = false;
	}
	input.value?.focus();
	nextTick(() => input.value?.scrollIntoView({ block: "nearest" }));
}
function cancel() {
	if (saving.value) return;
	draft.value = "";
	editing.value = false;
}
function remove(key: string) {
	config["comment.blockedUsers"] = config["comment.blockedUsers"]
		.split(/\r?\n/)
		.filter((line: string) => line.trim().normalize("NFC").toLowerCase() !== key)
		.join("\n");
}
</script>
<style scoped lang="scss">
.comments-preview {
	font-size: 14px;
	color: #0f0f0f;
	article {
		strong {
			font-size: 13px;
			.muted {
				color: rgba(0, 0, 0, 0.4);
				margin-inline-start: 5px;
			}
			time {
				color: #606060;
				font-weight: 400;
				margin-inline-start: 6px;
				font-size: 12px;
			}
		}
		.timestamp {
			color: #065fd4;
		}
		button {
			font: inherit;
			font-weight: 500;
			border: 0;
			background: transparent;
			color: #606060;
			padding: 3px 0 0;
			cursor: pointer;
			&:hover {
				text-decoration: underline;
			}
		}
	}
}
.blocked-users {
	summary {
		list-style: none;
		&::-webkit-details-marker {
			display: none;
		}
		output,
		svg {
			color: var(--settings-muted);
		}
	}
	details[open] summary svg {
		transform: rotate(90deg);
	}
	details:not([open]) {
		summary:dir(rtl) svg {
			transform: scaleX(-1);
		}
		& + p {
			display: none;
		}
	}
	.accounts {
		.form-item {
			cursor: default;
		}
	}
	.add,
	.editor {
		width: 100%;
		border: 0;
		font: inherit;
		background: transparent;
	}
	button.add {
		color: var(--settings-accent-ink);
		gap: 6px;
	}
	div.editor {
		cursor: default;
		textarea {
			flex: 1;
			min-width: 0;
			resize: none;
			line-height: 20px;
			font: inherit;
			background: var(--settings-bg);
			border-color: transparent;
		}
		button {
			border: none;
			background: transparent;
			cursor: pointer;
			font: inherit;
			color: var(--settings-accent-ink);
			&:disabled {
				color: var(--settings-disabled);
				cursor: default;
			}
			&:last-child {
				font-size: 20px;
				color: var(--settings-muted);
			}
		}
	}
}
</style>
