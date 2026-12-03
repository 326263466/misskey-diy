<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer thin role="region" :aria-label="i18n.ts.announcements">
	<template #header>{{ i18n.ts.announcements }}</template>
	<template #func>
		<MkA to="/announcements" :class="$style.more" :title="i18n.ts._announcement.allAnnouncements">{{ i18n.ts.more }}<i class="ti ti-chevron-right" aria-hidden="true"></i></MkA>
	</template>

	<ul v-if="items?.length" class="_panelPadding" :class="$style.items">
		<li v-for="item in items" :key="item.id">
			<MkA :class="$style.title" :to="`/announcements/${item.id}`" @click="rememberAnnouncement(item)"><span aria-hidden="true">{{ i18n.tsx._announcement.titlePrefix({ label: i18n.ts.announcements }) }}</span><Mfm :text="item.title" :plain="true" :nowrap="true"/></MkA>
		</li>
	</ul>
	<p v-else-if="items" class="_cardEmpty">{{ i18n.ts._announcement.noAnnouncements }}</p>
	<p v-else-if="items === null" class="_cardEmpty"><button type="button" class="_textButton" @click="refreshHomeSidebar(true)">{{ i18n.ts.retry }}</button></p>
</MkContainer>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import MkContainer from '@/components/MkContainer.vue';
import { i18n } from '@/i18n.js';
import { rememberAnnouncement } from '@/utility/announcement-navigation.js';
import { refreshHomeSidebar, useHomeSidebar } from '@/utility/home-sidebar.js';

const sidebar = useHomeSidebar();
const items = computed(() => sidebar.value?.announcements);
</script>

<style lang="scss" module>
.items {
	display: grid;
	gap: var(--MI-marginHalf);
	margin: 0;
	list-style: none;

	li {
		display: flex;
		align-items: center;
		gap: var(--MI-marginHalf);
		min-width: 0;

		&::before {
			content: '';
			flex: 0 0 5px;
			height: 5px;
			border-radius: 50%;
			background: var(--MI-checkinAccent);
		}
	}
}

.title {
	display: block;
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	padding-block: 3px;
	font-size: 1rem;
	line-height: 1.6;
}

.more {
	display: inline-flex;
	align-items: center;
	align-self: stretch;
	gap: 2px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .857rem;
	font-weight: 400;
}
</style>
