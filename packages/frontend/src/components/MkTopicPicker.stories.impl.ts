/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { ref } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import { HttpResponse, http } from 'msw';
import { commonHandlers } from '../../.storybook/mocks.js';
import { topicKey } from '@/utility/topic-picker.js';
import MkTopicPicker from './MkTopicPicker.vue';

const tags = ['Misskey', 'Vue', '日常', 'Photography', '旅行', '今日の小さな発見をみんなにシェアする話題', '音楽', '開発', '読書', '料理'];
const trends = tags.map((tag, index) => {
	const chart = Array.from({ length: 20 }, (_, window) => Math.max(0, 28 - index * 2 - window + Math.round(Math.sin(window + index) * 4)));
	return { tag, chart, usersCount: Math.max(...chart), totalUsersCount: 840 - index * 67 };
});
export const Default = {
	render(args) {
		return {
			components: { MkTopicPicker },
			setup() {
				const selected = ref([...args.selected ?? []]);

				function choose(tag: string) { selected.value = [tag]; }

				function remove(tag: string) { selected.value = selected.value.filter(value => topicKey(value) !== topicKey(tag)); }

				return { args, selected, choose, remove };
			},
			template: '<MkTopicPicker v-bind="args" :selected="selected" @choose="choose" @remove="remove"/>',
		};
	},
	args: { selected: [] },
	parameters: {
		layout: 'fullscreen',
		msw: {
			handlers: [
				...commonHandlers,
				http.post('/api/hashtags/trend', () => HttpResponse.json(trends)),
				http.post('/api/hashtags/search', async ({ request }) => {
					const { query } = await request.json() as { query: string };
					return HttpResponse.json(tags.filter(tag => tag.toLowerCase().startsWith(query.toLowerCase())));
				}),
			],
		},
	},
} satisfies StoryObj<typeof MkTopicPicker>;
