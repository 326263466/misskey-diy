/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { onUnmounted } from 'vue';
import MkVisitorDashboard from './MkVisitorDashboard.vue';
import { instance } from '@/instance.js';

export const Default = {
	render(args) {
		return {
			components: { MkVisitorDashboard },
			setup() {
				const loginRequired = instance.loginRequired;
				instance.loginRequired = true;
				onUnmounted(() => { instance.loginRequired = loginRequired; });
				return { args };
			},
			template: '<MkVisitorDashboard v-bind="args"/>',
		};
	},
	args: { fullPage: false },
	parameters: { layout: 'padded' },
} satisfies StoryObj<typeof MkVisitorDashboard>;
