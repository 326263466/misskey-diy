/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkLoadingSpinner from './MkLoadingSpinner.vue';

export const Default = {
	render(args) {
		return {
			components: { MkLoadingSpinner },
			setup: () => ({ args }),
			template: '<MkLoadingSpinner v-bind="args" style="--size: 24px"/>',
		};
	},
	args: { static: false },
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkLoadingSpinner>;

export const Static = {
	...Default,
	args: { static: true },
} satisfies StoryObj<typeof MkLoadingSpinner>;
