/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { action } from 'storybook/actions';
import { onBeforeUnmount } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import MkPromotionBanner from './MkPromotionBanner.vue';
import { instance } from '@/instance.js';

export const Default = {
	render(args) {
		return {
			components: { MkPromotionBanner },
			setup() {
				return { args, closed: action('closed') };
			},
			template: '<MkPromotionBanner v-bind="args" @closed="closed"/>',
		};
	},
	args: {
		mode: 'member',
		appDownloadUrl: 'https://example.test/app',
		groupChatRoomId: 'main-room',
	},
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkPromotionBanner>;

export const Visitor = {
	...Default,
	args: {
		mode: 'visitor',
		appDownloadUrl: null,
	},
} satisfies StoryObj<typeof MkPromotionBanner>;

export const VisitorWithApp = {
	...Default,
	args: {
		mode: 'visitor',
		appDownloadUrl: 'https://example.test/app',
	},
} satisfies StoryObj<typeof MkPromotionBanner>;

export const Mobile = {
	...Default,
	parameters: {
		...Default.parameters,
		viewport: { defaultViewport: 'mobile1' },
	},
} satisfies StoryObj<typeof MkPromotionBanner>;

export const WithoutInstanceName = {
	...Default,
	decorators: [
		() => ({
			setup() {
				const originalName = instance.name;
				instance.name = null;
				onBeforeUnmount(() => { instance.name = originalName; });
			},
			template: '<story/>',
		}),
	],
} satisfies StoryObj<typeof MkPromotionBanner>;
