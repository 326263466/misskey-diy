/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { HttpResponse, http } from 'msw';
import { action } from 'storybook/actions';
import coverImage from '../../assets/fedi.jpg';
import { channel } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkChannelPicker from './MkChannelPicker.vue';

const descriptions = ['交流社区动态与使用心得', '分享旅行、街头与日常的摄影作品', '记录生活中的小事与发现', null, '这一行较长的介绍用于展示窄面板内的省略效果，让圈子名称和统计仍然清楚可读'];
const channels = ['Misskey', 'Photography', '日常', 'Vue', '今日の小さな発見をみんなにシェアするチャンネル'].map((name, index) => ({
	...channel(`channel-${index}`, name),
	listingType: index === 2 ? 'exclusive' : index === 3 ? 'paid' : 'free',
	canPost: index < 2 || index === 4,
	canRead: index < 2 || index === 4,
	admissionPrice: index === 3 ? 10 : null,
	name,
	createdAt: '2026-01-01T00:00:00.000Z',
	lastNotedAt: null,
	description: descriptions[index],
	userId: null,
	bannerUrl: index < 3 ? coverImage : null,
	bannerId: null,
	pinnedNoteIds: [],
	color: '#4e7ad9',
	usersCount: index === 4 ? 12400 : 12 + index * 143,
	notesCount: index === 4 ? 1482000 : 42 + index * 286,
	isArchived: false,
	isSensitive: index === 2,
	allowRenoteToExternal: true,
	isFollowing: index < 2,
}));

function channelPage(items: typeof channels, requestedPage = 1, pageSize = 20) {
	const page = Math.min(requestedPage, Math.max(1, Math.ceil(items.length / pageSize)));
	return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}

export const Default = {
	render(args) {
		return {
			components: { MkChannelPicker },
			setup() { return { args, choose: action('choose'), closed: action('closed') }; },
			template: '<MkChannelPicker v-bind="args" @choose="choose" @closed="closed"/>',
		};
	},
	args: { selectedId: 'channel-1', selectedChannel: channels[1] },
	parameters: {
		layout: 'fullscreen',
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/channels/featured', () => HttpResponse.json(channelPage(channels))),
				http.post('/api/channels/followed', () => HttpResponse.json(channelPage(channels.slice(0, 2)))),
				http.post('/api/channels/owned', () => HttpResponse.json(channelPage(channels.slice(1, 3)))),
				http.post('/api/channels/search', async ({ request }) => {
					const { query, scope = 'all', page = 1, pageSize = 20 } = await request.json() as { query: string; scope?: 'all' | 'mine' | 'other'; page?: number; pageSize?: number };
					const items = channels.filter(channel => channel.name.toLowerCase().includes(query.toLowerCase()) && (scope === 'all' || (scope === 'mine' ? channel.isFollowing : !channel.isFollowing)));
					return HttpResponse.json(channelPage(items, page, pageSize));
				}),
			],
		},
	},
} satisfies StoryObj<typeof MkChannelPicker>;

export const Empty = {
	...Default,
	parameters: {
		...Default.parameters,
		msw: { handlers: [...commonHandlers, http.post('/api/channels/featured', () => HttpResponse.json(channelPage([])))] },
	},
} satisfies StoryObj<typeof MkChannelPicker>;

export const Dark = {
	...Default,
	globals: { misskeyTheme: 'd-dark' },
} satisfies StoryObj<typeof MkChannelPicker>;

export const Botanical = {
	...Default,
	globals: { misskeyTheme: 'l-botanical' },
} satisfies StoryObj<typeof MkChannelPicker>;

export const Failed = {
	...Default,
	parameters: {
		...Default.parameters,
		msw: { handlers: [...commonHandlers, http.post('/api/channels/featured', () => HttpResponse.error())] },
	},
} satisfies StoryObj<typeof MkChannelPicker>;
