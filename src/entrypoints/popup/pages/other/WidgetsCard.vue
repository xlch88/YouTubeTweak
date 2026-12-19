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
								<th scope="col">{{ $t("other.shortcuts.list.enabled") }}</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="widget in widgets"
								:key="widget.key"
								:class="{ off: !config[widget.key] }"
								@click="editing = widget.key"
							>
								<th scope="row">
									<button type="button" class="action" :aria-label="$t(widget.key + '.name')">
										<svg viewBox="0 0 24 24" aria-hidden="true">
											<path :d="widget.icon" />
										</svg>
										<span>
											{{ $t(widget.key + ".name") }}{{ widget.tag }}
											<small>{{ $t(widget.key + ".description") }}</small>
										</span>
									</button>
								</th>
								<td @click.stop>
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
	tbody {
		.action:hover,
		.form-item:hover {
			background: transparent;
		}
		.form-item:hover > input[type="checkbox"]:not(:checked):not(:disabled) {
			background: var(--settings-border-strong);
		}
	}
	.action {
		text-align: start;
		width: 100%;
		padding-inline: 0;
		justify-content: flex-start;
		height: auto;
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
