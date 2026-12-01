/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { http, HttpResponse } from 'msw';
import { note } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkNoteComments from './MkNoteComments.vue';

const source = note();
const comments = [
	{ ...note('popular'), text: 'Popular comment', createdAt: '2026-11-20T10:00:00.000Z', replyId: source.id, repliesCount: 0, likeCount: 12 },
	{ ...note('latest'), text: 'Latest comment', createdAt: '2026-11-21T10:00:00.000Z', replyId: source.id, repliesCount: 0, likeCount: 1 },
];

export const Default = {
	render: args => ({ components: { MkNoteComments }, setup: () => ({ args }), template: '<MkNoteComments v-bind="args"/>' }),
	args: { note: source, initialCount: 2 },
	parameters: { msw: { handlers: [...commonHandlers, http.post('/api/notes/replies', async ({ request }) => {
		const params = await request.json() as { noteId: string; sort: string; pageSize: number };
		const items = params.noteId !== source.id ? [] : params.sort === 'newest' ? [...comments].reverse() : comments;
		return HttpResponse.json({ items, total: items.length, commentsCount: items.length, page: 1, pageSize: params.pageSize, anchorRootId: null });
	})] } },
} satisfies StoryObj<typeof MkNoteComments>;

export const Empty = {
	...Default,
	args: { ...Default.args, initialCount: 0 },
	parameters: { msw: { handlers: [...commonHandlers, http.post('/api/notes/replies', () => HttpResponse.json({ items: [], total: 0, commentsCount: 0, page: 1, pageSize: 10, anchorRootId: null }))] } },
} satisfies StoryObj<typeof MkNoteComments>;
