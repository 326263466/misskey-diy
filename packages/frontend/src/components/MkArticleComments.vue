<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkCommentSection ref="rootEl" :paginator="paginator" :displayItems="threads" :count="commentCount" :showHeading="showHeading" :panel="panel" :showThreads="showThreads" :disabled="sending || deleting.size > 0 || choosingEmoji" :active="active" :composerDocked="composerDocked" :sort="sort" :restriction="restriction" :showLogin="!$i && access?.commentPolicy !== 'closed'" @pageChange="selectPage" @update:sort="changeSort">
	<template v-if="$slots.composerActions" #restrictedActions><slot name="composerActions"></slot></template>
	<template #composer>
		<MkCommentComposer :key="articleId" ref="editor" v-model="text" v-model:files="files" :docked="composerDocked" :disabled="!!restriction || sending || deleting.size > 0" :sending="sending && !sendingReply" @submit="submit">
			<template v-if="$slots.composerActions" #compactActions><slot name="composerActions"></slot></template>
		</MkCommentComposer>
	</template>
	<template v-if="actionError || anchorError" #actionError>{{ actionError || anchorError }}</template>
	<template #default="{ items: pageThreads }">
	<MkCommentThread v-for="thread in pageThreads" :key="thread.comment.id" :paginator="thread.paginator" :active="active" :disabled="sending || deleting.size > 0 || choosingEmoji" @collapse="cancelAnchor">
		<template v-for="slotName in commentSlots" #[slotName]="slotProps">
		<MkComment v-for="comment in slotName === 'default' ? [thread.comment] : slotProps?.items ?? []" :id="`comment-${comment.id}`" :key="comment.id" :ref="el => setCommentView(comment.id, el)" :user="comment.user" :createdAt="comment.createdAt" :authorId="authorId" :child="slotName === 'replies'" :replyTo="comment.replyTo && !isUserBlocked(comment.replyTo.user.id) && comment.replyTo.id !== thread.comment.id ? comment.replyTo : null" :repliesCount="comment.repliesCount" :likedCount="comment.likedCount" :isLiked="comment.isLiked" :replyOpen="!restriction && replyTo?.id === comment.id" :replyDisabled="!!restriction || sending || choosingEmoji || deleting.size > 0" :likeDisabled="liking.has(comment.id) || deleting.size > 0" @reply="reply(comment)" @like="toggleLike(comment, $event)">
			<Mfm :text="comment.text" :author="comment.user"/>
			<template #contentAfter><MkMediaList v-if="comment.files.length" :mediaList="comment.files" variant="comment"/></template>
			<template #actionsAfter="{ actionClass, dangerClass }">
				<button v-if="comment.user.id === $i?.id" type="button" class="_button" :class="[actionClass, dangerClass]" :disabled="sending || deleting.size > 0" @click="remove(comment)"><i class="ti ti-trash" aria-hidden="true"></i><span>{{ i18n.ts.delete }}</span></button>
				<button v-else type="button" class="_button" :class="actionClass" :disabled="sending || deleting.size > 0" @click="reportComment(comment)"><i :class="ABUSE_REPORT_ICON" aria-hidden="true"></i><span>{{ i18n.ts.reportAbuse }}</span></button>
			</template>
			<template v-if="!restriction && replyTo?.id === comment.id" #reply>
				<MkCommentComposer :ref="el => setReplyEditor(comment.id, el)" v-model="replyText" v-model:files="replyFiles" inline :disabled="sending || deleting.size > 0" :sending="sendingReply" :submitLabel="i18n.ts.reply" :placeholder="i18n.tsx._article.replyPlaceholder({ user: comment.user.name ?? comment.user.username })" @submit="submitReply" @keydown.esc.stop="cancelReply"/>
			</template>
		</MkComment>
		</template>
	</MkCommentThread>
	</template>
