<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkCommentThread v-if="note != null && !blocked && !deleted" :nested="depth > 1" :paginator="detail && depth === 1 && !muted ? replyPaginator : null" :active="pageActive" @collapse="emit('collapse')">
	<MkComment :id="`comment-${note.id}`" ref="rootEl" :user="note.user" :createdAt="note.createdAt" :authorId="threadAuthor?.id" :child="depth > 1" :replyTo="replyTo" :repliesCount="captured?.repliesCount ?? 0" :likedCount="captured?.likeCount ?? 0" :isLiked="captured?.isLiked" :replyOpen="replyOpen" :replyDisabled="replyDisabled" :likeDisabled="liking" @reply="toggleReply" @like="toggleLike">
		<template v-if="muted" #muted>
			<button type="button" class="_button" @click="muted = false"><I18n :src="i18n.ts.userSaysSomething" tag="small"><template #name><MkUserName :user="note.user"/></template></I18n></button>
		</template>
		<template #metadata>
			<span v-if="note.visibility !== 'public'" :title="i18n.ts._visibility[note.visibility]">
				<i :class="{ 'ti ti-home': note.visibility === 'home', 'ti ti-lock': note.visibility === 'followers', 'ti ti-mail': note.visibility === 'specified' }" role="img" :aria-label="i18n.ts._visibility[note.visibility]"></i>
			</span>
		</template>
		<MkSubNoteContent :note="note" :omitMentionOf="omitMentionOf" :relocateTags="true" compactMedia/>
		<template #contentAfter>
			<MkReactionsViewer v-if="captured && captured.reactionCount > 0" :noteId="note.id" :reactions="captured.reactions" :reactionEmojis="captured.reactionEmojis" :myReactions="captured.myReactions"/>
			<MkNoteTags :class="$style.tags" :tags="topics.tags" :channel="channel"/>
		</template>
		<template #actionsAfter="{ actionClass, dangerClass }">
			<template v-if="note.userId === $i?.id">
				<button type="button" class="_button" :class="actionClass" @click="editComment"><i class="ti ti-edit" aria-hidden="true"></i><span>{{ i18n.ts.edit }}</span></button>
				<button type="button" class="_button" :class="[actionClass, dangerClass]" @click="deleteComment"><i class="ti ti-trash" aria-hidden="true"></i><span>{{ i18n.ts.delete }}</span></button>
			</template>
			<button v-else type="button" class="_button" :class="actionClass" @click="reportComment"><i :class="ABUSE_REPORT_ICON" aria-hidden="true"></i><span>{{ i18n.ts.reportAbuse }}</span></button>
		</template>
		<template v-if="replyOpen" #reply><div v-show="!replyDisabled" :inert="replyDisabled"><MkPostForm :reply="note" :channel="note.channel" :replyDisabled="replyDisabled" commentMode inlineReply fixed autofocus @posted="closeReply" @esc="closeReply"/></div></template>
	</MkComment>
	<template v-if="detail && depth === 1 && !muted" #replies="{ items }">
		<MkNoteSub v-for="reply in items" :key="reply.id" :ref="el => setReplyView(reply.id, el)" :note="reply" :depth="2" :threadAuthor="threadAuthor" :parentComment="note" :replyTarget="replyTargetOf(reply)" :replyDisabled="replyDisabled"/>
	</template>
</MkCommentThread>
</template>

<script lang="ts">
import type { entities } from 'misskey-js';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';

export type NoteReplyThread = {
	paginator: CommentPaginator<entities.Note>;
	countRevision: number;
	reconcilingCount: boolean;
	active?: () => boolean;
};
</script>

