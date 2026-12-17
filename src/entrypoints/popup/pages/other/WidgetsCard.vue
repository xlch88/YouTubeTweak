<template>
	<div id="other-widgets" :data-settings-target="editing">
		<Transition name="panel-slide" mode="out-in" @before-leave="(el) => el.setAttribute('inert', '')">
			<WidgetSettings v-if="editing" :widget="editing" @back="editing = null" />
			<div v-else class="workspace rules-workspace">
				<div class="list">
					<table class="data-table" :aria-label="$t('other.widgets.title')">
						<thead>
							<tr>
								<th scope="col">{{ $t("other.widgets.title") }}</th>
								<th scope="col"></th>
								<th scope="col">{{ $t("other.shortcuts.list.enabled") }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="widget in widgets" :key="widget.key" :class="{ off: !config[widget.key] }">
								<th scope="row">
									<label class="action" :for="widget.key">
										<svg viewBox="0 0 24 24" aria-hidden="true">
											<path :d="widget.icon" />
										</svg>
										<span>
											{{ $t(widget.key + ".name") }}{{ widget.tag }}
											<small>{{ $t(widget.key + ".description") }}</small>
										</span>
									</label>
								</th>
								<td>
									<button
										type="button"
										:title="$t('player.hidePlayerButtons.checkbox.settings')"
										:aria-label="$t(widget.key + '.name') + ' · ' + $t('player.hidePlayerButtons.checkbox.settings')"
										@click="editing = widget.key"
									>
										<svg viewBox="0 0 24 24" aria-hidden="true">
											<path
												d="M10 2h4l.6 2.6 2.5 1.5 2.6-.8 2 3.4-2 2v2.6l2 2-2 3.4-2.6-.8-2.5 1.5L14 22h-4l-.6-2.6-2.5-1.5-2.6.8-2-3.4 2-2v-2.6l-2-2 2-3.4 2.6.8 2.5-1.5z"
											/>
											<circle cx="12" cy="12" r="3.5" />
										</svg>
									</button>
								</td>
								<td>
									<label class="form-item">
										<input
											:id="widget.key"
											type="checkbox"
											v-model="config[widget.key]"
											:aria-label="$t(widget.key + '.name') + widget.tag"
										/>
									</label>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		</Transition>
	</div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { widgets, type WidgetKey } from "@/util/functionButtons";
import useConfigStore from "../../util/config";
import WidgetSettings from "./WidgetSettings.vue";
import { params } from "../../util/popup";

const editing = ref<WidgetKey | null>(widgets.find((widget) => widget.key === params.get("target"))?.key ?? null);
params.delete("target");
const config = useConfigStore();
</script>

<style scoped lang="scss">
#other-widgets {
	height: 100%;
	background: var(--settings-bg);
	.list thead th:nth-child(2) {
		width: 36px;
	}
	.action {
		cursor: pointer;
		gap: 10px;
		padding-block: 6px;

		svg {
			color: var(--settings-accent-ink);
			width: 20px;
			height: 20px;
		}
		small {
			display: block;
			margin-top: 3px;
			font-size: 12px;
			color: var(--settings-muted);
		}
	}
}
</style>
