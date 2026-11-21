<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component :is="prefer.s.enablePullToRefresh ? MkPullToRefresh : 'div'" :refresher="() => reloadTimeline()">
	<MkLoading v-if="paginator.items.value.length === 0 && fetching" :page="pageEmpty" :data-content-loading="pageEmpty ? '' : undefined"/>

	<MkError v-else-if="paginator.error.value && paginator.items.value.length === 0" :page="pageEmpty" @retry="paginator.init()"/>

	<div v-else-if="paginator.items.value.length === 0 && !paginator.canFetchOlder.value && !recommendations?.loadError.value" key="_empty_">
		<slot name="empty" :fetching="fetching"><MkResult type="empty" :text="i18n.ts.noNotes" :page="pageEmpty"/></slot>
	</div>

	<div v-else ref="rootEl">
		<MkError v-if="paginator.refreshError?.value" @retry="reloadTimeline"/>
		<div v-if="paginator.queuedAheadItemsCount.value > 0" data-timeline-new-notes :class="$style.new">
			<button type="button" class="_button" :class="$style.newButton" @click="releaseQueue()"><i class="ti ti-arrow-up" aria-hidden="true"></i> <span aria-live="polite" aria-atomic="true">{{ i18n.tsx.showNNewNotes({ n: paginator.queuedAheadItemsCount.value }) }}</span></button>
		</div>
		<component
			:is="prefer.s.animation ? TransitionGroup : 'div'"
			:class="[$style.notes, { [$style.plain]: plain, '_card': !plain }]"
			:enterActiveClass="$style.transition_x_enterActive"
			:leaveActiveClass="$style.transition_x_leaveActive"
			:enterFromClass="$style.transition_x_enterFrom"
			:leaveToClass="$style.transition_x_leaveTo"
			:moveClass="$style.transition_x_move"
			tag="div"
		>
			<template v-for="(note, i) in paginator.items.value" :key="noteRenderKey(note)">
				<div v-if="note._shouldInsertAd_" :data-scroll-anchor="note.id">
					<MkNote :class="[$style.note, { [$style.lastNote]: i === paginator.items.value.length - 1 }]" :note="note" :withHardMute="true" :plain="plain"/>
					<MkAd/>
				</div>
				<MkNote v-else :class="[$style.note, { [$style.lastNote]: i === paginator.items.value.length - 1 }]" :note="note" :withHardMute="true" :plain="plain" :data-scroll-anchor="note.id"/>
			</template>
		</component>
		<MkResult v-if="recommendations?.loadError.value" type="error" :text="recommendations.loadError.value === 'expired' ? i18n.ts.recommendationExpired : undefined">
			<MkButton @click="recommendations.retry()">{{ recommendations.loadError.value === 'expired' ? i18n.ts.reload : i18n.ts.retry }}</MkButton>
		</MkResult>
		<div :class="$style.loadMore">
			<template v-if="paginator.canFetchOlder.value">
				<MkLoading v-if="paginator.fetchingOlder.value" inline showLabel/>
				<template v-else>
					<div v-if="liveActive && !fetching && !paginator.olderError.value" v-appear.scroll="fetchOlder" :class="$style.sentinel" aria-hidden="true"></div>
					<MkButton small :disabled="!liveActive || fetching" @click="fetchOlder">{{ paginator.olderError.value ? i18n.ts.retry : i18n.ts.loadMore }}</MkButton>
				</template>
			</template>
		</div>
	</div>
</component>
</template>

<script lang="ts" setup>
import { computed, inject, watch, onActivated, onDeactivated, onUnmounted, provide, useTemplateRef, TransitionGroup, onMounted, ref, markRaw, nextTick } from 'vue';
import * as Misskey from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { getScrollContainer, scrollToTop } from '@@/js/scroll.js';
import type { BasicTimelineType } from '@/timelines.js';
import type { SoundStore } from '@/preferences/def.js';
import type { IPaginator, MisskeyEntity } from '@/utility/paginator.js';
import MkPullToRefresh from '@/components/MkPullToRefresh.vue';
import MkButton from '@/components/MkButton.vue';
import { useStream } from '@/stream.js';
import * as sound from '@/utility/sound.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { prefer } from '@/preferences.js';
import { store } from '@/store.js';
import MkNote from '@/components/MkNote.vue';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';
import { useGlobalEvent } from '@/events.js';
import { Paginator } from '@/utility/paginator.js';
import { RecommendationPaginator } from '@/utility/recommendation-paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { flushNoteViews } from '@/composables/use-note-views.js';

