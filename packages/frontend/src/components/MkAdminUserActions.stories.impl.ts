/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { onBeforeUnmount } from 'vue';
import MkAdminUserActions from './MkAdminUserActions.vue';
import { ensureSignin } from '@/i.js';

export const Default = {
	render(args) {
		return {
			components: { MkAdminUserActions },
			setup() {
				const viewer = ensureSignin();
				const wasAdmin = viewer.isAdmin;
				viewer.isAdmin = true;
				onBeforeUnmount(() => { viewer.isAdmin = wasAdmin; });
				return { args };
			},
			template: '<div class="_adminScope"><MkAdminUserActions v-bind="args"/></div>',
		};
	},
	args: { user: { id: 'user', username: 'alice', host: null, isSuspended: false }, hasEditableRoles: true },
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkAdminUserActions>;

export const Suspended = {
	...Default,
	args: { ...Default.args, user: { ...Default.args.user, isSuspended: true } },
} satisfies StoryObj<typeof MkAdminUserActions>;
