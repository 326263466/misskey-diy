/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import isChromatic from 'chromatic/isChromatic';
import MkLoading from './MkLoading.vue';
export const Default = {
	render(args) {
		return {
			components: {
				MkLoading,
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
			template: '<MkLoading v-bind="props" />',
		};
	},
	args: {
		static: isChromatic(),
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkLoading>;
export const Inline = {
	...Default,
	args: {
		...Default.args,
		inline: true,
	},
} satisfies StoryObj<typeof MkLoading>;
export const Spinner = {
	...Default,
	args: { ...Default.args, variant: 'spinner' },
} satisfies StoryObj<typeof MkLoading>;
export const Colored = {
	...Default,
	args: {
		...Default.args,
		colored: true,
	},
} satisfies StoryObj<typeof MkLoading>;
export const Mini = {
	...Default,
	args: {
		...Default.args,
		mini: true,
	},
} satisfies StoryObj<typeof MkLoading>;
export const Em = {
	...Default,
	args: {
		...Default.args,
		em: true,
	},
} satisfies StoryObj<typeof MkLoading>;
export const Page = {
	...Default,
	args: {
		...Default.args,
		page: true,
	},
	parameters: {
		layout: 'padded',
	},
} satisfies StoryObj<typeof MkLoading>;
export const FullPage = {
	...Page,
	render(args) {
		return {
			components: { MkLoading },
			setup: () => ({ args }),
			template: '<div style="height: 60vh; container-type: size;"><MkLoading v-bind="args" /></div>',
		};
	},
	args: {
		...Page.args,
		fillHeight: true,
	},
} satisfies StoryObj<typeof MkLoading>;
