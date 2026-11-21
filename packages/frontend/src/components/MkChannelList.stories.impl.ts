/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { HttpResponse, http } from 'msw';
import { action } from 'storybook/actions';
import { channel, note, userLite } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkChannelList from './MkChannelList.vue';
import type { StoryObj } from '@storybook/vue3';
import { PagedPaginator } from '@/utility/paged-paginator.js';
export const Default = {
	render(args) {
		return {
			components: {
				MkChannelList,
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
			template: '<MkChannelList v-bind="props" />',
		};
	},
	args: {
		paginator: new PagedPaginator('channels/search', { params: { query: '' } }),
	},
	parameters: {
		chromatic: {
			// NOTE: ロードが終わるまで待つ
			delay: 3000,
		},
		layout: 'fullscreen',
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/channels/search', async ({ request }) => {
					action('POST /api/channels/search')(await request.json());
					return HttpResponse.json({ items: [
						channel(),
						channel('lastchannel', 'Last Channel', null),
					], total: 2, page: 1, pageSize: 20 });
				}),
			],
		},
	},
	decorators: [
		() => ({
			template: '<div style="display: flex; align-items: center; justify-content: center; height: 100vh"><div style="max-width: 700px; width: 100%; margin: 3rem"><story/></div></div>',
		}),
	],
} satisfies StoryObj<typeof MkChannelList>;

export const Directory = {
	...Default,
	args: {
		paginator: new PagedPaginator('channels/search', { params: { query: '' } }),
		directory: true,
	},
	parameters: {
		...Default.parameters,
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/channels/search', () => HttpResponse.json({
					items: [{
						...channel('frontend-community', '前端手记'),
						description: 'Vue、TypeScript 和开发过程中的发现。',
					}, {
						...channel('reading-community', '书影音客厅', null),
						description: '读书、电影和音乐，聊聊最近的感受。',
					}],
					total: 2,
					page: 1,
					pageSize: 20,
				})),
				http.post('/api/channels/recent-notes', async ({ request }) => {
					const { channelIds } = await request.json() as { channelIds: string[] };
					return HttpResponse.json(channelIds.map(channelId => ({
						channelId,
						notes: [{
							...note(`${channelId}-first`),
							text: '最近有什么值得分享的新发现？一起聊聊。',
							user: userLite('first-member', 'zhouyi', null, '周亦'),
						}, {
							...note(`${channelId}-second`),
							text: '比起快速得到结论，我更想听听大家各自的经历。',
							user: userLite('second-member', 'xiaoman', null, '小满'),
						}],
					})));
				}),
			],
		},
	},
} satisfies StoryObj<typeof MkChannelList>;
