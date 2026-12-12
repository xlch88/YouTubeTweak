<template>
	<svg v-if="scene === 'title'" viewBox="0 0 864 486" aria-hidden="true"><PlayerLandscape /></svg>
	<svg v-else-if="scene === 'lake'" viewBox="0 0 160 90" aria-hidden="true">
		<rect width="160" height="90" fill="#ffd996" />
		<circle cx="78" cy="35" r="21" fill="#fffbcd" />
		<path fill="#c68046" d="M0 23 37 41 66 51 91 48 134 30 160 25V58H0Z" />
		<path fill="#f5aa47" d="M0 51H160V90H0Z" />
		<path stroke="#fff3a7" stroke-width="2" d="M53 54h52m-47 5h34m-24 6h27m-38 8h49m-39 8h17" />
		<path fill="#302d39" d="M0 36 59 55 0 60ZM160 33 98 53 160 58ZM0 90V65l60 19 100-16v22" />
	</svg>
	<svg v-else viewBox="0 0 160 90" aria-hidden="true">
		<rect width="160" height="90" fill="#234063" />
		<circle cx="113" cy="30" r="19" fill="#ff865c" />
		<path fill="#ef7354" d="M0 47Q105 29 160 41V90H0Z" />
		<path fill="#563754" d="M0 35 26 41 60 29 106 58 160 40V90H0Z" />
		<path fill="#17182d" d="M0 52 91 73 160 48V90H0Z" />
		<g fill="#fff">
			<circle cx="22" cy="14" r="1" />
			<circle cx="77" cy="23" r=".8" />
			<circle cx="65" cy="9" r="1" />
		</g>
	</svg>
</template>
<script setup lang="ts">
import PlayerLandscape from "./player/PlayerLandscape.vue";
defineProps<{ scene: "title" | "lake" | "sunset" }>();
</script>
