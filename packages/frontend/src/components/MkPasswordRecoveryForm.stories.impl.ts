/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { onBeforeUnmount } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import { action } from 'storybook/actions';
import { expect, within } from '@storybook/test';
import MkPasswordRecoveryForm from './MkPasswordRecoveryForm.vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';

type RecoverySettings = Pick<typeof instance, 'enableEmail'>;

export const EmailEnabled = {
	render(args) {
		return {
			components: { MkPasswordRecoveryForm },
			setup() {
				const previous = { enableEmail: instance.enableEmail };
				Object.assign(instance, args);
				onBeforeUnmount(() => Object.assign(instance, previous));
				return { onDone: action('done') };
			},
			template: '<div style="width: 360px; max-width: 100%;"><MkPasswordRecoveryForm @done="onDone"/></div>',
		};
	},
	async play({ canvasElement, args }) {
		const canvas = within(canvasElement);
		if (args.enableEmail) {
			expect(canvas.getByRole('textbox', { name: i18n.ts.username })).toBeRequired();
			expect(canvas.getByRole('textbox', { name: i18n.ts.emailAddress })).toBeRequired();
			expect(canvas.getByRole('button', { name: i18n.ts._forgotPassword.sendResetLink })).toBeEnabled();
		} else {
			expect(canvas.getByRole('status')).toHaveTextContent(i18n.ts._forgotPassword.notEnabled);
			expect(canvas.queryByRole('link')).toBeNull();
			expect(canvas.queryByRole('textbox')).toBeNull();
		}
	},
	args: { enableEmail: true },
	parameters: { layout: 'centered' },
} satisfies StoryObj<RecoverySettings>;

export const EmailDisabled = {
	...EmailEnabled,
	args: { enableEmail: false },
} satisfies StoryObj<RecoverySettings>;
