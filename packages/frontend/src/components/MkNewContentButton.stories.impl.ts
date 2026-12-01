/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { userLite } from '../../.storybook/fakes.js';
import MkNewContentButton from './MkNewContentButton.vue';
import { i18n } from '@/i18n.js';

const items = ['4', '3', '2', '1'].map(id => ({ id, user: userLite(id) }));

export const Default = {
	render(args) {
		return {
			components: { MkNewContentButton },
			setup: () => ({ args }),
			template: '<MkNewContentButton v-bind="args"/>',
		};
	},
	args: { items, formatLabel: i18n.tsx.showNNewContents },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkNewContentButton>;

export const One = { ...Default, args: { ...Default.args, items: items.slice(0, 1) } } satisfies StoryObj<typeof MkNewContentButton>;
export const Two = { ...Default, args: { ...Default.args, items: items.slice(0, 2) } } satisfies StoryObj<typeof MkNewContentButton>;
