/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { channel, note, userLite } from '../../.storybook/fakes.js';
import MkChannelPreview from './MkChannelPreview.vue';
export const Default = {
	render(args) {
		return {
			components: {
				MkChannelPreview,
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
			template: '<MkChannelPreview v-bind="props" />',
		};
	},
	args: {
		channel: channel(),
	},
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		() => ({
			template: '<div style="display: flex; align-items: center; justify-content: center; height: 100vh"><div style="max-width: 700px; width: 100%; margin: 3rem"><story/></div></div>',
		}),
	],
} satisfies StoryObj<typeof MkChannelPreview>;

const community = {
	...channel('frontend-community', '前端手记'),
	description: 'Vue、TypeScript、构建工具，以及那些踩过之后才明白的坑。',
	usersCount: 24,
	notesCount: 128,
	color: '#3b82f6',
};

const discussions = [{
	...note('discussion-one'),
	text: '把加载状态和空状态分开之后，用户终于知道页面有没有出问题了。',
	user: userLite('first-member', 'zhouyi', null, '周亦'),
}, {
	...note('discussion-two'),
	text: '分享一个能复用的 Vue 组件写法，欢迎带着具体场景来讨论。',
	user: userLite('second-member', 'xiaoman', null, '小满'),
}];

export const Directory = {
	...Default,
	args: { channel: community, directory: true, recentNotes: discussions },
} satisfies StoryObj<typeof MkChannelPreview>;

export const WithoutCover = {
	...Directory,
	args: { ...Directory.args, channel: { ...community, bannerUrl: null } },
} satisfies StoryObj<typeof MkChannelPreview>;

export const Empty = {
	...Directory,
	args: { ...Directory.args, recentNotes: [] },
} satisfies StoryObj<typeof MkChannelPreview>;

export const Loading = {
	...Empty,
	args: { ...Empty.args, discussionsState: 'loading' },
} satisfies StoryObj<typeof MkChannelPreview>;

export const LoadFailure = {
	...Empty,
	args: { ...Empty.args, discussionsState: 'error' },
} satisfies StoryObj<typeof MkChannelPreview>;

export const Sensitive = {
	...Directory,
	args: { ...Directory.args, channel: { ...community, isSensitive: true } },
} satisfies StoryObj<typeof MkChannelPreview>;

export const EditorPreview = {
	...Directory,
	args: { ...Directory.args, preview: true },
} satisfies StoryObj<typeof MkChannelPreview>;
