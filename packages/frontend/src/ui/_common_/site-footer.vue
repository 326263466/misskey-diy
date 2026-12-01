<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<footer :class="$style.root">
	<div :class="$style.inner">
		<span>© {{ year }} {{ instance.name || host }}</span>
		<ul :class="$style.links">
			<li><MkA to="/about">{{ i18n.ts._aboutSite.title }}</MkA></li>
			<li><MkA to="/terms-of-service">{{ i18n.ts._signup.userAgreement }}</MkA></li>
			<li><MkA to="/privacy-policy">{{ i18n.ts.privacyPolicy }}</MkA></li>
			<li v-if="instance.impressumUrl"><a :href="instance.impressumUrl">{{ i18n.ts.impressum }}</a></li>
		</ul>
	</div>
</footer>
</template>

<script lang="ts" setup>
import { host } from '@@/js/config.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';

const year = new Date().getFullYear();
</script>

<style lang="scss" module>
.root {
	container-type: inline-size;
	width: 100%;
	box-sizing: border-box;
	padding-inline: max(var(--MI-marginFull), var(--MI-rightToolbarSpace, 0px));
	background: color-mix(in srgb, var(--MI_THEME-panel) 70%, var(--MI_THEME-bg));
	color: var(--MI_THEME-fg);
	font-size: .93rem;
	line-height: 1.4;
}

.inner {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px 24px;
	max-width: var(--MI-threeColumnWidth);
	min-height: var(--MI-globalHeaderHeight);
	box-sizing: border-box;
	margin-inline: auto;
	padding-block: 18px;
	overflow-wrap: anywhere;

	@container (max-width: 42rem) {
		flex-direction: column;
		text-align: center;
	}
}

.links {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	flex-wrap: wrap;
	gap: 4px 16px;
	margin: 0;
	padding: 0;
	list-style: none;

	@container (max-width: 42rem) {
		justify-content: center;
	}
}
</style>
