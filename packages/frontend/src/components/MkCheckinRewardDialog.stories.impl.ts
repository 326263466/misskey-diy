/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { action } from 'storybook/actions';
import type { StoryObj } from '@storybook/vue3';
import MkCheckinRewardDialog from './MkCheckinRewardDialog.vue';

export const Makeup = {
	render(args) {
		return {
			components: { MkCheckinRewardDialog },
			setup() {
				return { args, closed: action('closed') };
			},
			template: '<MkCheckinRewardDialog v-bind="args" @closed="closed" />',
		};
	},
	args: {
		kind: 'makeup',
		cards: 0,
		consecutiveDays: 3,
		date: '2026-11-02',
	},
	parameters: {
		layout: 'fullscreen',
	},
} satisfies StoryObj<typeof MkCheckinRewardDialog>;

export const Preview = {
	...Makeup,
	args: {
		kind: 'preview',
		cards: 1,
		date: '2026-11-11',
	},
} satisfies StoryObj<typeof MkCheckinRewardDialog>;
