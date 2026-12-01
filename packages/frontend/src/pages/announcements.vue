<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :swipable="false">
	<div :class="$style.root">
		<MkPagination v-slot="{ items }" :paginator="paginator" :showPagination="paginator.hasMore.value || paginator.page.value > 1" paged pageEmpty simple align="center">
			<article v-for="announcement in items" :key="announcement.id" class="_panel _card" :class="$style.entry">
				<h2 :class="$style.title">
					<Mfm :text="announcement.title" :plain="true"/>
				</h2>
				<div :class="$style.metadata">
					<span><MkTime :time="announcement.createdAt"/></span>
					<span v-if="announcement.forYou"><i class="ti ti-pin" aria-hidden="true"></i> {{ i18n.ts.forYou }}</span>
					<span v-if="$i && !announcement.silence && (announcement.isRead || unreadIds.has(announcement.id))" :class="{ [$style.unread]: !announcement.isRead }">{{ announcement.isRead ? i18n.ts.messageRead : i18n.ts.unread }}</span>
				</div>
				<div v-if="announcement.text" :class="$style.excerpt">
					<span :class="$style.quote" aria-hidden="true">“</span>
					<span><Mfm :text="announcement.text.replace(/\s+/g, ' ')" :plain="true"/></span>
				</div>
				<MkA class="_link" :class="$style.more" :to="`/announcements/${announcement.id}`" :aria-label="`${i18n.ts.details} · ${announcement.title}`" @click="rememberAnnouncement(announcement)">{{ i18n.ts.details }}</MkA>
			</article>
		</MkPagination>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import MkPagination from '@/components/MkPagination.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { $i } from '@/i.js';
import { useGlobalEvent } from '@/events.js';
import { AnnouncementPaginator } from '@/utility/announcement-paginator.js';
import { rememberAnnouncement } from '@/utility/announcement-navigation.js';

const unreadIds = computed(() => new Set($i?.unreadAnnouncements.map(item => item.id) ?? []));
const paginator = markRaw(new AnnouncementPaginator());

useGlobalEvent('announcementRead', (accountId) => {
	if ($i?.id !== accountId) return;
	void paginator.reload();
});

definePage(() => ({
	title: i18n.ts.announcements,
}));
</script>

<style lang="scss" module>
.root {
	min-width: 0;
}

.entry {
	padding: var(--MI-cardPadding);
	overflow-wrap: anywhere;

	& + .entry { margin-top: var(--MI-cardGap); }
}

.title {
	margin: 0;
	font-size: clamp(1.4em, 2.2vw, 1.8em);
	line-height: 1.4;
}

.metadata {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px 12px;
	margin-block: 16px 20px;
	font-size: .95em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.unread { color: var(--MI_THEME-accent); }

.excerpt {
	padding: var(--MI-cardPadding);
	background: var(--MI_THEME-bg);
	border-radius: var(--MI-cardRadius);
	font-size: 1.1em;
	line-height: 1.8;
	color: var(--MI_THEME-fgTransparent);

	> span:not(.quote) {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		overflow: hidden;
	}
}

.quote {
	display: block;
	width: fit-content;
	margin-bottom: 4px;
	color: var(--MI_THEME-accent);
	font-family: Georgia, 'Times New Roman', serif;
	font-size: 40px;
	font-weight: 700;
	line-height: .6;
}

.more {
	display: inline-flex;
	margin-top: 20px;
	text-decoration: underline;
}

</style>
