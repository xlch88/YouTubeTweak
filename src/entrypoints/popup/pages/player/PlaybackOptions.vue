<template>
	<div class="grouped-settings">
		<QualityCard />
		<PlaybackSpeedCard />
		<PlayerOtherCard />
	</div>
</template>

<script setup lang="ts">
import QualityCard from "./QualityCard.vue";
import PlaybackSpeedCard from "./PlaybackSpeedCard.vue";
import PlayerOtherCard from "./PlayerOtherCard.vue";
</script>
