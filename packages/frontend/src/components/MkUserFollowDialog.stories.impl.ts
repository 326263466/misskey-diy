/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { http, HttpResponse } from 'msw';
import { userDetailed } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkUserFollowDialog from './MkUserFollowDialog.vue';

const target = userDetailed('profile', 'profile', null);
const members = ['alice', 'bob', 'charlie'].map((name, index) => ({
	...userDetailed(name, name, null, name),
	description: index === 1 ? null : index === 0 ? 'A short introduction.\nThis second line stays hidden.' : 'A longer introduction that remains on a single line in the compact list.',
}));
const handlers = [
	http.post('/api/users/following', () => HttpResponse.json({ items: members.map(user => ({ id: user.id, followee: user })), total: 3, page: 1, pageSize: 20 })),
	http.post('/api/users/followers', () => HttpResponse.json({ items: members.map(user => ({ id: user.id, follower: user })), total: 3, page: 1, pageSize: 20 })),
	...commonHandlers,
];

export const Following = {
	render: args => ({ components: { MkUserFollowDialog }, setup: () => ({ args }), template: '<MkUserFollowDialog v-bind="args"/>' }),
	args: { user: target, type: 'following' },
	parameters: { layout: 'fullscreen', msw: { handlers } },
} satisfies StoryObj<typeof MkUserFollowDialog>;

export const Followers = { ...Following, args: { ...Following.args, type: 'followers' } } satisfies StoryObj<typeof MkUserFollowDialog>;

export const MyFollowing = { ...Following, args: { ...Following.args, user: userDetailed() } } satisfies StoryObj<typeof MkUserFollowDialog>;

export const MyFollowers = { ...MyFollowing, args: { ...MyFollowing.args, type: 'followers' } } satisfies StoryObj<typeof MkUserFollowDialog>;

export const Empty = {
	...Following,
	parameters: { layout: 'fullscreen', msw: { handlers: [http.post('/api/users/following', () => HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 20 })), ...commonHandlers] } },
} satisfies StoryObj<typeof MkUserFollowDialog>;
