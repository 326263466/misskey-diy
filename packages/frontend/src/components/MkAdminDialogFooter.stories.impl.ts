/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { StoryObj } from '@storybook/vue3';
import MkAdminDialogFooter from './MkAdminDialogFooter.vue';

export const Default = {
	render: args => ({
		components: { MkAdminDialogFooter },
		setup: () => ({ args }),
		template: '<MkAdminDialogFooter v-bind="args"/>',
	}),
} satisfies StoryObj<typeof MkAdminDialogFooter>;

export const Saving = { ...Default, args: { busy: true } } satisfies StoryObj<typeof MkAdminDialogFooter>;
