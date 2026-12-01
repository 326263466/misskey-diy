/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import MkStatusTag from './MkStatusTag.vue';
import { i18n } from '@/i18n.js';

export const Default = {
	render(args) {
		return {
			components: { MkStatusTag },
			setup: () => ({ args, i18n }),
			template: '<MkStatusTag v-bind="args">{{ i18n.ts.enabled }}</MkStatusTag>',
		};
	},
	args: { type: 'success', icon: 'ti ti-check' },
} satisfies StoryObj<typeof MkStatusTag>;
