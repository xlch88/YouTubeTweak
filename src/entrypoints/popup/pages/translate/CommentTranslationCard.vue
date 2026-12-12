<template>
	<div class="grouped-settings">
		<SettingsPreview>
			<div class="comments-preview">
				<article>
					<div class="avatar">M</div>
					<div>
						<strong>@Mika</strong>
						<template v-for="key in lines" :key="key">
							<div dir="auto">{{ example.source[key] }}</div>
							<div
								v-if="enabled && config['comment.lineByLineTranslate']"
								class="translation"
								:lang="example.lang"
								dir="auto"
							>
								{{ example.translated[key] }}
							</div>
						</template>
						<div
							v-if="enabled && !config['comment.lineByLineTranslate']"
							class="translation block"
							:lang="example.lang"
							dir="auto"
						>
							<div v-for="key in lines" :key="key">{{ example.translated[key] }}</div>
						</div>
					</div>
				</article>
				<article>
					<div class="avatar">S</div>
					<div>
						<strong>@Sora</strong>
						<div dir="auto">{{ example.skipped.lake }}</div>
						<template v-if="enabled && config['comment.showManualTranslateButtonForSkippedLanguages']">
							<div v-if="expanded" class="translation" :lang="example.lang" dir="auto">{{ example.translated.lake }}</div>
							<button v-else type="button" @click="expanded = true">
								<svg
									width="15"
									height="15"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.7"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<path d="M3 6h11M8 3v3m4 0q-1 7-9 11M5 9q2 4 6 6m1 6 5-12 5 12m-8-4h6" />
								</svg>
								{{ $t("tabs.translate.title") }}
							</button>
						</template>
					</div>
				</article>
			</div>
		</SettingsPreview>
		<section>
			<h2>{{ $t("translate.comment.title") }}</h2>
			<div id="translate-comment" class="card">
				<SettingSwitch
					v-model="config['comment.autoTranslate']"
					label-key="comment.context.checkbox.autoTranslate"
					help="translate-comment-content"
				/>
				<SettingSwitch
					v-model="config['comment.lineByLineTranslate']"
					label-key="comment.context.checkbox.lineByLineTranslate"
					help="translate-comment-line-by-line"
					:disabled="!enabled"
				/>
				<SettingSwitch
					v-model="config['comment.showManualTranslateButtonForSkippedLanguages']"
					label-key="comment.context.checkbox.showManualTranslateButtonForSkippedLanguages"
					help="translate-comment-manual-button"
					:disabled="!enabled"
				/>
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { computed, ref, watch, onDeactivated } from "vue";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import { useTranslationPreview } from "./preview";
const config = useConfigStore();
const enabled = computed(() => config["comment.autoTranslate"]);
const example = useTranslationPreview();
const lines = ["beautiful", "visit"] as const;
const expanded = ref(false);
watch([enabled, () => config["comment.showManualTranslateButtonForSkippedLanguages"], example], () => (expanded.value = false));
onDeactivated(() => (expanded.value = false));
</script>
<style scoped lang="scss">
.comments-preview {
	article {
		.translation {
			color: var(--settings-accent-ink);
			&.block {
				border-inline-start: 2px solid #e5d5f4;
				padding-inline-start: 8px;
				margin-top: 4px;
			}
		}
		button {
			display: flex;
			align-items: center;
			gap: 4px;
			padding: 4px 8px;
			margin-top: 4px;
			color: var(--settings-accent-ink);
			background: var(--settings-accent-soft);
			border: none;
			border-radius: 8px;
			font: inherit;
			cursor: pointer;
			&:hover {
				background: #ecdcff;
			}
		}
	}
}
#translate-comment .form-item:has(input:disabled) {
	color: var(--settings-disabled);
	cursor: default;
}
</style>
