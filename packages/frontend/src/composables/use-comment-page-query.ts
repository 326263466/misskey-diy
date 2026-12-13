/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { watch } from 'vue';
import type { Ref } from 'vue';
import type { CommentSort } from '@/components/MkCommentSection.vue';
import type { Router } from '@/router.js';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';

export function useCommentPageQuery<T>(router: Router, detailPath: () => string | undefined, active: Ref<boolean>, sort: Ref<CommentSort>, paginator: Ref<CommentPaginator<T>>) {
	function currentRoute() {
		const route = router.currentRef.value._parsedRoute;
		return route.fullPath.split(/[?#]/)[0].replace(/\/$/, '') === detailPath() ? route : undefined;
	}

	function restore(): void {
		const params = new URLSearchParams(currentRoute()?.queryString ?? '');
		const raw = params.get('commentPage') ?? '';
		const page = Number(raw);
		paginator.value.page.value = /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(page) ? page : 1;
		sort.value = params.get('commentSort') === 'newest' ? 'newest' : 'hot';
	}

	function write(page: number, manual = false): void {
		const route = currentRoute();
		if (!active.value || !route) return;
		const commentHash = /^comment-[a-zA-Z0-9]+$/.test(route.hash ?? '');
		if (commentHash && !manual) return;
		router.replacePageQuery({
			commentPage: page > 1 ? String(page) : null,
			commentSort: sort.value === 'hot' ? null : sort.value,
		}, manual && (commentHash || route.hash === 'reply'));
	}

	// The server can clamp a bookmarked page after comments have been removed.
	watch(() => [paginator.value.fetching.value, paginator.value.page.value, paginator.value.total.value], () => {
		const current = paginator.value;
		if (!current.fetching.value && !current.error.value && current.total.value != null) write(current.page.value);
	});

	return { restore, select: (page: number) => write(page, true) };
}
