/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { action } from 'storybook/actions';
import MkSigninDialog from './MkSigninDialog.vue';

export const Default = {
	render(args) {
		return {
			components: { MkSigninDialog },
			setup() {
				return { args, done: action('done'), closed: action('closed'), cancelled: action('cancelled'), recoveryDone: action('recoveryDone'), emailPending: action('emailPending') };
			},
			template: '<MkSigninDialog v-bind="args" @done="done" @closed="closed" @cancelled="cancelled" @recoveryDone="recoveryDone" @emailPending="emailPending"/>',
		};
	},
	args: { initialMode: 'signin', autoSet: false },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkSigninDialog>;

export const Signup = { ...Default, args: { ...Default.args, initialMode: 'signup' } } satisfies StoryObj<typeof MkSigninDialog>;
export const Recovery = { ...Default, args: { ...Default.args, initialMode: 'forgot-password' } } satisfies StoryObj<typeof MkSigninDialog>;
