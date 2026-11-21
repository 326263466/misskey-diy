/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { action } from 'storybook/actions';
import MkPostScheduleDialog from './MkPostScheduleDialog.vue';

export const Default = {
	render(args) {
		return {
			components: { MkPostScheduleDialog },
			setup: () => ({ args, done: action('done'), closed: action('closed') }),
			template: '<MkPostScheduleDialog v-bind="args" @done="done" @closed="closed"/>',
		};
	},
	args: {},
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkPostScheduleDialog>;

export const ExistingSchedule = {
	...Default,
	args: { initialValue: Date.now() + 24 * 60 * 60 * 1000 },
} satisfies StoryObj<typeof MkPostScheduleDialog>;

export const ExpiredSchedule = {
	...Default,
	args: { initialValue: Date.now() - 60 * 1000 },
} satisfies StoryObj<typeof MkPostScheduleDialog>;
