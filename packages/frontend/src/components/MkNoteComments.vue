<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkCommentSection ref="rootEl" :count="count" :showHeading="showHeading" :panel="panel" :showThreads="showThreads" :paginator="paginator" :displayItems="items" :active="active" :sort="sort" :sortDisabled="hasOpenReply" :restriction="restriction" :showLogin="!$i && access.commentPolicy !== 'closed'" @pageChange="selectPage" @update:sort="changeSort">
	<template #composer>
		<MkPostForm v-if="$i && !note.isHidden && !note.isDeleted" :key="note.id" ref="commentForm" :reply="note" :replyDisabled="!!restriction" commentMode fixed :autofocus="autofocus" @commentCreated="showPublished"/>
		<MkCommentComposer v-else-if="!$i && !note.isHidden && !note.isDeleted" :key="note.id" :modelValue="''"/>
	</template>
	<template v-if="anchorError" #actionError>{{ anchorError }} <button v-if="anchorRetryable" type="button" class="_textButton" @click="locateComment">{{ i18n.ts.retry }}</button></template>
	<template #default="{ items: pageReplies }">
		<MkNoteSub v-for="reply in pageReplies" :key="reply.id" :ref="el => setCommentView(reply.id, el)" :note="reply" detail :thread="threadCache.get(reply.id)" :threadAuthor="threadAuthor ?? getNoteThreadAuthor(note)" :parentComment="note" :replyDisabled="!!restriction" @collapse="cancelAnchor"/>
	</template>
</MkCommentSection>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import type { entities } from 'misskey-js';
import MkCommentSection, { COMMENT_PAGE_SIZE } from '@/components/MkCommentSection.vue';
import type { CommentSort } from '@/components/MkCommentSection.vue';
import { COMMENT_REPLY_BATCH_SIZE } from '@/components/MkCommentThread.vue';
import MkPostForm from '@/components/MkPostForm.vue';
import MkNoteSub from '@/components/MkNoteSub.vue';
import type { NoteReplyThread } from '@/components/MkNoteSub.vue';
import MkCommentComposer from '@/components/MkCommentComposer.vue';
import { $i } from '@/i.js';
import { DI } from '@/di.js';
import { useGlobalEvent } from '@/events.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getNoteThreadAuthor } from '@/utility/note-display.js';
import { isNoteBlocked } from '@/utility/user-blocking.js';
import { noteEvents, useNoteCapture } from '@/composables/use-note-capture.js';
import { createCommentPaginator } from '@/utility/flat-note-replies.js';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';
import { useRouter } from '@/router.js';
import { useCommentPageQuery } from '@/composables/use-comment-page-query.js';
import { usePublishedComment } from '@/composables/use-published-comment.js';
import { i18n } from '@/i18n.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { checkWordMute } from '@/utility/check-word-mute.js';
import { activeCommentReplyId } from '@/utility/comment-reply.js';
import { useNoteCommentAccess } from '@/composables/use-note-comment-access.js';

const props = withDefaults(defineProps<{
	note: entities.Note;
	detailPath?: string;
	threadAuthor?: entities.UserLite | null;
	initialCount?: number;
	showHeading?: boolean;
	panel?: boolean;
	showThreads?: boolean;
	autofocus?: boolean;
}>(), { showHeading: true, panel: true, showThreads: true });