</MkCommentSection>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, shallowReactive, shallowRef, useTemplateRef, watch } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import type { Endpoints, entities } from 'misskey-js';
import MkCommentSection, { COMMENT_PAGE_SIZE } from '@/components/MkCommentSection.vue';
import type { CommentSort } from '@/components/MkCommentSection.vue';
import MkCommentThread, { COMMENT_REPLY_BATCH_SIZE } from '@/components/MkCommentThread.vue';
import MkComment from '@/components/MkComment.vue';
import MkCommentComposer from '@/components/MkCommentComposer.vue';
import MkMediaList from '@/components/MkMediaList.vue';
import { $i } from '@/i.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { createCommentPaginator } from '@/utility/flat-note-replies.js';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';
import { useGlobalEvent } from '@/events.js';
import { isUserBlocked } from '@/utility/user-blocking.js';
import { ABUSE_REPORT_ICON, openAbuseReport } from '@/utility/abuse-report.js';
import { useRouter } from '@/router.js';
import { useCommentPageQuery } from '@/composables/use-comment-page-query.js';
import { usePublishedComment } from '@/composables/use-published-comment.js';
import { likeBurst } from '@/utility/confetti.js';
import { commentRestriction } from '@/utility/comment-policy.js';
import type { CommentSettings } from '@/types/comments.js';

type ArticleComment = Endpoints['articles/comments']['res']['items'][number];
type ArticleThread = {
	id: string;
	comment: ArticleComment;
	paginator: CommentPaginator<ArticleComment>;
};
const props = withDefaults(defineProps<{
	articleId: string;
	authorId: string;
	count: number;
	access?: Partial<CommentSettings> & { canComment?: boolean };
	showHeading?: boolean;
	panel?: boolean;
	showThreads?: boolean;
	autofocus?: boolean;
	composerDocked?: boolean;
}>(), { showHeading: true, panel: true, showThreads: true });
const emit = defineEmits<{ (event: 'countChange', count: number): void; (event: 'accessDenied'): void }>();
const restriction = computed(() => commentRestriction(props.access ?? {}, $i != null));
const commentCount = ref(props.count);
watch(() => props.count, value => { commentCount.value = value; });

function setCommentCount(value: number) {
	commentCount.value = value;
	emit('countChange', value);
}