const props = withDefaults(defineProps<{
	src: BasicTimelineType | 'recommended' | 'mentions' | 'directs' | 'list' | 'antenna' | 'channel' | 'role';
	recommendationScope?: 'global' | 'local';
	list?: string;
	antenna?: string;
	channel?: string;
	role?: string;
	sound?: boolean;
	customSound?: SoundStore | null;
	withRenotes?: boolean;
	withReplies?: boolean;
	withSensitive?: boolean;
	onlyFiles?: boolean;
	pageEmpty?: boolean;
	plain?: boolean;
}>(), {
	recommendationScope: 'global',
	withRenotes: true,
	withReplies: false,
	withSensitive: true,
	onlyFiles: false,
	pageEmpty: false,
	plain: false,
	sound: false,
	customSound: null,
});

provide('inTimeline', true);
provide('tl_withSensitive', computed(() => props.withSensitive));
provide(DI.inChannel, computed(() => props.src === 'channel' ? props.channel ?? null : null));
const pageActive = inject(DI.pageActive, ref(true));
const restorePending = inject(DI.routeScrollPending, ref(false));
const activated = ref(true);
const liveActive = computed(() => pageActive.value && activated.value && !restorePending.value);
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

let paginator: IPaginator<Misskey.entities.Note>;

if (props.src === 'recommended') {
	paginator = markRaw(new RecommendationPaginator('notes/recommended', {
		params: () => ({
			scope: props.recommendationScope,
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles,
			withSensitive: props.withSensitive,
		}),
		limit: 15,
		useShallowRef: true,
		beforeFetch: flushNoteViews,
	}));
} else if (props.src === 'antenna') {
	paginator = markRaw(new Paginator('antennas/notes', {
		computedParams: computed(() => ({
			antennaId: props.antenna!,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'home') {
	paginator = markRaw(new Paginator('notes/timeline', {
		computedParams: computed(() => ({
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'local') {
	paginator = markRaw(new Paginator('notes/local-timeline', {
		computedParams: computed(() => ({
			withRenotes: props.withRenotes,
			withReplies: props.withReplies,
			withFiles: props.onlyFiles ? true : undefined,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'social') {
	paginator = markRaw(new Paginator('notes/hybrid-timeline', {
		computedParams: computed(() => ({
			withRenotes: props.withRenotes,
			withReplies: props.withReplies,
			withFiles: props.onlyFiles ? true : undefined,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'global') {
	paginator = markRaw(new Paginator('notes/global-timeline', {
		computedParams: computed(() => ({
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'mentions') {
	paginator = markRaw(new Paginator('notes/mentions', {
		useShallowRef: true,
	}));
} else if (props.src === 'directs') {
	paginator = markRaw(new Paginator('notes/mentions', {
		params: {
			visibility: 'specified',
		},
		useShallowRef: true,
	}));
} else if (props.src === 'list') {
	paginator = markRaw(new Paginator('notes/user-list-timeline', {
		computedParams: computed(() => ({
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
			listId: props.list!,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'channel') {
	paginator = markRaw(new Paginator('channels/timeline', {
		computedParams: computed(() => ({
			channelId: props.channel!,
		})),
		useShallowRef: true,
	}));
} else if (props.src === 'role') {
	paginator = markRaw(new Paginator('roles/notes', {
		computedParams: computed(() => ({
			roleId: props.role!,
		})),
		useShallowRef: true,
	}));
} else {
	throw new Error('Unrecognized timeline type: ' + props.src);
}

const fetching = computed(() => paginator.fetching.value || paginator.fetchingOlder.value || paginator.fetchingNewer.value);
const recommendations = paginator instanceof RecommendationPaginator ? paginator : null;

function fetchOlder() {
	if (!liveActive.value || fetching.value) return;
	return paginator.fetchOlder();
}

const noteRenderKeys = new WeakMap<Misskey.entities.Note, number>();
let nextNoteRenderKey = 0;

function noteRenderKey(note: Misskey.entities.Note) {
	// 帖子内部保留自己的互动状态；只有接口内容变化才重建该条，未变条目继续复用。
	if (!noteRenderKeys.has(note)) noteRenderKeys.set(note, ++nextNoteRenderKey);
	return `${note.id}:${noteRenderKeys.get(note)}`;
}

let publicationRequest: AbortController | null = null;

// 回到缓存页时保留当前列表，主动刷新或筛选变化再开启推荐会话。
watch(liveActive, active => {
	if (!active) publicationRequest?.abort();
}, { flush: 'sync' });

onMounted(() => {
	paginator.init();

	if (paginator.computedParams) {
		watch(paginator.computedParams, () => {
			paginator.reload();
		}, { immediate: false, deep: true });
	}
});

function isTop() {
	if (scrollContainer == null) return true;
	if (rootEl.value == null) return true;
	// 两者可能有不同的 offsetParent，按视口位置判断列表顶部。
	return rootEl.value.getBoundingClientRect().top >= scrollContainer.getBoundingClientRect().top + scrollContainer.clientTop - 1;
}

let scrollContainer: HTMLElement | null = null;

function onScrollContainerScroll() {
	if (liveActive.value && !isPausingUpdate && isTop()) {
		paginator.releaseQueue();
	}
}

const rootEl = useTemplateRef('rootEl');
watch(rootEl, (el) => {
	if (el && scrollContainer == null) {
		scrollContainer = getScrollContainer(el);
		if (scrollContainer == null) return;
		scrollContainer.addEventListener('scroll', onScrollContainerScroll, { passive: true }); // ほんとはscrollendにしたいけどiosが非対応
	}
}, { immediate: true });

useGlobalEvent('notePosted', async note => {
	if (!recommendations || !liveActive.value || paginator.error.value || note.userId !== $i?.id) return;
	publicationRequest?.abort();
	if (note.visibility !== 'public' || note.isHidden || note.isDeleted) return;
	if (note.replyId != null && note.renoteId == null && !note.isPublishedReply) return;
	if (props.onlyFiles && !note.fileIds?.length) return;
	if (!props.withRenotes && Misskey.note.isPureRenote(note)) return;
	if (!props.withSensitive && [...(note.files ?? []), ...(note.renote?.files ?? [])].some(file => file.isSensitive)) return;

	const channelIds = [note.channelId, note.renote?.channelId].filter((id): id is string => id != null);
	const relatedAuthors = [...new Set([note.reply?.userId, note.renote?.userId].filter((id): id is string => id != null && id !== note.userId))];
	const request = publicationRequest = new AbortController();
	if (channelIds.length > 0 || relatedAuthors.length > 0) {
		try {
			// 发表成功不代表应在推荐中显示被屏蔽的频道或关联作者。
			const [mutedChannels, relationships] = await Promise.all([
				channelIds.length > 0 ? misskeyApi('channels/mute/list', {}, undefined, request.signal) : [],
				relatedAuthors.length > 0 ? misskeyApi('users/relation', { userId: relatedAuthors }, undefined, request.signal) : [],
			]);
			if (request.signal.aborted || !liveActive.value || note.userId !== $i?.id) return;
			if (mutedChannels.some(channel => channelIds.includes(channel.id))) return;
			if ((Array.isArray(relationships) ? relationships : [relationships]).some(relation => relation.isMuted || relation.isBlocking || relation.isBlocked)) return;
		} catch {
			return;
		}
	}

	recommendations.prepend(note);
	void nextTick(() => {
		if (liveActive.value && rootEl.value) scrollToTop(rootEl.value);
	});
});

onUnmounted(() => {
	publicationRequest?.abort();
	if (scrollContainer) {
		scrollContainer.removeEventListener('scroll', onScrollContainerScroll);
	}
});

const visibility = useDocumentVisibility();
let isPausingUpdate = false;

watch(visibility, () => {
	if (visibility.value === 'hidden') {
		isPausingUpdate = true;
	} else { // 'visible'
		isPausingUpdate = false;
		if (liveActive.value && isTop()) {
			releaseQueue();
		}
	}
});

watch(liveActive, active => {
	// 等缓存页和滚动位置恢复后再合并，保持非顶部阅读时的队列。
	if (active && !isPausingUpdate && isTop()) paginator.releaseQueue();
}, { flush: 'post' });

let adInsertionCounter = 0;

const MIN_POLLING_INTERVAL = 1000 * 10;
const POLLING_INTERVAL =
	prefer.s.pollingInterval === 1 ? MIN_POLLING_INTERVAL * 1.5 * 1.5 :
	prefer.s.pollingInterval === 2 ? MIN_POLLING_INTERVAL * 1.5 :
	prefer.s.pollingInterval === 3 ? MIN_POLLING_INTERVAL :
	MIN_POLLING_INTERVAL;

if (props.src !== 'recommended' && !store.s.realtimeMode) {
	// TODO: 先頭のノートの作成日時が1日以上前であれば流速が遅いTLと見做してインターバルを通常より延ばす
	useInterval(async () => {
		if (!liveActive.value) return;
		paginator.fetchNewer({
			toQueue: !isTop() || isPausingUpdate,
		});
	}, POLLING_INTERVAL, {
		immediate: false,
		afterMounted: true,
	});

	useGlobalEvent('notePosted', (note) => {
		if (!liveActive.value) return;
		paginator.fetchNewer({
			toQueue: !isTop() || isPausingUpdate,
		});
	});
}

useGlobalEvent('noteDeleted', (noteId) => {
	paginator.removeItem(noteId);
});

useGlobalEvent('noteEdited', (noteId, content) => {
	if (content.channelId === undefined) return;
	if (props.src === 'channel' && content.channelId !== props.channel) {
		paginator.removeItem(noteId);
		return;
	}
	// 同步尚未显示的队列条目；保留现有对象，避免重建帖子而丢掉实时互动状态。
	const fields = Object.fromEntries(Object.entries(content).filter(([, value]) => value !== undefined));
	paginator.updateItem(noteId, note => Object.assign(note, fields));
});

useGlobalEvent('noteRemovedFromAntenna', (antennaId, noteId) => {
	if (props.src === 'antenna' && props.antenna === antennaId) {
		paginator.removeItem(noteId);
	}
});

function releaseQueue() {
	if (!liveActive.value) return;
	paginator.releaseQueue();
	scrollToTop(rootEl.value!);
}

function prepend(note: Misskey.entities.Note & MisskeyEntity) {
	if (paginator.fetching.value) {
		paginator.enqueue(note);
		return;
	}
	adInsertionCounter++;

	if (instance.notesPerOneAd > 0 && adInsertionCounter % instance.notesPerOneAd === 0) {
		note._shouldInsertAd_ = true;
	}

	if (liveActive.value && isTop() && !isPausingUpdate) {
		paginator.releaseQueue();
		paginator.prepend(note);
	} else {
		paginator.enqueue(note);
	}

	if (props.sound && liveActive.value) {
		if (props.customSound) {
			sound.playMisskeySfxFile(props.customSound);
		} else {
			sound.playMisskeySfx($i && (note.userId === $i.id) ? 'noteMy' : 'note');
		}
	}
}

const stream = props.src !== 'recommended' && store.s.realtimeMode ? useStream() : null;

watch(() => paginator.fetching.value, loading => {
	if (!loading && liveActive.value && isTop() && !isPausingUpdate) paginator.releaseQueue();
});

const connections = {
	antenna: null as Misskey.IChannelConnection<Misskey.Channels['antenna']> | null,
	homeTimeline: null as Misskey.IChannelConnection<Misskey.Channels['homeTimeline']> | null,
	localTimeline: null as Misskey.IChannelConnection<Misskey.Channels['localTimeline']> | null,
	hybridTimeline: null as Misskey.IChannelConnection<Misskey.Channels['hybridTimeline']> | null,
	globalTimeline: null as Misskey.IChannelConnection<Misskey.Channels['globalTimeline']> | null,
	main: null as Misskey.IChannelConnection<Misskey.Channels['main']> | null,
	userList: null as Misskey.IChannelConnection<Misskey.Channels['userList']> | null,
	channel: null as Misskey.IChannelConnection<Misskey.Channels['channel']> | null,
	roleTimeline: null as Misskey.IChannelConnection<Misskey.Channels['roleTimeline']> | null,
};

function connectChannel() {
	if (stream == null) return;
	if (props.src === 'antenna') {
		if (props.antenna == null) return;
		connections.antenna = stream.useChannel('antenna', {
			antennaId: props.antenna,
		});
		connections.antenna.on('note', prepend);
	} else if (props.src === 'home') {
		connections.homeTimeline = stream.useChannel('homeTimeline', {
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
		});
		connections.main = stream.useChannel('main');
		connections.homeTimeline.on('note', prepend);
	} else if (props.src === 'local') {
		connections.localTimeline = stream.useChannel('localTimeline', {
			withRenotes: props.withRenotes,
			withReplies: props.withReplies,
			withFiles: props.onlyFiles ? true : undefined,
		});
		connections.localTimeline.on('note', prepend);
	} else if (props.src === 'social') {
		connections.hybridTimeline = stream.useChannel('hybridTimeline', {
			withRenotes: props.withRenotes,
			withReplies: props.withReplies,
			withFiles: props.onlyFiles ? true : undefined,
		});
		connections.hybridTimeline.on('note', prepend);
	} else if (props.src === 'global') {
		connections.globalTimeline = stream.useChannel('globalTimeline', {
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
		});
		connections.globalTimeline.on('note', prepend);
	} else if (props.src === 'mentions') {
		connections.main = stream.useChannel('main');
		connections.main.on('mention', prepend);
	} else if (props.src === 'directs') {
		connections.main = stream.useChannel('main');
		connections.main.on('mention', note => {
			if (note.visibility === 'specified') {
				prepend(note);
			}
		});
	} else if (props.src === 'list') {
		if (props.list == null) return;
		connections.userList = stream.useChannel('userList', {
			withRenotes: props.withRenotes,
			withFiles: props.onlyFiles ? true : undefined,
			listId: props.list,
		});
		connections.userList.on('note', prepend);
	} else if (props.src === 'channel') {
		if (props.channel == null) return;
		connections.channel = stream.useChannel('channel', {
			channelId: props.channel,
		});
		connections.channel.on('note', prepend);
	} else if (props.src === 'role') {
		if (props.role == null) return;
		connections.roleTimeline = stream.useChannel('roleTimeline', {
			roleId: props.role,
		});
		connections.roleTimeline.on('note', prepend);
	}
}

function disconnectChannel() {
	for (const key in connections) {
		const conn = connections[key as keyof typeof connections];
		if (conn != null) {
			conn.dispose();
			connections[key as keyof typeof connections] = null;
		}
	}
}

if (store.s.realtimeMode) {
	connectChannel();
}

watch(() => [props.list, props.antenna, props.channel, props.role, props.withRenotes], () => {
	if (store.s.realtimeMode) {
		disconnectChannel();
		connectChannel();
	}
});
watch(() => [props.withSensitive, ...(props.src === 'recommended' ? [props.recommendationScope, props.withRenotes, props.onlyFiles] : [])], reloadTimeline);

onUnmounted(() => {
	disconnectChannel();
});

function reloadTimeline() {
	adInsertionCounter = 0;
	publicationRequest?.abort();
	return paginator.reload();
}

defineExpose({
	reloadTimeline,
	refreshing: paginator.fetching,
});
</script>

<style lang="scss" module>
.transition_x_move {
	transition: transform 200ms cubic-bezier(.2, 0, 0, 1);
}

.transition_x_enterActive {
	transition: transform 200ms cubic-bezier(.2, 0, 0, 1), opacity 200ms ease;

	&.note,
	.note {
		// Skip Note Rendering有効時、TransitionGroupでnoteを追加するときに一瞬がくっとなる問題を抑制する
		content-visibility: visible !important;
	}
}

.transition_x_leaveActive {
	transition: height 120ms ease, opacity 120ms ease;
}

.transition_x_enterFrom {
	opacity: 0;
	transform: translateY(-8px);
}

@supports (interpolate-size: allow-keywords) {
	.transition_x_leaveTo {
		interpolate-size: allow-keywords; // heightのtransitionを動作させるために必要
		height: 0;
	}
}

.transition_x_leaveTo {
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.transition_x_move,
	.transition_x_enterActive,
	.transition_x_leaveActive {
		transition: none;
	}

	.transition_x_enterFrom {
		opacity: 1;
		transform: none;
	}
}

.notes {
	container-type: inline-size;
	background: var(--MI_THEME-panel);
	border-radius: var(--MI-cardRadius);
	overflow: clip;
}

.notes.plain {
	background: transparent;
	border-radius: 0;
	overflow: visible;

	.note {
		padding-block: var(--MI-cardPadding);
	}

	> .note:first-child,
	> div:first-child > .note {
		padding-top: 0;
	}

}

.note {
	position: relative;
	border-radius: 0;

	&:active {
		background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 72%, var(--MI_THEME-panel));
	}
}

.note:not(:empty) {
	border-bottom: var(--MI-divider);
}

.note.lastNote {
	border-bottom-color: transparent;
}

.new {
	--gapFill: 0.5px;
	position: sticky;
	top: calc(var(--MI-stickyTop, 0px) - var(--gapFill));
	z-index: 1000;
	height: 0;
	pointer-events: none;
}

.newButton {
	position: relative;
	top: calc(10px + var(--gapFill));
	pointer-events: auto;
	display: block;
	padding: 6px 12px;
	border-radius: 999px;
	width: max-content;
	margin: auto;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 90%;

	&:hover {
		background: hsl(from var(--MI_THEME-accent) h s calc(l + 5));
	}

	&:active {
		background: hsl(from var(--MI_THEME-accent) h s calc(l - 5));
	}
}

.loadMore {
	// 末页保留占位，避免贴底时因容器缩短而跳动。
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	min-height: 64px;
	padding-block: 4px;
	box-sizing: border-box;
}

.sentinel {
	position: absolute;
	inset-inline: 0;
	bottom: 0;
	height: 1px;
}

</style>