const emit = defineEmits<{
	(event: 'countChange', count: number): void;
	(event: 'sourceDeleted'): void;
}>();
const commentForm = useTemplateRef('commentForm');
const rootEl = useTemplateRef('rootEl');
const pageActive = inject(DI.pageActive, ref(true));
const hasScrollSnapshot = inject(DI.routeScrollHasSnapshot, ref(false));
const router = useRouter();
const detailRoute = computed(() => {
	const route = router.currentRef.value._parsedRoute;
	return route.fullPath.split(/[?#]/)[0].replace(/\/$/, '') === (props.detailPath ?? `/notes/${props.note.id}`) ? route : null;
});
const focusRequested = computed(() => detailRoute.value?.hash === 'reply');
watch([focusRequested, rootEl, commentForm, () => pageActive.value], ([requested, root, form, isActive]) => {
	if (!requested || !root || !isActive || hasScrollSnapshot.value || ($i && !form && !restriction.value)) return;
	focus();
}, { flush: 'post' });
const anchorId = computed(() => /^comment-([a-zA-Z0-9]+)$/.exec(detailRoute.value?.hash ?? '')?.[1]);
const anchorError = ref('');
const anchorRetryable = ref(false);
const anchorRetry = shallowRef<CommentPaginator<entities.Note> | null>(null);
const commentViews = new Map<string, InstanceType<typeof MkNoteSub>>();
let anchorController: AbortController | null = null;
let cancelHighlight: (() => void) | null = null;
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value && !props.note.isDeleted && !props.note.isHidden);
const { access, restriction, refresh: refreshCommentAccess } = useNoteCommentAccess(() => props.note, () => active.value, true);
const sort = ref<CommentSort>('hot');
let dismissedAnchor: string | undefined;
const { $note, subscribe } = useNoteCapture({
	note: { ...props.note, repliesCount: props.initialCount ?? props.note.repliesCount },
	parentNote: null,
	active,
	mock: inject(DI.mock, false),
});
const count = computed(() => $note.repliesCount);
const deletedIds = new Set<string>();
type CachedNoteThread = NoteReplyThread & {
	note: entities.Note;
	stale: boolean;
	replyIds: Set<string>;
};
const threadCache = new Map<string, CachedNoteThread>();
useGlobalEvent('noteCommentRejected', (id, rootId) => {
	if (!rootId && id !== props.note.id && (threadCache.has(id) || [...threadCache.values()].some(thread => thread.replyIds.has(id)))) void refreshCommentAccess();
});
let generation = 0;
let countRevision = 0;
let reconcilingCount = false;
let reloadQueued = false;
const paginator = shallowRef(makePaginator());
const { published, items } = usePublishedComment(paginator);
const pageQuery = useCommentPageQuery(router, () => props.detailPath, active, sort, paginator);
const hasOpenReply = computed(() => {
	const id = activeCommentReplyId.value;
	return id != null && items.value.some(note => note.id === id || threadCache.get(note.id)?.paginator.items.value.some(reply => reply.id === id));
});

watch(count, value => {
	countRevision++;
	emit('countChange', value);
	if (!reconcilingCount) queueReload();
}, { flush: 'sync' });

function queueReload() {
	if (reloadQueued || !active.value) return;
	reloadQueued = true;
	void nextTick(() => {
		reloadQueued = false;
		if (!active.value) return;
		paginator.value.invalidate();
		void paginator.value.reload();
	});
}

function makePaginator() {
	const noteId = props.note.id;
	const currentGeneration = generation;
	return markRaw(createCommentPaginator<entities.Note>(props.note, async (params, signal) => {
		const order = sort.value;
		const currentCount = countRevision;
		const result = await misskeyApi('notes/replies', { ...params, sort: order }, undefined, signal);
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		if (currentCount === countRevision) {
			// 当前页面和已挂载帖子通过同一 capture 事件校准。
			reconcilingCount = true;
			noteEvents.emit(`repliesCountUpdated:${noteId}`, result.commentsCount);
			reconcilingCount = false;
		}
		const threads = result.items.filter(isVisibleReply).map(createThread);
		// 与文章详情一致，首批楼中楼准备好后再显示父评论。
		await Promise.all(threads.map(thread => prepareThread(thread, signal)));
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		return {
			...result,
			items: threads.map(thread => thread.note).filter(isVisibleReply),
		};
	}, { pageSize: COMMENT_PAGE_SIZE, recursive: false, append: false, active: () => active.value && currentGeneration === generation }));
}

function changeSort(value: CommentSort): void {
	if (sort.value === value || !active.value || hasOpenReply.value) return;
	published.value = null;
	dismissedAnchor = anchorId.value;
	cancelAnchor();
	anchorError.value = '';
	anchorRetryable.value = false;
	invalidatePageLoad();
	sort.value = value;
	pageQuery.select(1);
	void paginator.value.setPage(1);
}

function selectPage(page: number): void {
	published.value = null;
	cancelAnchor();
	anchorError.value = '';
	anchorRetryable.value = false;
	pageQuery.select(page);
}

function isVisibleReply(reply: entities.Note): boolean {
	return !isNoteBlocked(reply) && !reply.isDeleted && !deletedIds.has(reply.id);
}

async function showPublished(note: entities.Note): Promise<void> {
	if (!active.value || note.replyId !== props.note.id) return;
	if (note.userId !== $i?.id || !isVisibleReply(note)) return;
	cancelAnchor();
	createThread(note);
	published.value = note;
	const page = sort.value === 'newest' ? 1 : paginator.value.page.value;
	pageQuery.select(page);
	void paginator.value.setPage(page);
	await nextTick();
	if (active.value) cancelHighlight = commentViews.get(note.id)?.getComment(note.id)?.highlight() ?? null;
}

function createThread(note: entities.Note): CachedNoteThread {
	const saved = threadCache.get(note.id);
	if (saved) {
		if (saved.note.repliesCount !== note.repliesCount) {
			saved.countRevision++;
			saved.stale = true;
		}
		saved.note = note;
		return saved;
	}
	const currentGeneration = generation;
	const thread: CachedNoteThread = {
		note,
		countRevision: 0,
		reconcilingCount: false,
		stale: false,
		replyIds: new Set(),
		paginator: markRaw(createCommentPaginator<entities.Note>(note, async (params, signal) => {
			const currentCount = thread.countRevision;
			const result = await misskeyApi('notes/replies', params, undefined, signal);
			if (signal.aborted || currentGeneration !== generation || threadCache.get(note.id) !== thread) throw new DOMException('Aborted', 'AbortError');
			const items = result.items.filter(isVisibleReply);
			for (const reply of items) thread.replyIds.add(reply.id);
			thread.stale = currentCount !== thread.countRevision;
			if (!thread.stale) {
				// 挂载前同步源数据，挂载后通过同一 capture 事件校准计数。
				thread.note.repliesCount = result.commentsCount;
				thread.reconcilingCount = true;
				try {
					noteEvents.emit(`repliesCountUpdated:${params.noteId}`, result.commentsCount);
				} finally {
					thread.reconcilingCount = false;
				}
			}
			return { ...result, items };
		}, { pageSize: COMMENT_REPLY_BATCH_SIZE, ascending: true, active: () => currentGeneration === generation && isThreadActive(thread) })),
	};
	threadCache.set(note.id, thread);
	return thread;
}

async function prepareThread(thread: CachedNoteThread, signal: AbortSignal): Promise<void> {
	while (!signal.aborted && isThreadActive(thread) && (thread.stale || thread.paginator.total.value == null || thread.paginator.fetching.value)) {
		if (!thread.paginator.fetching.value) {
			if (thread.paginator.error.value && !thread.stale) break;
			void (thread.stale ? thread.paginator.reload() : thread.paginator.loadMore());
		}
		await waitForThreadLoad(thread, signal);
		// 失败的线程随父评论显示自己的重试入口，不重复自动请求。
		if (thread.paginator.error.value) break;
	}
	thread.paginator.filterItems(isVisibleReply);
}

function isThreadActive(thread: CachedNoteThread): boolean {
	return active.value && isVisibleReply(thread.note) && (thread.active?.() ?? !($i && checkWordMute(thread.note, $i, $i.mutedWords)));
}

function waitForThreadLoad(thread: CachedNoteThread, signal: AbortSignal): Promise<void> {
	if (!thread.paginator.fetching.value || signal.aborted) return Promise.resolve();
	return new Promise(resolve => {
		const done = () => {
			stop();
			signal.removeEventListener('abort', done);
			resolve();
		};
		const stop = watch(thread.paginator.fetching, fetching => { if (!fetching) done(); }, { flush: 'sync' });
		// 切页只取消自己的等待，保留其他页面或定位正在复用的线程请求。
		signal.addEventListener('abort', done, { once: true });
	});
}

function invalidatePageLoad(): void {
	paginator.value.invalidate();
	for (const thread of threadCache.values()) {
		thread.stale = true;
		thread.paginator.invalidate();
	}
}

function focus() {
	if (!restriction.value) commentForm.value?.focus();
	rootEl.value?.scrollToStart();
}

async function reload() {
	if (!active.value) return;
	subscribe();
	invalidatePageLoad();
	await paginator.value.reload();
}

function setCommentView(id: string, el: Element | ComponentPublicInstance | null): void {
	if (el) commentViews.set(id, el as InstanceType<typeof MkNoteSub>);
	else commentViews.delete(id);
}

function cancelAnchor(): void {
	anchorRetry.value = null;
	anchorController?.abort();
	anchorController = null;
	cancelHighlight?.();
	cancelHighlight = null;
}

async function locateComment(): Promise<void> {
	cancelAnchor();
	anchorError.value = '';
	anchorRetryable.value = false;
	const id = anchorId.value;
	if (!id || id === dismissedAnchor || !active.value || !props.showThreads) return;
	if (hasScrollSnapshot.value && paginator.value.total.value != null) return;
	const noteId = props.note.id;
	if (id === noteId) {
		anchorError.value = `${i18n.ts._article.comment}：${i18n.ts.notFound}`;
		return;
	}
	const controller = new AbortController();
	anchorController = controller;
	const valid = () => !controller.signal.aborted && active.value && props.note.id === noteId && props.showThreads && anchorId.value === id;
	try {
		for (const view of commentViews.values()) {
			const loaded = view.getComment(id);
			if (loaded) {
				if (!hasScrollSnapshot.value) cancelHighlight = loaded.highlight();
				return;
			}
		}
		let thread = paginator.value.items.value.find(reply => reply.id === id);
		if (!thread) {
			await paginator.value.locate(id, controller.signal);
			if (!valid()) return;
			if (paginator.value.error.value || paginator.value.fetching.value) {
				anchorRetry.value = paginator.value;
				return;
			}
			thread = paginator.value.items.value.find(reply => reply.id === id);
		}
		if (!thread) {
			// 接口从近到远返回祖先；沿最老一项续取，不遍历评论列表。
			const visited = new Set([id]);
			let ancestorId = id;
			while (valid()) {
				const ancestors = await misskeyApi('notes/conversation', { noteId: ancestorId, limit: 100 }, undefined, controller.signal);
				if (!valid()) return;
				let parent: entities.Note | undefined;
				let oldest: entities.Note | undefined;
				for (const ancestor of ancestors) {
					if (visited.has(ancestor.id) || ancestor.isHidden || ancestor.isDeleted || isNoteBlocked(ancestor) || deletedIds.has(ancestor.id)) {
						oldest = undefined;
						break;
					}
					visited.add(ancestor.id);
					if (ancestor.replyId === noteId) {
						parent = ancestor;
						break;
					}
					if (ancestor.id === noteId || ancestor.replyId == null) {
						oldest = undefined;
						break;
					}
					oldest = ancestor;
				}
				if (parent) {
					await paginator.value.locate(parent.id, controller.signal);
					if (!valid()) return;
					if (paginator.value.error.value || paginator.value.fetching.value) {
						anchorRetry.value = paginator.value;
						return;
					}
					thread = paginator.value.items.value.find(reply => reply.id === parent.id);
					break;
				}
				if (!oldest) break;
				ancestorId = oldest.id;
			}
		}
		if (!thread) {
			anchorError.value = `${i18n.ts._article.comment}：${i18n.ts.notFound}`;
			return;
		}
		await nextTick();
		const view = commentViews.get(thread.id);
		const comment = await view?.findComment(id, controller.signal);
		if (!valid()) return;
		if (!comment && view?.replyPaginator && (view.replyPaginator.error.value || view.replyPaginator.fetching.value)) {
			anchorRetry.value = view.replyPaginator;
			return;
		}
		if (!comment) {
			anchorError.value = `${i18n.ts._article.comment}：${i18n.ts.notFound}`;
			return;
		}
		if (!hasScrollSnapshot.value) cancelHighlight = comment.highlight();
	} catch (error) {
		if (valid() && !isAccountSessionErrorHandled(error)) {
			anchorRetryable.value = (error as { code?: string }).code !== 'NO_SUCH_NOTE';
			anchorError.value = !anchorRetryable.value
				? `${i18n.ts._article.comment}：${i18n.ts.notFound}`
				: i18n.ts.somethingHappened;
		}
	} finally {
		if (anchorController === controller) anchorController = null;
	}
}

watch(() => anchorRetry.value && [anchorRetry.value.fetching.value, anchorRetry.value.error.value], () => {
	const retry = anchorRetry.value;
	if (retry && !retry.fetching.value && !retry.error.value) void locateComment();
});

useGlobalEvent('notePosted', posted => {
	if (posted.replyId != null) {
		for (const thread of threadCache.values()) {
			if (posted.replyId !== thread.note.id && !thread.replyIds.has(posted.replyId) && commentViews.has(thread.note.id)) continue;
			thread.countRevision++;
			thread.stale = true;
			if (!commentViews.has(thread.note.id)) thread.paginator.invalidate();
		}
	}
	if (!active.value || posted.replyId !== props.note.id || deletedIds.has(posted.id) || paginator.value.items.value.some(reply => reply.id === posted.id)) return;
	queueReload();
});

useGlobalEvent('noteDeleted', (noteId, replyId) => {
	if (published.value?.id === noteId || noteId === props.note.id) published.value = null;
	if (noteId === anchorId.value) cancelAnchor();
	if (noteId === props.note.id) {
		cancelAnchor();
		invalidatePageLoad();
		paginator.value.items.value = [];
		paginator.value.total.value = 0;
		emit('sourceDeleted');
		return;
	}
	deletedIds.add(noteId);
	for (const thread of threadCache.values()) {
		const mounted = commentViews.has(thread.note.id);
		// 已挂载线程保留给子组件判断删除前的可见项并触发刷新。
		if (!mounted) thread.paginator.filterItems(isVisibleReply);
		if (thread.note.id === noteId) {
			thread.note.isDeleted = true;
			thread.paginator.invalidate();
		} else if (!mounted || thread.note.id === replyId || thread.replyIds.has(noteId) || (replyId != null && thread.replyIds.has(replyId))) {
			thread.countRevision++;
			thread.stale = true;
			if (!mounted) thread.paginator.invalidate();
		}
	}
	const target = paginator.value.items.value.find(reply => reply.id === noteId);
	paginator.value.filterItems(reply => reply.id !== noteId);
	if (target) queueReload();
});

watch(() => props.note.id, () => {
	published.value = null;
	generation++;
	dismissedAnchor = undefined;
	cancelAnchor();
	anchorError.value = '';
	invalidatePageLoad();
	threadCache.clear();
	paginator.value = makePaginator();
	pageQuery.restore();
	deletedIds.clear();
	commentViews.clear();
	if (!anchorId.value) void paginator.value.reload();
}, { immediate: true });

watch(anchorId, () => { dismissedAnchor = undefined; }, { flush: 'sync' });
watch([anchorId, () => props.showThreads], () => { void locateComment(); }, { immediate: true, flush: 'post' });
watch(active, value => {
	if (value) {
		if (anchorId.value && anchorId.value !== dismissedAnchor && !(hasScrollSnapshot.value && paginator.value.total.value != null)) void locateComment();
		else void paginator.value.reload();
	} else { cancelAnchor(); invalidatePageLoad(); }
});
useGlobalEvent('userBlockingChanged', () => {
	if (published.value && !isVisibleReply(published.value)) published.value = null;
	cancelAnchor();
	invalidatePageLoad();
	paginator.value.filterItems(reply => !isNoteBlocked(reply));
	for (const thread of threadCache.values()) thread.paginator.filterItems(isVisibleReply);
	void paginator.value.reload();
});
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });
onBeforeUnmount(() => { generation++; componentActive.value = false; cancelAnchor(); invalidatePageLoad(); });
defineExpose({ focus, reload });
</script>
