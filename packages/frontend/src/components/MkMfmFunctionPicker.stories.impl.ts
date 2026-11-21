/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { action } from 'storybook/actions';
import type { StoryObj } from '@storybook/vue3';
import MkMfmFunctionPicker from './MkMfmFunctionPicker.vue';

export const Default = {
	render(args) {
		return {
			components: { MkMfmFunctionPicker },
			setup() {
				return { args, choose: action('choose'), closed: action('closed') };
			},
			template: '<MkMfmFunctionPicker v-bind="args" @choose="choose" @closed="closed"/>',
		};
	},
	args: {},
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkMfmFunctionPicker>;
