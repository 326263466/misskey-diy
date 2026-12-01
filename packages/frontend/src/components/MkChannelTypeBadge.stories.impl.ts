/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkChannelTypeBadge from './MkChannelTypeBadge.vue';

export const Default = {
	render(args) {
		return {
			components: { MkChannelTypeBadge },
			setup: () => ({ args }),
			template: '<MkChannelTypeBadge v-bind="args"/>',
		};
	},
	args: { type: 'exclusive', corner: false },
	argTypes: {
		type: { control: 'inline-radio', options: ['free', 'exclusive', 'paid'] },
	},
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkChannelTypeBadge>;

export const Free = {
	...Default,
	args: { ...Default.args, type: 'free' },
} satisfies StoryObj<typeof MkChannelTypeBadge>;

export const Exclusive = {
	...Default,
	args: { ...Default.args, type: 'exclusive' },
} satisfies StoryObj<typeof MkChannelTypeBadge>;

export const Paid = {
	...Default,
	args: { ...Default.args, type: 'paid' },
} satisfies StoryObj<typeof MkChannelTypeBadge>;

export const Corner = {
	...Exclusive,
	args: { ...Exclusive.args, corner: true },
} satisfies StoryObj<typeof MkChannelTypeBadge>;
