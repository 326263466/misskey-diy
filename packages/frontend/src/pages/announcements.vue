<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard :tabs="headerTabs" :swipable="true">
	<template v-if="$i && tab === 'current'" #header-actions>
		<MkButton small :active="unreadOnly" :aria-pressed="unreadOnly" @click="unreadOnly = !unreadOnly">{{ i18n.ts._announcement.unreadOnly }}</MkButton>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<component :is="showUnread ? MkPaginationBar : MkPagination" v-slot="{ items }" v-bind="showUnread ? { items: unreadAnnouncements } : { paginator }" :showPagination="showUnread ? unreadAnnouncements.length > 20 : paginator.hasMore.value || paginator.page.value > 1" pageEmpty inPageFooter>
				<MkResult v-if="showUnread && items.length === 0" type="empty" :text="i18n.ts._announcement.noUnread"/>
				<div :class="$style.announcements">
					<section v-for="announcement in items" :key="announcement.id" :class="$style.announcement" @click="openFromRow(announcement, $event)">
						<h2 :class="$style.header">
							<i v-if="announcement.icon === 'warning'" class="ti ti-alert-triangle" style="color: var(--MI_THEME-warn);" aria-hidden="true"></i>
							<i v-else-if="announcement.icon === 'error'" class="ti ti-circle-x" style="color: var(--MI_THEME-error);" aria-hidden="true"></i>
							<button type="button" class="_button" :class="$style.title" data-announcement-title aria-haspopup="dialog" :aria-expanded="selectedAnnouncement?.id === announcement.id" @click.stop="openAnnouncement(announcement, $event)"><Mfm :text="announcement.title" :plain="true"/></button>
							<span v-if="$i && tab === 'current' && !announcement.silence" :class="[$style.readState, { [$style.unread]: !announcement.isRead }]">{{ announcement.isRead ? i18n.ts.messageRead : i18n.ts.unread }}</span>
						</h2>
						<div :class="$style.metadata">
							<span v-if="announcement.forYou" :class="$style.forYou"><i class="ti ti-pin" aria-hidden="true"></i> {{ i18n.ts.forYou }}</span>
							<span><template v-if="announcement.updatedAt">{{ i18n.ts._announcement.updated }} </template><MkTime :time="announcement.updatedAt ?? announcement.createdAt" mode="date"/></span>
						</div>
						<div :class="$style.content">
							<Mfm :text="announcement.text" class="_selectable"/>
							<img v-if="announcement.imageUrl" :src="announcement.imageUrl" alt="" loading="lazy" decoding="async"/>
						</div>
						<div v-if="tab !== 'past' && $i != null && !announcement.silence && !announcement.isRead" :class="$style.footer">
							<MkButton small primary :wait="readingIds.has(announcement.id)" @click.stop="read(announcement)">
								{{ i18n.ts._announcement.markRead }}
							</MkButton>
						</div>
					</section>
				</div>
			</component>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="selectedAnnouncement"
		ref="detailWindow"
		:width="640"
		:height="640"
		autoHeight
		:withCloseButton="!readingIds.has(selectedAnnouncement.id)"
		:closeOnBackdrop="!readingIds.has(selectedAnnouncement.id)"
		headerIcon="ti ti-speakerphone"
		role="dialog"
		:aria-label="selectedAnnouncement.title"
		aria-modal="true"
		@close="closeDetails"
		@esc="closeDetails"
		@closed="onDetailsClosed"
	>
		<template #header><Mfm :text="selectedAnnouncement.title" :plain="true"/></template>
		<div :class="$style.detailContent">
			<div :class="$style.metadata">
				<span v-if="selectedAnnouncement.forYou" :class="$style.forYou"><i class="ti ti-pin" aria-hidden="true"></i> {{ i18n.ts.forYou }}</span>
				<span><template v-if="selectedAnnouncement.updatedAt">{{ i18n.ts._announcement.updated }} </template><MkTime :time="selectedAnnouncement.updatedAt ?? selectedAnnouncement.createdAt" mode="absolute"/></span>
			</div>
			<div :class="$style.content">
				<Mfm :text="selectedAnnouncement.text" class="_selectable"/>
				<img v-if="selectedAnnouncement.imageUrl" :src="selectedAnnouncement.imageUrl" alt="" loading="lazy" decoding="async"/>
			</div>
		</div>
		<template v-if="tab === 'current' && $i && !selectedAnnouncement.silence && !selectedAnnouncement.isRead" #footer>
			<MkButton small primary :wait="readingIds.has(selectedAnnouncement.id)" @click="read(selectedAnnouncement)">{{ i18n.ts._announcement.markRead }}</MkButton>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw, inject, nextTick, onDeactivated, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { $i } from '@/i.js';
import { updateCurrentAccount } from '@/accounts.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { useLowresTime } from '@@/js/use-lowres-time.js';
import { DI } from '@/di.js';

