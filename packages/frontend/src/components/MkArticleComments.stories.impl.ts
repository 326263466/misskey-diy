/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { http, HttpResponse } from 'msw';
import { note } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkArticleComments from './MkArticleComments.vue';

const author = note().user;
const comments = [
	{ id: 'popular', articleId: 'article', text: 'Popular comment', user: author, files: [], createdAt: '2026-11-20T10:00:00.000Z', canDelete: false, replyId: null, replyTo: null, repliesCount: 0, likedCount: 12, isLiked: false },
	{ id: 'latest', articleId: 'article', text: 'Latest comment', user: author, files: [], createdAt: '2026-11-21T10:00:00.000Z', canDelete: false, replyId: null, replyTo: null, repliesCount: 0, likedCount: 1, isLiked: false },
];

export const Default = {
	render: args => ({ components: { MkArticleComments }, setup: () => ({ args }), template: '<MkArticleComments v-bind="args"/>' }),
	args: { articleId: 'article', authorId: author.id, count: 2 },
	parameters: { msw: { handlers: [...commonHandlers, http.post('/api/articles/comments', async ({ request }) => {
		const params = await request.json() as { replyId?: string | null; sort: string; pageSize: number };
		const items = params.replyId ? [] : params.sort === 'newest' ? [...comments].reverse() : comments;
		return HttpResponse.json({ items, total: items.length, commentsCount: params.replyId ? 0 : comments.length, page: 1, pageSize: params.pageSize, anchorRootId: null });
	})] } },
} satisfies StoryObj<typeof MkArticleComments>;
