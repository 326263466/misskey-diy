/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkWaitingDialog from './MkWaitingDialog.vue';
import { i18n } from '@/i18n.js';

export const Default = {
	render(args) {
		return {
			components: { MkWaitingDialog },
			setup: () => ({ args }),
			template: '<MkWaitingDialog v-bind="args" />',
		};
	},
	args: {
		success: false,
		showing: true,
		loadingVariant: 'bars',
	},
	parameters: {
		layout: 'fullscreen',
	},
} satisfies StoryObj<typeof MkWaitingDialog>;

export const WithText = {
	...Default,
	args: {
		...Default.args,
		text: i18n.ts.processing,
	},
} satisfies StoryObj<typeof MkWaitingDialog>;

export const PasskeyRegistration = {
	...Default,
	args: {
		...Default.args,
		text: i18n.ts._2fa.tapSecurityKey,
		loadingVariant: 'spinner',
	},
} satisfies StoryObj<typeof MkWaitingDialog>;

export const Success = {
	...Default,
	args: {
		...Default.args,
		success: true,
	},
} satisfies StoryObj<typeof MkWaitingDialog>;
