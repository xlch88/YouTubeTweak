<template>
	<g>
		<linearGradient :id="sky" x2="0" y2="1">
			<stop stop-color="#6252bb" />
			<stop offset=".48" stop-color="#ff8f99" />
			<stop offset=".72" stop-color="#ffd094" />
			<stop offset="1" stop-color="#594b96" />
		</linearGradient>
		<rect width="864" height="486" :fill="`url(#${sky})`" />
		<circle cx="552" cy="226" r="87" fill="#ffe2a5" opacity=".24" />
		<circle cx="552" cy="226" r="68" fill="#fff1bf" />
		<path fill="#a25b92" d="M0 253 113 153 258 250 373 177 533 282 673 210 766 236 864 129V315H0Z" />
		<path fill="#624586" d="M0 175 165 249 218 228 341 293 422 270 570 316 734 239 864 211V337H0Z" />
		<path fill="#ed96a2" d="M0 310H864V486H0Z" />
		<path stroke="#ffe1a4" stroke-width="7" stroke-linecap="round" d="M475 321h149m-117 17h83m-66 19h72m-55 19h31" />
		<path fill="#362f61" d="M0 236 184 310 427 358 202 381 0 435ZM864 240 769 297 635 332 864 359Z" />
		<path fill="#211f42" d="M0 315Q193 411 506 419L864 324V486H0Z" />
		<g fill="none" stroke="#392f5a" stroke-linecap="round" stroke-width="5" class="birds">
			<path d="M243 93q13-1 21 11 8-13 22-12m16 37q9-1 15 8 7-9 16-8m-7-58q7 0 12 7 5-7 12-7" />
		</g>
	</g>
</template>
<script setup lang="ts">
import { useId } from "vue";
const sky = useId();
</script>
