<template>
	<div id="other-widgets" class="workspace rules-workspace">
		<div class="list">
			<table class="data-table" :aria-label="$t('other.widgets.title')">
				<thead>
					<tr>
						<th scope="col">{{ $t("other.widgets.title") }}</th>
						<th scope="col">{{ $t("other.shortcuts.list.enabled") }}</th>
					</tr>
				</thead>
				<tbody>
					<tr :class="{ off: !config['other.widgets.metronome'] }">
						<th scope="row">
							<label class="action" for="widget-metronome">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M8 3h8l4 18H4zM12 17l7-13M14 9l4 2M5 17h14" />
								</svg>
								<span>
									{{ $t("other.widgets.metronome.name") }} [WIP]
									<small>{{ $t("other.widgets.metronome.description") }}</small>
								</span>
							</label>
						</th>
						<td>
							<label class="form-item">
								<input
									id="widget-metronome"
									type="checkbox"
									v-model="config['other.widgets.metronome']"
									:aria-label="$t('other.widgets.metronome.name') + ' [WIP]'"
								/>
							</label>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	</div>
</template>

<script setup lang="ts">
import useConfigStore from "../../util/config";

const config = useConfigStore();
</script>

<style scoped lang="scss">
#other-widgets .action {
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
</style>
