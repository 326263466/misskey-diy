/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import { createVisibilityAwareInterval } from '@@/js/interval.js';
import { subscribeCommentRoot } from '@/composables/use-note-capture.js';
import { DI } from '@/di.js';
import { useGlobalEvent } from '@/events.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { store } from '@/store.js';
import { commentSettings } from '@/types/comments.js';
import type { CommentSettings } from '@/types/comments.js';
import { commentRestriction } from '@/utility/comment-policy.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type Access = CommentSettings & { canComment?: boolean; commentRootId?: string };

export function useNoteCommentAccess(note: () => entities.Note | null | undefined, active: () => boolean, capturesTarget: boolean) {
	const access = shallowRef<Access>(commentSettings());
	const checking = ref(false);
	const failed = ref(false);
	const mock = inject(DI.mock, false);
	let request = 0;
	let fetching = false;
	const restriction = computed(() => !note() ? null : checking.value ? i18n.ts.loading : failed.value ? i18n.ts._commentPolicy.unavailable : commentRestriction(access.value, $i != null));

	async function refresh(background = false) {
		const target = note();
		if (!target || !active() || (background && fetching)) return;
		const current = ++request;
		fetching = true;
		if (!background) {
			failed.value = false;
			access.value = { ...access.value, canComment: false };
			checking.value = target.replyId != null && !access.value.commentRootId;
		}
		try {
			const result = await misskeyApi('notes/show', { noteId: target.id });
			if (current !== request || target.id !== note()?.id) return;
			access.value = { ...commentSettings(result), canComment: result.canComment, commentRootId: result.commentRootId };
			failed.value = false;
		} catch {
			if (current === request && !background) failed.value = true;
		} finally {
			if (current === request) { checking.value = false; fetching = false; }
		}
	}

	watch(() => {
		const target = note();
		return [target?.id, target?.commentPolicy, target?.commentMinFollowDays, target?.canComment, target?.commentRootId, active()] as const;
	}, ([id, policy, days, canComment, commentRootId, enabled], previous) => {
		request++;
		fetching = false;
		checking.value = false;
		failed.value = false;
		access.value = { ...commentSettings(note()), canComment, commentRootId };
		if (!id || !enabled) return;
		const changed = id === previous?.[0] && (policy !== previous[1] || days !== previous[2] || !previous[5]);
		if (changed || (canComment == null && (note()?.replyId != null || ($i && policy !== 'everyone' && policy != null)))) void refresh();
	}, { immediate: true });

	useGlobalEvent('noteEdited', (id, patch) => {
		if (id !== (access.value.commentRootId ?? note()?.id) || !patch.commentPolicy) return;
		if (patch.commentPolicy === access.value.commentPolicy && patch.commentMinFollowDays === access.value.commentMinFollowDays) return;
		access.value = { ...access.value, ...commentSettings(patch), canComment: false };
		void refresh();
	});
	useGlobalEvent('noteCommentRejected', (targetId, rootId) => {
		if (targetId === note()?.id || (rootId && rootId === (access.value.commentRootId ?? note()?.id))) void refresh();
	});
	useGlobalEvent('userRelationshipChanged', id => {
		const target = note();
		if (target && (target.replyId || target.userId === id) && (access.value.commentPolicy === 'followers' || access.value.commentPolicy === 'mutuals')) void refresh(true);
	});

	watch(() => [active(), access.value.commentRootId ?? note()?.id, store.s.realtimeMode] as const, ([enabled, rootId, realtime], _old, onCleanup) => {
		if (!enabled || !rootId || mock) return;
		if ($i && realtime) {
			if (!capturesTarget || rootId !== note()?.id) onCleanup(subscribeCommentRoot(rootId));
		} else {
			onCleanup(createVisibilityAwareInterval(() => { void refresh(true); }, 30_000));
		}
	}, { immediate: true });
	onBeforeUnmount(() => { request++; });
	return { access, restriction, refresh };
}
