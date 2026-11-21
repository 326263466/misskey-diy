/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { StoryObj } from '@storybook/vue3';
import { HttpResponse, http } from 'msw';
import type * as Misskey from 'misskey-js';
import search_ from './search.vue';
import { userDetailed } from '@/../.storybook/fakes.js';
import { commonHandlers } from '@/../.storybook/mocks.js';

const localUser = userDetailed('someuserid', 'miskist', null, 'Local Misskey User');

const usersSearchHandler = http.post('/api/users/search', async ({ request }) => {
	const req = await request.json() as Misskey.entities.UsersSearchRequest;
	const users = [userDetailed(), localUser];
	const pageSize = req.pageSize ?? 20;
	const page = Math.min(req.page ?? 1, Math.max(1, Math.ceil(users.length / pageSize)));
	return HttpResponse.json({
		items: users.slice((page - 1) * pageSize, page * pageSize),
		total: users.length,
		page,
		pageSize,
	});
});

export const Default = {
	render(args) {
		return {
			components: {
				search_,
			},
			setup() {
				return {
					args,
				};
			},
			computed: {
				props() {
					return {
						...this.args,
					};
				},
			},
			template: '<search_ v-bind="props" />',
		};
	},
	args: {
		ignoreNotesSearchAvailable: true,
	},
	parameters: {
		layout: 'fullscreen',
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/users/show', () => {
					return HttpResponse.json(userDetailed());
				}),
				usersSearchHandler,
			],
		},
	},
} satisfies StoryObj<typeof search_>;

export const NoteSearchDisabled = {
	...Default,
	args: {
		type: 'note',
	},
} satisfies StoryObj<typeof search_>;

export const WithNoteType = {
	...Default,

	args: {
		...Default.args,
		type: 'note',
	},
	parameters: {
		layout: 'fullscreen',
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/users/show', () => {
					return HttpResponse.json(localUser);
				}),
				usersSearchHandler,
			],
		},
	},
} satisfies StoryObj<typeof search_>;

export const WithUserType = {
	...Default,
	args: {
		type: 'user',
	},
} satisfies StoryObj<typeof search_>;

export const WithArticleType = {
	...Default,
	args: {
		type: 'article',
	},
} satisfies StoryObj<typeof search_>;