<script lang="ts" setup>
import { computed, defineAsyncComponent, inject, markRaw, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import * as Misskey from 'misskey-js';
import MkComment from '@/components/MkComment.vue';
import MkCommentThread, { COMMENT_REPLY_BATCH_SIZE } from '@/components/MkCommentThread.vue';
import MkSubNoteContent from '@/components/MkSubNoteContent.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { createCommentPaginator } from '@/utility/flat-note-replies.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { checkWordMute } from '@/utility/check-word-mute.js';
import { noteEvents, useNoteCapture, useNoteCaptureVisibility } from '@/composables/use-note-capture.js';
import { globalEvents, useGlobalEvent } from '@/events.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { ABUSE_REPORT_ICON, openAbuseReport } from '@/utility/abuse-report.js';
import * as os from '@/os.js';
import { editNote } from '@/utility/edit-note.js';
import { useNoteContent } from '@/composables/use-note-content.js';
import { DI } from '@/di.js';
import { useLike } from '@/composables/use-like.js';
import MkReactionsViewer from '@/components/MkReactionsViewer.vue';
import MkNoteTags from '@/components/MkNoteTags.vue';
import { getNoteTopics } from '@/utility/note-topics.js';
import { activeCommentReplyId } from '@/utility/comment-reply.js';
import { isNoteBlocked } from '@/utility/user-blocking.js';

const MkPostForm = defineAsyncComponent(() => import('@/components/MkPostForm.vue'));

const props = withDefaults(defineProps<{
	note: Misskey.entities.Note | null;
	detail?: boolean;
	thread?: NoteReplyThread;
	replyDisabled?: boolean;

	// Only top-level comments and one flat reply level are rendered.
	depth?: number;
	parentComment?: Misskey.entities.Note | null;

	// 扁平展示时，回复的是同一线程里的其他子评论
	replyTarget?: Misskey.entities.Note | null;

	// 原帖作者。用于显示作者标签，以及省略指向作者的 @提及
	threadAuthor?: Misskey.entities.UserLite | null;
}>(), {
	depth: 1,
	parentComment: null,
	replyTarget: null,
	threadAuthor: null,
});

const emit = defineEmits<{ (event: 'collapse'): void }>();

const note = props.note == null ? null : useNoteContent(props.note);
const topics = computed(() => note == null ? { tags: [] } : getNoteTopics(note));
const inChannel = inject(DI.inChannel, null);
const channel = computed(() => {
	const value = note?.channel;
	if (value == null) return null;
	if (inChannel?.value === value.id || props.parentComment?.channel?.id === value.id) return null;
	return value;
});

const replyTo = computed(() => {
	const target = props.replyTarget;
	if (target == null || target.isDeleted || isNoteBlocked(target)) return null;
	return { id: target.id, text: target.isHidden ? i18n.ts.invisibleNote : target.text, user: target.user, isDeleted: false };
});

// 引用行已写明回复对象，正文开头指向同一人的 @提及不再重复显示。
const omitMentionOf = computed(() => {
	if (replyTo.value != null) return replyTo.value.isDeleted ? null : replyTo.value.user;
	if (props.parentComment != null) {
		if (props.parentComment.isDeleted) return null;
		return props.note?.replyId === props.parentComment.id ? props.parentComment.user : null;
	}
	return props.threadAuthor;
});

function replyTargetOf(reply: Misskey.entities.Note): Misskey.entities.Note | null {
	if (reply.replyId == null || reply.replyId === props.note?.id) return null;
	return replies.value.find(item => item.id === reply.replyId) ?? reply.reply ?? null;
}

const muted = ref<boolean | ReturnType<typeof checkWordMute>>(props.note && $i ? checkWordMute(props.note, $i, $i.mutedWords) : false);
const blocked = computed(() => props.note != null && isNoteBlocked(props.note));
const deleted = ref(props.note?.isDeleted === true);
watch(() => props.note?.isDeleted, value => {
	if (value) markDeleted();
});
const rootEl = useTemplateRef('rootEl');
const pageActive = inject(DI.pageActive, ref(true));
const hasScrollSnapshot = inject(DI.routeScrollHasSnapshot, ref(false));
const captureActive = useNoteCaptureVisibility(computed(() => rootEl.value?.rootEl ?? null));
const mock = inject(DI.mock, false);
const captured = props.note == null ? null : useNoteCapture({ note: props.note, parentNote: null, active: captureActive, mock: mock || deleted.value }).$note;
const likeActions = note == null || captured == null ? null : useLike(note.id, captured, { disabled: () => deleted.value || blocked.value || note.isDeleted === true });
const liking = likeActions?.liking ?? ref(false);

function toggleLike(event: MouseEvent): void { void likeActions?.toggleLike(event); }

const replyOpen = computed(() => note != null && !deleted.value && !blocked.value && activeCommentReplyId.value === note.id);

watch(blocked, value => {
	if (value && activeCommentReplyId.value === note?.id) activeCommentReplyId.value = null;
});

async function toggleReply(): Promise<void> {
	if (note == null || deleted.value || blocked.value || props.replyDisabled) return;
	if (replyOpen.value) return closeReply();
	if (!await pleaseLogin() || deleted.value || blocked.value || props.replyDisabled) return;
	activeCommentReplyId.value = note.id;
}

function closeReply(): void {
	if (replyOpen.value) activeCommentReplyId.value = null;
}

onBeforeUnmount(closeReply);

async function deleteComment(): Promise<void> {
	const note = props.note;
	if (note == null || deleted.value || note.userId !== $i?.id) return;
	try {
		await os.apiWithDialog('notes/delete', { noteId: note.id });
	} catch {
		return;
	}
	globalEvents.emit('noteDeleted', note.id, note.replyId, note.renoteId != null && note.renote?.userId !== note.userId ? note.renoteId : null, 'author');
}

async function editComment(): Promise<void> {
	if (note != null && !deleted.value) await editNote(note);
}

async function reportComment(): Promise<void> {
	const note = props.note;
	if (note == null || deleted.value || blocked.value || !await pleaseLogin() || deleted.value || blocked.value) return;
	if (note.userId === $i?.id) return;
	await openAbuseReport({ type: 'note', note });
}

let disposed = false;
let countRevision = 0;
let reconcilingCount = false;
let reloadQueued = false;
let pendingAnchorId: string | undefined;
const deletedReplyIds = new Set<string>();
const replyPaginator = props.detail && props.depth === 1 && props.note != null
	? props.thread?.paginator ?? markRaw(createCommentPaginator(props.note, async (params, signal) => {
		const currentCount = countRevision;
		const result = await misskeyApi('notes/replies', params, undefined, signal);
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
		if (currentCount === countRevision) {
			reconcilingCount = true;
			noteEvents.emit(`repliesCountUpdated:${params.noteId}`, result.commentsCount);
			reconcilingCount = false;
		}
		return {
			...result,
			items: result.items.filter(reply => !isNoteBlocked(reply) && !reply.isDeleted && !deletedReplyIds.has(reply.id)),
		};
	}, { pageSize: COMMENT_REPLY_BATCH_SIZE, ascending: true, active: () => !disposed && pageActive.value && !blocked.value && !muted.value && !deleted.value }))
	: null;
// 父级持有预取的分页和缓存，组件只在挂载期间补充当前可见状态。
const threadActive = () => !disposed && pageActive.value && !blocked.value && !muted.value && !deleted.value;
if (props.thread) props.thread.active = threadActive;
const replies = computed(() => replyPaginator?.items.value ?? []);
const replyViews = new Map<string, { rootEl: InstanceType<typeof MkComment> | null }>();

function setReplyView(id: string, el: Element | ComponentPublicInstance | null): void {
	if (el) replyViews.set(id, el as ComponentPublicInstance & { rootEl: InstanceType<typeof MkComment> | null });
	else replyViews.delete(id);
}

function getComment(id: string): InstanceType<typeof MkComment> | null {
	if (disposed || blocked.value || deleted.value) return null;
	return id === note?.id ? rootEl.value : replyViews.get(id)?.rootEl ?? null;
}

async function findComment(id: string, signal: AbortSignal): Promise<InstanceType<typeof MkComment> | null> {
	const valid = () => !signal.aborted && !disposed && pageActive.value && !blocked.value && !deleted.value;
	if (!valid()) return null;
	const loaded = getComment(id);
	if (loaded || id === note?.id) return loaded;
	if (!replyPaginator || muted.value) return null;
	if (!replies.value.some(reply => reply.id === id)) await replyPaginator.locate(id, signal);
	if (!valid() || replyPaginator.error.value) return null;
	await nextTick();
	return valid() ? getComment(id) : null;
}

watch(() => captured?.repliesCount, () => {
	countRevision++;
	if (props.thread) props.thread.countRevision++;
	if (!reconcilingCount && !props.thread?.reconcilingCount) queueReload();
}, { flush: 'sync' });

function queueReload(anchorId?: string) {
	if (!replyPaginator || disposed || !pageActive.value || blocked.value || muted.value || deleted.value) return;
	if (anchorId) pendingAnchorId = anchorId;
	if (reloadQueued) return;
	reloadQueued = true;
	void nextTick(async () => {
		reloadQueued = false;
		const anchor = pendingAnchorId;
		pendingAnchorId = undefined;
		if (disposed || !pageActive.value || deleted.value) return;
		replyPaginator.invalidate();
		if (!anchor) {
			void replyPaginator.reload();
			return;
		}
		await replyPaginator.locate(anchor);
		await nextTick();
		if (!disposed && pageActive.value && !replyPaginator.error.value) getComment(anchor)?.highlight();
	});
}

useGlobalEvent('notePosted', note => {
	if (!replyPaginator || note.replyId == null || deletedReplyIds.has(note.id)) return;
	if (note.replyId !== props.note?.id && !replies.value.some(reply => reply.id === note.replyId)) return;
	queueReload(note.id);
});

useGlobalEvent('noteDeleted', (noteId) => {
	deletedReplyIds.add(noteId);
	if (noteId === props.note?.id) {
		markDeleted();
		replyPaginator?.invalidate();
	}
	if (replyPaginator) {
		const visible = replies.value.some(reply => reply.id === noteId);
		replyPaginator.filterItems(reply => reply.id !== noteId);
		if (visible) queueReload();
	}
});

function markDeleted(): void {
	deleted.value = true;
}

onBeforeUnmount(() => {
	disposed = true;
	if (props.thread) {
		if (props.thread.active === threadActive) props.thread.active = undefined;
	} else {
		replyPaginator?.invalidate();
	}
});

useGlobalEvent('userBlockingChanged', () => {
	replyPaginator?.invalidate();
	if (replyPaginator) {
		replyPaginator.filterItems(reply => !isNoteBlocked(reply));
		void replyPaginator.reload();
	}
});
watch(pageActive, value => {
	if (!value) replyPaginator?.invalidate();
	else if (!hasScrollSnapshot.value || replyPaginator?.total.value == null) void replyPaginator?.reload();
});
defineExpose({ rootEl, getComment, findComment, replyPaginator });
</script>

<style lang="scss" module>
.tags { margin-top: 10px; }
</style>
