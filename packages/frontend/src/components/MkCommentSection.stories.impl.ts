/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { markRaw, onMounted, ref } from 'vue';
import { createCommentPaginator } from '@/utility/flat-note-replies.js';
import { note } from '../../.storybook/fakes.js';
import MkCommentSection, { COMMENT_PAGE_SIZE } from './MkCommentSection.vue';
import type { CommentSort } from './MkCommentSection.vue';
import MkCommentThread from './MkCommentThread.vue';
import MkComment from './MkComment.vue';

export const Default = {
	render(args) {
		return {
			components: { MkCommentSection, MkCommentThread, MkComment },
			setup() {
				const comment = note();
				const sort = ref<CommentSort>(args.sort ?? 'hot');
				const comments = Array.from({ length: args.count ?? 12 }, (_, index) => ({ id: `comment-${index + 1}` }));
				const paginator = markRaw(createCommentPaginator(comment, async ({ page, pageSize }) => ({
					items: (sort.value === 'newest' ? [...comments].reverse() : comments).slice((page - 1) * pageSize, page * pageSize),
					total: comments.length,
					page,
					pageSize,
				}), { pageSize: COMMENT_PAGE_SIZE, append: false, active: () => args.active !== false }));
				onMounted(() => { void paginator.reload(); });

				function changeSort(value: CommentSort) {
					sort.value = value;
					void paginator.reset();
				}

				return { args, comment, paginator, sort, changeSort };
			},
			template: '<MkCommentSection v-bind="args" :paginator="paginator" :sort="sort" @update:sort="changeSort"><template #default="{ items }"><MkCommentThread v-for="item in items" :key="item.id"><MkComment :user="comment.user" :createdAt="comment.createdAt" :authorId="comment.user.id">{{ item.id }}</MkComment></MkCommentThread></template></MkCommentSection>',
		};
	},
	args: { count: 12, active: true },
	parameters: { layout: 'padded' },
} satisfies StoryObj<typeof MkCommentSection>;

export const Empty = {
	...Default,
	args: { ...Default.args, count: 0 },
} satisfies StoryObj<typeof MkCommentSection>;

export const WithoutHeading = {
	...Default,
	args: { ...Default.args, showHeading: false },
} satisfies StoryObj<typeof MkCommentSection>;