const tab = ref('current');
const unreadOnly = ref(false);
const showUnread = computed(() => $i != null && tab.value === 'current' && unreadOnly.value);
const now = useLowresTime();
type UnreadAnnouncement = Misskey.entities.Announcement & { userId?: string | null; isActive?: boolean; autoArchiveAt?: string | null };
const unreadAnnouncements = computed(() => ($i?.unreadAnnouncements ?? [])
	.filter((a: UnreadAnnouncement) => a.isActive !== false && !a.silence && (a.autoArchiveAt == null || Date.parse(a.autoArchiveAt) > now.value))
	.map((a: UnreadAnnouncement) => ({
		...a,
		isRead: false,
		// 账号快照可能返回 userId，列表接口则返回 forYou。
		forYou: a.forYou ?? a.userId === $i?.id,
	}))
	.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

const paginator = markRaw(new PagedPaginator('announcements', {
	computedParams: computed(() => ({
		isActive: tab.value === 'current',
	})),
}));

const readingIds = ref(new Set<string>());
const selectedAnnouncement = ref<Misskey.entities.Announcement | null>(null);
const detailWindow = useTemplateRef('detailWindow');
const pageActive = inject(DI.pageActive, ref(true));
let detailTrigger: HTMLElement | null = null;

function openAnnouncement(announcement: Misskey.entities.Announcement, event: MouseEvent) {
	if (selectedAnnouncement.value || !pageActive.value) return;
	const row = event.currentTarget;
	detailTrigger = row instanceof HTMLElement ? row.querySelector<HTMLElement>('[data-announcement-title]') ?? row : null;
	selectedAnnouncement.value = announcement;
}

function openFromRow(announcement: Misskey.entities.Announcement, event: MouseEvent) {
	if (!(event.target instanceof Element) || event.target.closest('a, button, input, textarea, select, [role="button"]') || window.getSelection()?.isCollapsed === false) return;
	openAnnouncement(announcement, event);
}

function closeDetails() {
	if (selectedAnnouncement.value && !readingIds.value.has(selectedAnnouncement.value.id)) detailWindow.value?.close();
}

function onDetailsClosed() {
	selectedAnnouncement.value = null;
	const target = detailTrigger;
	detailTrigger = null;
	void nextTick(() => {
		if (pageActive.value && !selectedAnnouncement.value && target?.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissDetails() {
	detailTrigger = null;
	selectedAnnouncement.value = null;
}

watch(pageActive, active => { if (!active) dismissDetails(); }, { flush: 'sync' });
onDeactivated(dismissDetails);
onBeforeUnmount(dismissDetails);

async function read(target: Misskey.entities.Announcement) {
	if ($i == null || target.isRead || readingIds.value.has(target.id)) return;
	const accountId = $i.id;
	readingIds.value.add(target.id);

	try {
		if (target.needConfirmationToRead) {
			const confirm = await os.confirm({
				type: 'question',
				title: i18n.ts._announcement.readConfirmTitle,
				text: i18n.tsx._announcement.readConfirmText({ title: target.title }),
				okText: i18n.ts._announcement.markRead,
			});
			if (confirm.canceled) return;
		}

		if ($i?.id !== accountId) return;
		await misskeyApi('i/read-announcement', { announcementId: target.id });
		if ($i?.id !== accountId) return;
		paginator.items.value = paginator.items.value.map(a => a.id === target.id ? ({
			...a,
			isRead: true,
		}) : a);
		if (selectedAnnouncement.value?.id === target.id) selectedAnnouncement.value = { ...target, isRead: true };
		if ($i != null && $i.id === accountId) {
			const remainingUnread = $i.unreadAnnouncements.filter(a => a.id !== target.id);
			updateCurrentAccount({
				unreadAnnouncements: remainingUnread,
				hasUnreadAnnouncement: remainingUnread.length > 0,
			});
		}
	} catch (error) {
		if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		readingIds.value.delete(target.id);
	}
}

const headerTabs = computed(() => [{
	key: 'current',
	title: i18n.ts.currentAnnouncements,
}, {
	key: 'past',
	title: i18n.ts._announcement.archived,
}]);

definePage(() => ({
	title: i18n.ts.announcements,
}));
</script>

<style lang="scss" module>
@use '@/styles/card-header.scss';

.announcements {
	min-width: 0;
}

.announcement {
	padding-block: var(--MI-margin);
	cursor: pointer;

	& + .announcement { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }
}

.forYou {
	color: var(--MI_THEME-accent);
}

.header {
	@include card-header.label;
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 8px;
	margin: 0;

}

.title {
	min-width: 0;
	padding: 0;
	font: inherit;
	text-align: start;
	overflow-wrap: anywhere;

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-accent);
		outline-offset: 4px;
	}
}

.readState {
	flex-shrink: 0;
	font-size: .75em;
	font-weight: normal;
	color: var(--MI_THEME-fgTransparentWeak);
}

.unread {
	color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
	padding: 2px 6px;
	border-radius: 4px;
}

.metadata {
	display: flex;
	flex-wrap: wrap;
	gap: 6px 12px;
	margin-block: 6px 12px;
	font-size: .85em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.content {
	> img {
		display: block;
		max-height: 300px;
		max-width: 100%;
	}
}

.footer {
	margin-top: 16px;
}

.detailContent {
	padding: var(--MI-cardPadding);

	> .metadata { margin-top: 0; }
}
</style>
