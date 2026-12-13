/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, shallowRef } from 'vue';
import type { Ref } from 'vue';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';

/** Show the server-confirmed comment to its sender without changing the server's page or rank. */
export function usePublishedComment<T extends { id: string }>(paginator: Ref<CommentPaginator<T>>) {
	const published = shallowRef<T | null>(null);
	const items = computed<T[]>(() => {
		const page = paginator.value.items.value;
		const first = published.value;
		if (!first) return page;
		return [page.find(item => item.id === first.id) ?? first, ...page.filter(item => item.id !== first.id)];
	});
	return { published, items };
}
