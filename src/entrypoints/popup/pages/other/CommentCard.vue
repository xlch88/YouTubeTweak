<template>
	<div id="other-comment" class="grouped-settings">
		<SettingsPreview>
			<div class="comments-preview">
				<article v-for="author in authors" :key="author.handle">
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
		<section>
			<h2>YouTube Music</h2>
			<div class="card">
				<SettingSwitch v-model="config['comment.hideMusic']" label-key="comment.context.checkbox.hideMusic" />
			</div>
		</section>
	</div>
</template>
<script setup lang="ts">
import SettingsPreview from "../../components/SettingsPreview.vue";
import { ref } from "vue";
import { relativeTime } from "../../util/i18n";
import SettingSwitch from "../../components/SettingSwitch.vue";
import useConfigStore from "../../util/config";
import { useTranslationPreview } from "../translate/preview";
const config = useConfigStore();
const example = useTranslationPreview();
const authors = [
	{ nickname: "Mika Tanaka", handle: "@Mika", days: 2, long: true },
	{ nickname: "Sora Films", handle: "@Sora", days: 1 },
];
const expanded = ref(false);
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
</style>