const commentSlots = ['default', 'replies'] as const;
const rootEl = useTemplateRef('rootEl');
const router = useRouter();
const pageActive = inject(DI.pageActive, ref(true));
const hasScrollSnapshot = inject(DI.routeScrollHasSnapshot, ref(false));
const anchorId = computed(() => {
	const route = router.currentRef.value._parsedRoute;
	return route.fullPath.split(/[?#]/)[0].replace(/\/$/, '') === `/articles/${props.articleId}` ? /^comment-([a-zA-Z0-9]+)$/.exec(route.hash ?? '')?.[1] : undefined;
});
const editor = useTemplateRef('editor');
const text = ref('');
const files = ref<entities.DriveFile[]>([]);
// 回复框展开在被回复的评论下方，与顶部发表评论的输入框分开保存内容。
const replyTo = ref<ArticleComment | null>(null);
const replyText = ref('');
const replyFiles = ref<entities.DriveFile[]>([]);
const replyEditors = shallowReactive(new Map<string, InstanceType<typeof MkCommentComposer>>());
const replyEditor = computed(() => (replyTo.value ? replyEditors.get(replyTo.value.id) : null) ?? null);
const sendingReply = ref(false);
const actionError = ref('');
const anchorError = ref('');
const sending = ref(false);
const choosingEmoji = computed(() => (editor.value?.busy ?? false) || (replyEditor.value?.busy ?? false));
const deleting = ref(new Set<string>());
const liking = ref(new Set<string>());
const likeStates = new Map<string, { revision: number; state: { likedCount: number; isLiked: boolean } }>();
const commentsById = new Map<string, ArticleComment>();
const removedIds = new Set<string>();
const commentUpdates = new Map<string, { revision: number; comment: ArticleComment }>();
const threadCache = new Map<string, ArticleThread>();
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
const sort = ref<CommentSort>('hot');
let dismissedAnchor: string | undefined;
let anchorRootId: string | null = null;
let likeRevision = 0;
let commentRevision = 0;
let blockingRevision = 0;
let generation = 0;
let anchorController: AbortController | null = null;
let cancelHighlight: (() => void) | null = null;
const anchorRetry = shallowRef<{ id: string; preserveScroll: boolean; thread?: ArticleThread; paginator: Pick<CommentPaginator<ArticleComment>, 'fetching' | 'error'> } | null>(null);
const commentViews = new Map<string, InstanceType<typeof MkComment>>();
const paginator = shallowRef(makePaginator());
const pageQuery = useCommentPageQuery(router, () => `/articles/${props.articleId}`, active, sort, paginator);
const { published, items: threads } = usePublishedComment(paginator);

function applyRecentLike(comment: ArticleComment, revision: number): ArticleComment {
	const latest = likeStates.get(comment.id);
	if (!comment.isDeleted && latest && latest.revision > revision) Object.assign(comment, latest.state);
	return comment;
}

function mergeComment(comment: ArticleComment, revision = commentRevision, likes = likeRevision): ArticleComment | null {
	if (removedIds.has(comment.id) || isUserBlocked(comment.user.id)) return null;
	const update = commentUpdates.get(comment.id);
	const value = applyRecentLike(update && update.revision > revision ? { ...comment, ...update.comment } : { ...comment }, likes);
	if (value.replyTo) {
		if (isUserBlocked(value.replyTo.user.id)) value.replyTo = null;
		else if (removedIds.has(value.replyTo.id) || commentsById.get(value.replyTo.id)?.isDeleted) value.replyTo = { ...value.replyTo, text: '', isDeleted: true };
	}
	const existing = commentsById.get(value.id);
	if (existing) {
		Object.assign(existing, value);
		return existing;
	}
	const record = reactive(value);
	commentsById.set(record.id, record);
	return record;
}

function rememberUpdate(comment: ArticleComment): void {
	commentUpdates.set(comment.id, { revision: ++commentRevision, comment: { ...comment } });
}

function createThread(comment: ArticleComment): ArticleThread {
	const saved = threadCache.get(comment.id);
	if (saved) {
		saved.comment = comment;
		return saved;
	}
	const articleId = props.articleId;
	const replies = markRaw(createCommentPaginator<ArticleComment>(comment, async ({ noteId, recursive: _recursive, ...pagination }, signal) => {
		const currentComments = commentRevision;
		const currentLikes = likeRevision;
		const result = await misskeyApi('articles/comments', { articleId, replyId: noteId, ...pagination }, undefined, signal);
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		return { ...result, items: result.items.flatMap(value => {
			const merged = mergeComment(value, currentComments, currentLikes);
			return merged ? [merged] : [];
		}) };
	}, { pageSize: COMMENT_REPLY_BATCH_SIZE, recursive: false, ascending: true, active: () => active.value }));
	const thread = { id: comment.id, comment, paginator: replies };
	threadCache.set(comment.id, thread);
	return thread;
}

function makePaginator(): CommentPaginator<ArticleThread> {
	const articleId = props.articleId;
	return markRaw(createCommentPaginator<ArticleThread>({ id: articleId }, async ({ recursive: _recursive, noteId: _noteId, ...pagination }, signal) => {
		const order = sort.value;
		const currentComments = commentRevision;
		const currentLikes = likeRevision;
		const result = await misskeyApi('articles/comments', { articleId, replyId: null, ...pagination, sort: order }, undefined, signal);
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		if (currentComments === commentRevision) setCommentCount(result.commentsCount);
		anchorRootId = result.anchorRootId;
		const next = result.items.flatMap(value => {
			const comment = mergeComment(value, currentComments, currentLikes);
			return comment ? [createThread(comment)] : [];
		});
		// 首批回复随父评论一起提交，继续下滑时各线程自动追加。
		await Promise.all(next.filter(thread => thread.paginator.total.value == null).map(thread => thread.paginator.loadMore()));
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		return { ...result, items: next };
	}, { pageSize: COMMENT_PAGE_SIZE, recursive: false, append: false, active: () => active.value }));
}

function changeSort(value: CommentSort): void {
	if (sort.value === value || !active.value || sending.value || deleting.value.size > 0 || choosingEmoji.value) return;
	published.value = null;
	dismissedAnchor = anchorId.value;
	cancelAnchor();
	anchorError.value = '';
	anchorRootId = null;
	invalidatePageLoad();
	sort.value = value;
	pageQuery.select(1);
	void paginator.value.setPage(1);
}

function selectPage(page: number): void {
	published.value = null;
	cancelAnchor();
	anchorError.value = '';
	pageQuery.select(page);
}

function invalidatePageLoad(): void {
	paginator.value.invalidate();
	for (const thread of threadCache.values()) thread.paginator.invalidate();
}

function filterVisibleComments(): void {
	if (published.value && (removedIds.has(published.value.id) || isUserBlocked(published.value.comment.user.id))) published.value = null;
	paginator.value.filterItems(thread => !isUserBlocked(thread.comment.user.id) && !removedIds.has(thread.comment.id));
	for (const thread of threadCache.values()) {
		thread.paginator.filterItems(comment => !isUserBlocked(comment.user.id) && !removedIds.has(comment.id));
	}
}

async function reload(): Promise<void> {
	if (!active.value) return;
	invalidatePageLoad();
	await paginator.value.reload();
	await Promise.all(threads.value.map(thread => thread.paginator.reload()));
}

function focus() {
	if (!restriction.value) editor.value?.focus({ preventScroll: true });
	rootEl.value?.scrollToStart();
}

function cancelAnchor(): void {
	anchorController?.abort();
	anchorController = null;
	anchorRetry.value = null;
	cancelHighlight?.();
	cancelHighlight = null;
}

function setCommentView(id: string, el: Element | ComponentPublicInstance | null) {
	if (el) commentViews.set(id, el as InstanceType<typeof MkComment>);
	else commentViews.delete(id);
}

async function revealComment(id: string, preserveScroll = false, knownThread?: ArticleThread): Promise<void> {
	cancelAnchor();
	anchorError.value = '';
	const controller = new AbortController();
	anchorController = controller;
	const current = generation;
	const articleId = props.articleId;
	const currentBlocking = blockingRevision;
	const valid = () => !controller.signal.aborted && current === generation && articleId === props.articleId && currentBlocking === blockingRevision && active.value;
	try {
		if (!commentViews.has(id)) {
			let thread = knownThread;
			if (!thread) {
				await paginator.value.locate(id, controller.signal);
				if (!valid()) return;
				if (paginator.value.error.value || paginator.value.fetching.value) {
					anchorRetry.value = { id, preserveScroll, paginator: paginator.value };
					return;
				}
				thread = threads.value.find(item => item.comment.id === anchorRootId || item.comment.id === id);
			}
			if (thread && thread.comment.id !== id) {
				await thread.paginator.locate(id, controller.signal);
				if (!valid()) return;
				if (thread.paginator.error.value || thread.paginator.fetching.value) {
					anchorRetry.value = { id, preserveScroll, thread, paginator: thread.paginator };
					return;
				}
			}
		}
		await nextTick();
		if (!valid()) return;
		const comment = commentViews.get(id);
		if (!comment || removedIds.has(id) || commentsById.get(id)?.isDeleted) {
			anchorError.value = `${i18n.ts._article.comment}：${i18n.ts.notFound}`;
			return;
		}
		if (!preserveScroll) cancelHighlight = comment.highlight();
	} finally {
		if (anchorController === controller) anchorController = null;
	}
}

async function locateComment(): Promise<void> {
	cancelAnchor();
	anchorError.value = '';
	const id = anchorId.value;
	if (!id || id === dismissedAnchor || !active.value || !props.showThreads) return;
	if (hasScrollSnapshot.value && paginator.value.total.value != null) return;
	await revealComment(id, hasScrollSnapshot.value);
}

watch(() => anchorRetry.value && [anchorRetry.value.paginator.fetching.value, anchorRetry.value.paginator.error.value], () => {
	const retry = anchorRetry.value;
	if (retry && !retry.paginator.fetching.value && !retry.paginator.error.value) void revealComment(retry.id, retry.preserveScroll, retry.thread);
});

function setReplyEditor(id: string, el: Element | ComponentPublicInstance | null) {
	if (el) replyEditors.set(id, el as InstanceType<typeof MkCommentComposer>);
	else replyEditors.delete(id);
}

function cancelReply() {
	if (sending.value || choosingEmoji.value) return;
	replyTo.value = null;
}

async function reply(comment: ArticleComment) {
	if (restriction.value || comment.isDeleted || sending.value || choosingEmoji.value || deleting.value.size > 0 || isUserBlocked(comment.user.id)) return;
	if (replyTo.value?.id === comment.id) return cancelReply();
	if (!await pleaseLogin() || restriction.value || comment.isDeleted || isUserBlocked(comment.user.id)) return;
	if (replyTo.value?.id !== comment.id) {
		replyText.value = '';
		replyFiles.value = [];
	}
	replyTo.value = comment;
	await nextTick();
	replyEditor.value?.focus();
}

async function toggleLike(comment: ArticleComment, event: MouseEvent) {
	if (comment.isDeleted || liking.value.has(comment.id) || deleting.value.size > 0 || isUserBlocked(comment.user.id)) return;
	const target = event.currentTarget;
	const current = generation;
	liking.value.add(comment.id);
	try {
		if (!await pleaseLogin() || current !== generation || comment.isDeleted || isUserBlocked(comment.user.id)) return;
		const liked = !comment.isLiked;
		const state = await os.apiWithDialog('articles/comments/like', { commentId: comment.id, liked });
		if (current !== generation || comment.isDeleted || removedIds.has(comment.id) || isUserBlocked(comment.user.id)) return;
		likeStates.set(comment.id, { revision: ++likeRevision, state });
		Object.assign(comment, state);
		if (liked && state.isLiked) likeBurst(target);
	} catch {
		// 接口已提示错误，失败时保留点赞状态和计数。
	} finally {
		if (current === generation) liking.value.delete(comment.id);
	}
}

async function reportComment(comment: ArticleComment) {
	const current = generation;
	if (comment.isDeleted || sending.value || deleting.value.size > 0 || isUserBlocked(comment.user.id)) return;
	if (!await pleaseLogin() || current !== generation || comment.isDeleted || isUserBlocked(comment.user.id)) return;
	if (comment.user.id === $i?.id) return;
	await openAbuseReport({ type: 'article_comment', articleId: props.articleId, comment });
}

async function postComment(input: InstanceType<typeof MkCommentComposer> | null, body: string, attachments: entities.DriveFile[], target: ArticleComment | null) {
	if (!$i || restriction.value || sending.value || choosingEmoji.value || deleting.value.size > 0 || (target && (target.isDeleted || isUserBlocked(target.user.id))) || !input?.valid || Array.from(body).length > CONTENT_LIMITS.commentText) return false;
	const current = generation;
	sending.value = true;
	actionError.value = '';
	try {
		const result = await misskeyApi('articles/comments/create', { articleId: props.articleId, text: body.trim(), fileIds: attachments.map(file => file.id), replyId: target?.id });
		if (current !== generation) return false;
		const comment = mergeComment(result);
		if (!comment) return false;
		rememberUpdate(comment);
		const thread = target ? threads.value.find(item => item.comment.id === target.id || item.paginator.items.value.some(reply => reply.id === target.id)) : null;
		if (thread && target) {
			const ancestors = new Set([thread.comment.id]);
			let parent: ArticleComment | undefined = target;
			while (parent && !ancestors.has(parent.id)) {
				ancestors.add(parent.id);
				parent = parent.replyId ? commentsById.get(parent.replyId) : undefined;
			}
			for (const id of ancestors) {
				const ancestor = commentsById.get(id);
				if (ancestor) {
					ancestor.repliesCount++;
					rememberUpdate(ancestor);
				}
			}
		}
		input.submitted();
		setCommentCount(commentCount.value + 1);
		if (active.value) {
			if (!target) {
				cancelAnchor();
				published.value = createThread(comment);
				const page = sort.value === 'newest' ? 1 : paginator.value.page.value;
				pageQuery.select(page);
				void paginator.value.setPage(page);
				await nextTick();
				cancelHighlight = commentViews.get(comment.id)?.highlight() ?? null;
			} else {
				await revealComment(comment.id, false, thread ?? undefined);
			}
		}
		return true;
	} catch (error) {
		if (current === generation && !isAccountSessionErrorHandled(error)) {
			if ((error as { code?: string }).code === 'COMMENT_NOT_ALLOWED') {
				emit('accessDenied');
				os.toast(i18n.ts._commentPolicy.unavailable, 'error');
			} else os.toast(i18n.ts.somethingHappened, 'error');
		}
		return false;
	} finally {
		if (current === generation) sending.value = false;
	}
}

function submit() {
	return postComment(editor.value, text.value, files.value, null);
}

async function submitReply() {
	const target = replyTo.value;
	if (!target) return;
	sendingReply.value = true;
	try {
		if (await postComment(replyEditor.value, replyText.value, replyFiles.value, target) && replyTo.value?.id === target.id) {
			replyTo.value = null;
		}
	} finally {
		sendingReply.value = false;
	}
}

async function remove(comment: ArticleComment) {
	if (comment.isDeleted || comment.user.id !== $i?.id || sending.value || deleting.value.size > 0) return;
	const current = generation;
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._article.deleteCommentConfirm });
	if (canceled || current !== generation || sending.value || deleting.value.size > 0) return;
	deleting.value.add(comment.id);
	actionError.value = '';
	try {
		const result = await misskeyApi('articles/comments/delete', { commentId: comment.id });
		if (current !== generation) return;
		for (const id of result.removedIds) {
			removedIds.add(id);
			commentsById.delete(id);
			threadCache.get(id)?.paginator.invalidate();
			threadCache.delete(id);
		}
		for (const value of result.updatedComments) {
			const updated = mergeComment(value);
			if (!updated) continue;
			rememberUpdate(updated);
		}
		commentRevision++;
		for (const item of commentsById.values()) {
			if (item.replyTo?.id === comment.id) {
				item.replyTo = { ...item.replyTo, text: '', isDeleted: true };
				rememberUpdate(item);
			}
		}
		if (replyTo.value && (replyTo.value.id === comment.id || removedIds.has(replyTo.value.id))) {
			replyTo.value = null;
		}
		filterVisibleComments();
		setCommentCount(result.commentsCount);
		// 删除整段讨论后重新统计并补齐首批，保留未发送的输入。
		await reload();
	} catch (error) {
		if (current === generation && !isAccountSessionErrorHandled(error)) actionError.value = i18n.ts.somethingHappened;
	} finally {
		if (current === generation) deleting.value.delete(comment.id);
	}
}

