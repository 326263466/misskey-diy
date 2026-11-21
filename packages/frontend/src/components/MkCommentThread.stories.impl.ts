/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { markRaw } from 'vue';
import { createCommentPaginator } from '@/utility/flat-note-replies.js';
import { note } from '../../.storybook/fakes.js';
import MkCommentThread, { COMMENT_REPLY_BATCH_SIZE } from './MkCommentThread.vue';
import MkComment from './MkComment.vue';

export const Default = {
	render(args) {
		return {
			components: { MkCommentThread, MkComment },
			setup() {
				const comment = note();
				const replies = Array.from({ length: 7 }, (_, index) => ({ id: `reply-${index + 1}` }));
				const paginator = markRaw(createCommentPaginator(comment, async ({ page, pageSize }) => ({
					items: replies.slice((page - 1) * pageSize, page * pageSize),
					total: replies.length,
					page,
					pageSize,
				}), { pageSize: COMMENT_REPLY_BATCH_SIZE, active: () => args.active !== false }));
				return { args, comment, paginator };
			},
			template: '<MkCommentThread v-bind="args" :paginator="paginator"><MkComment :user="comment.user" :createdAt="comment.createdAt" :authorId="comment.user.id"><Mfm :text="comment.text" :author="comment.user"/></MkComment><template #replies="{ items }"><MkComment v-for="item in items" :key="item.id" :user="comment.user" :createdAt="comment.createdAt" :authorId="comment.user.id" child><Mfm :text="comment.text" :author="comment.user"/></MkComment></template></MkCommentThread>',
		};
	},
	args: { active: true },
	parameters: { layout: 'padded' },
} satisfies StoryObj<typeof MkCommentThread>;
