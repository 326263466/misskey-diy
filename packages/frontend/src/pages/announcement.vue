<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :class="$style.page" :overridePageMetadata="{ title: i18n.ts.announcements, icon: 'ti ti-speakerphone' }">
	<template #header-actions>
		<MkA class="_link" to="/announcements">{{ i18n.ts._announcement.allAnnouncements }}</MkA>
	</template>
	<article v-if="announcement" class="_panel _card" :class="$style.article">
		<header :class="$style.header">
			<h1 :class="$style.title"><Mfm :text="announcement.title" :plain="true"/></h1>
			<div :class="$style.metadata">
				<span><MkTime :time="announcement.createdAt" mode="absolute" precision="minute"/></span>
				<span v-if="announcement.updatedAt && Date.parse(announcement.updatedAt) !== Date.parse(announcement.createdAt)">{{ i18n.ts._announcement.updated }} <MkTime :time="announcement.updatedAt" mode="absolute" precision="minute"/></span>
				<span v-if="announcement.forYou"><i class="ti ti-pin" aria-hidden="true"></i> {{ i18n.ts.forYou }}</span>
				<span v-if="$i && !announcement.silence && announcement.isRead" class="_nowrap"><i class="ti ti-check" aria-hidden="true"></i> {{ i18n.ts.messageRead }}</span>
			</div>
		</header>
		<div :class="$style.content">
			<Mfm :text="announcement.text" class="_selectable"/>
			<img v-if="announcement.imageUrl" :src="announcement.imageUrl" :alt="announcement.title" decoding="async"/>
		</div>
		<footer v-if="canMarkRead" :class="$style.footer">
			<MkButton primary :disabled="!detailsLoaded" :wait="readingIds.has(announcement.id)" @click="read(announcement)">
				<i class="ti ti-check" aria-hidden="true"></i> {{ i18n.ts._announcement.markRead }}
			</MkButton>
		</footer>
	</article>
	<MkError v-else-if="error" @retry="fetchAnnouncement"/>
	<MkLoading v-else data-content-loading/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onScopeDispose, ref, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { i18n } from '@/i18n.js';
import { definePage, usePageResourceError } from '@/page.js';
import { $i } from '@/i.js';
import { refreshCurrentAccount, updateCurrentAccount } from '@/accounts.js';
import { DI } from '@/di.js';
import { globalEvents } from '@/events.js';
import { takeAnnouncement } from '@/utility/announcement-navigation.js';

const props = defineProps<{
	announcementId: string;
}>();

const announcement = ref<Misskey.entities.Announcement | null>(null);
const detailsLoaded = ref(false);
const readingIds = ref(new Set<string>());
const error = ref<unknown>(null);
usePageResourceError(error, 'NO_SUCH_ANNOUNCEMENT');
const pageActive = inject(DI.pageActive, ref(true));
let fetchRequest = 0;

const canMarkRead = computed(() => announcement.value != null && !announcement.value.isRead && !announcement.value.silence
	&& $i?.unreadAnnouncements.some(item => item.id === announcement.value?.id));

async function fetchAnnouncement() {
	const request = ++fetchRequest;
	detailsLoaded.value = false;
	announcement.value = takeAnnouncement(props.announcementId);
	error.value = null;
	try {
		const result = await misskeyApi('announcements/show', { announcementId: props.announcementId });
		if (request !== fetchRequest) return;
		detailsLoaded.value = true;
		// 确认已读与后台刷新可能同时完成，已读记录不会恢复为未读。
		announcement.value = announcement.value?.isRead ? { ...result, isRead: true } : result;
		// 当前会话中新发布的公告可能晚于登录快照。仅在缺少这条未读记录时重新核对。
		if ($i && !result.isRead && !result.silence && !canMarkRead.value) void refreshCurrentAccount();
	} catch (err) {
		if (request === fetchRequest) {
			announcement.value = null;
			error.value = err;
		}
	}
}

async function read(target: Misskey.entities.Announcement) {
	if (!$i || !detailsLoaded.value || !canMarkRead.value || readingIds.value.has(target.id)) return;
	const accountId = $i.id;
	const request = fetchRequest;
	readingIds.value.add(target.id);

	try {
		if (target.needConfirmationToRead) {
			const { canceled } = await os.confirm({
				type: 'question',
				title: i18n.ts._announcement.readConfirmTitle,
				text: i18n.tsx._announcement.readConfirmText({ title: target.title }),
				okText: i18n.ts._announcement.markRead,
			});
			if (canceled) return;
		}

		if ($i?.id !== accountId || request !== fetchRequest || !pageActive.value) return;
		await misskeyApi('i/read-announcement', { announcementId: target.id });
		if ($i?.id !== accountId) return;
		if (announcement.value?.id === target.id) announcement.value.isRead = true;
		const unreadAnnouncements = $i.unreadAnnouncements.filter(item => item.id !== target.id);
		updateCurrentAccount({ unreadAnnouncements, hasUnreadAnnouncement: unreadAnnouncements.length > 0 });
		globalEvents.emit('announcementRead', accountId, target);
	} catch (error) {
		if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		readingIds.value.delete(target.id);
	}
}

watch(() => props.announcementId, fetchAnnouncement, { immediate: true });
onScopeDispose(() => { fetchRequest++; });

definePage(() => ({
	title: announcement.value?.title ?? i18n.ts.announcements,
	documentTitle: announcement.value?.title ?? null,
	icon: 'ti ti-speakerphone',
}));
</script>

<style lang="scss" module>
.page {
	--MI-pageHeaderGap: var(--MI-cardGap);
}

.article {
	padding: var(--MI-cardPadding);
	overflow-wrap: anywhere;
}

.header {
	padding-bottom: var(--MI-margin);
	border-bottom: var(--MI-divider);
}

.title {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: clamp(1.55em, 3vw, 2em);
	line-height: 1.4;
}

.metadata {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px 16px;
	margin-top: 12px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .95em;
}

.content {
	margin-top: var(--MI-margin);
	line-height: 1.8;

	> img {
		display: block;
		max-width: 100%;
		height: auto;
		margin-block-start: var(--MI-margin);
		border-radius: var(--MI-radius);
	}
}

.footer {
	display: flex;
	justify-content: flex-end;
	margin-top: var(--MI-margin);
}

</style>
