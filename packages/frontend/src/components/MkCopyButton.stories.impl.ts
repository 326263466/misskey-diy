/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import MkCopyButton from './MkCopyButton.vue';

export const Default = {
	render: args => ({ components: { MkCopyButton }, setup: () => ({ args }), template: '<MkCopyButton v-bind="args"/>' }),
	args: { text: 'Misskey' },
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkCopyButton>;

export const IconOnly = {
	...Default,
	args: { ...Default.args, iconOnly: true, textOnly: true },
} satisfies StoryObj<typeof MkCopyButton>;

export const TextOnly = {
	...Default,
	args: { ...Default.args, textOnly: true },
} satisfies StoryObj<typeof MkCopyButton>;
