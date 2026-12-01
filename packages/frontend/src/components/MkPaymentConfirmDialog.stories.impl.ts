/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkPaymentConfirmDialog from './MkPaymentConfirmDialog.vue';

export const Default = {
	render: args => ({ components: { MkPaymentConfirmDialog }, setup: () => ({ args }), template: '<MkPaymentConfirmDialog v-bind="args"/>' }),
	args: { title: 'Community access', account: { id: 'viewer', username: 'alice' }, recipient: '@community', amount: 12.5, balance: 100, description: 'One payment grants reading and posting access.' },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkPaymentConfirmDialog>;

export const InsufficientBalance = {
	...Default, args: { ...Default.args, balance: 10 },
} satisfies StoryObj<typeof MkPaymentConfirmDialog>;

export const WithDetails = {
	...Default, args: { ...Default.args, title: 'Community merchandise', details: [{ label: 'Quantity', value: '2' }, { label: 'Delivery', value: 'Physical delivery' }] },
} satisfies StoryObj<typeof MkPaymentConfirmDialog>;
