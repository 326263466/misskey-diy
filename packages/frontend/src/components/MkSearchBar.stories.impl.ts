/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { ref } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import MkSearchBar from './MkSearchBar.vue';

export const Default = {
	render(args) {
		return {
			components: { MkSearchBar },
			setup: () => ({ query: ref(args.modelValue), args }),
			template: '<MkSearchBar v-bind="args" v-model="query"/>',
		};
	},
	args: { modelValue: 'Misskey', clearable: true },
} satisfies StoryObj<typeof MkSearchBar>;
