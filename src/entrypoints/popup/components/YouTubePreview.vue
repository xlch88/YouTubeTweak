<template>
	<div class="home-preview" aria-hidden="true">
		<div class="toolbar">
			<svg viewBox="0 0 18 18" width="15" height="15" stroke="currentColor"><path d="M2 4h14M2 9h14M2 14h14" /></svg>
			<PineappleIcon v-if="branding.isSafari" width="18" height="21" />
			<svg v-else viewBox="0 0 28 20" width="22" height="16">
				<rect width="28" height="20" fill="#ff0033" rx="6" />
				<path fill="white" d="M11 5l8 5-8 5Z" />
			</svg>
			<strong>{{ branding.siteName }}</strong>
			<div class="search">
				<svg viewBox="0 0 16 16" width="12" height="12" stroke="currentColor" fill="none" stroke-width="1.6">
					<circle cx="6.5" cy="6.5" r="4.5" />
					<path d="M10 10l4 4" />
				</svg>
			</div>
			<span></span>
		</div>
		<slot />
	</div>
</template>
<script setup lang="ts">
import PineappleIcon from "./PineappleIcon.vue";
import { branding } from "../util/popup";
</script>
<style scoped lang="scss">
.home-preview {
	height: 100%;
	padding: 0 14px;
	border-radius: 14px;
	background: white;
	overflow: hidden;
	position: relative;
	&::after {
		content: "";
		position: absolute;
		inset: auto 0 0;
		height: 9cqh;
		background: linear-gradient(transparent, white);
	}
	.toolbar {
		display: flex;
		align-items: center;
		height: clamp(28px, 16cqh, 38px);
		color: #111;
		> svg:first-child {
			margin-inline-end: 12px;
		}
		strong {
			font-size: 14px;
			letter-spacing: -0.8px;
			margin-inline-start: 3px;
		}
		.search {
			position: absolute;
			left: 30%;
			width: 40%;
			height: 20px;
			display: flex;
			align-items: center;
			justify-content: flex-end;
			padding-inline-end: 9px;
			border: 1px solid #ddd;
			border-radius: 12px;
			background: linear-gradient(to left, #f7f7f7 30px, #ddd 30px 31px, white 31px);
		}
		span {
			width: 18px;
			height: 18px;
			background: linear-gradient(145deg, #fac3bb, #8756bd);
			border-radius: 50%;
			margin-inline-start: auto;
		}
	}
}
</style>