useGlobalEvent('userBlockingChanged', () => {
	cancelAnchor();
	blockingRevision++;
	if (replyTo.value && isUserBlocked(replyTo.value.user.id)) {
		replyTo.value = null;
	}
	// 拉黑会改变评论可见性，之前发出的页面请求不能再合并回列表。
	invalidatePageLoad();
	filterVisibleComments();
	// 重新取当前页和精确总数，缓存里的点赞与未发送输入继续保留。
	void reload();
});

watch(() => props.articleId, () => {
	published.value = null;
	generation++;
	dismissedAnchor = undefined;
	cancelAnchor();
	anchorError.value = '';
	invalidatePageLoad();
	threadCache.clear();
	commentViews.clear();
	paginator.value = makePaginator();
	pageQuery.restore();
	text.value = '';
	files.value = [];
	replyTo.value = null;
	replyText.value = '';
	replyFiles.value = [];
	sending.value = false;
	deleting.value.clear();
	liking.value.clear();
	likeStates.clear();
	commentsById.clear();
	removedIds.clear();
	commentUpdates.clear();
	actionError.value = '';
	if (!anchorId.value) void paginator.value.reload();
}, { immediate: true });
watch(anchorId, () => { dismissedAnchor = undefined; }, { flush: 'sync' });
watch([anchorId, () => props.articleId, () => props.showThreads], () => { void locateComment(); }, { immediate: true, flush: 'post' });
watch(active, value => {
	if (!value) {
		cancelAnchor();
		invalidatePageLoad();
	} else if (anchorId.value && anchorId.value !== dismissedAnchor && !(hasScrollSnapshot.value && paginator.value.total.value != null)) {
		void locateComment();
	} else {
		void paginator.value.reload();
	}
});
onMounted(() => { if (props.autofocus) editor.value?.focus(); });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });
onBeforeUnmount(() => { generation++; cancelAnchor(); invalidatePageLoad(); });
defineExpose({ focus, reload });
</script>
