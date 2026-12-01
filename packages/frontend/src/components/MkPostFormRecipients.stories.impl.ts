/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { shallowRef } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import { userLite } from '../../.storybook/fakes.js';
import MkPostFormRecipients from './MkPostFormRecipients.vue';

export const Default = {
	args: { modelValue: [] },
	render: args => ({
		components: { MkPostFormRecipients },
		setup: () => ({ args, recipients: shallowRef(args.modelValue) }),
		template: '<MkPostFormRecipients v-bind="args" v-model="recipients"/>',
	}),
} satisfies StoryObj<typeof MkPostFormRecipients>;

export const Selected = {
	...Default,
	args: { modelValue: [userLite('local', 'alice', null), userLite('remote', 'alice', 'social.example')] },
} satisfies StoryObj<typeof MkPostFormRecipients>;

export const ReadOnly = {
	...Selected,
	args: { ...Selected.args, readOnly: true },
} satisfies StoryObj<typeof MkPostFormRecipients>;
