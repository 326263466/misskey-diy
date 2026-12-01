/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import MkResult from './MkResult.vue';
import NotFound from '@/pages/not-found.vue';
import type { StoryObj } from '@storybook/vue3';
export const Default = {
	render(args) {
		return {
			components: {
				MkResult,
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
			template: '<MkResult v-bind="props" />',
		};
	},
	args: {
		type: 'empty',
		text: 'Lorem Ipsum',
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkResult>;
export const emptyWithNoText = {
	...Default,
	args: {
		...Default.args,
		text: undefined,
	},
} satisfies StoryObj<typeof MkResult>;
export const NarrowContainer = {
	...Default,
	render(args) {
		return {
			components: { MkResult },
			setup: () => ({ args }),
			template: '<div style="width: 200px;"><MkResult v-bind="args" /></div>',
		};
	},
} satisfies StoryObj<typeof MkResult>;
export const DialogContainer = {
	...Default,
	render(args) {
		return {
			components: { MkResult },
			setup: () => ({ args }),
			template: '<div style="width: min(352px, calc(100vw - 64px));"><MkResult v-bind="args" style="padding: 0; min-height: min(144px, 28dvh);" static /></div>',
		};
	},
} satisfies StoryObj<typeof MkResult>;
export const pageEmpty = {
	...Default,
	args: {
		...Default.args,
		page: true,
	},
	parameters: {
		layout: 'padded',
	},
} satisfies StoryObj<typeof MkResult>;
export const Loading = {
	...Default,
	args: {
		...Default.args,
		loading: true,
	},
} satisfies StoryObj<typeof MkResult>;
export const PageLoading = {
	...pageEmpty,
	args: {
		...pageEmpty.args,
		loading: true,
	},
} satisfies StoryObj<typeof MkResult>;
export const notFound = {
	...Default,
	args: {
		...Default.args,
		type: 'notFound',
	},
} satisfies StoryObj<typeof MkResult>;
export const pageNotFound = {
	render: () => ({ components: { NotFound }, template: '<NotFound/>' }),
	parameters: {
		layout: 'fullscreen',
	},
} satisfies StoryObj<typeof MkResult>;
export const errorType = {
	...Default,
	args: {
		...Default.args,
		type: 'error',
	},
} satisfies StoryObj<typeof MkResult>;
