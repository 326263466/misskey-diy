/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { action } from 'storybook/actions';
import type { StoryObj } from '@storybook/vue3';
import MkCloseButton from './MkCloseButton.vue';

export const Default = {
	render(args) {
		return {
			components: { MkCloseButton },
			setup() {
				return { args, onClick: action('click') };
			},
			template: '<MkCloseButton v-bind="args" @click="onClick"/>',
		};
	},
	args: {
		disabled: false,
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkCloseButton>;

export const Disabled = {
	...Default,
	args: { disabled: true },
} satisfies StoryObj<typeof MkCloseButton>;

export const WithShortcut = {
	...Default,
	render(args) {
		return {
			components: { MkCloseButton },
			setup() {
				return { args, onClick: action('click') };
			},
			template: '<MkCloseButton v-bind="args" style="width: auto; gap: 4px; padding: 8px" @click="onClick"><kbd aria-hidden="true">esc</kbd></MkCloseButton>',
		};
	},
} satisfies StoryObj<typeof MkCloseButton>;
