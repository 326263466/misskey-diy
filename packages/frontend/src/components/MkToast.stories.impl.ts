/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { onBeforeUnmount, onMounted } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import MkToast from './MkToast.vue';
import MkButton from './MkButton.vue';
import { i18n } from '@/i18n.js';
import { toast } from '@/os.js';

export const Default = {
	render(args) {
		return {
			components: { MkButton },
			setup() {
				let currentToast: ReturnType<typeof toast> | undefined;

				function showToast() {
					currentToast = toast(args.message, args.status);
				}

				onMounted(showToast);
				onBeforeUnmount(() => currentToast?.dispose());

				return { args, showToast };
			},
			template: '<MkButton @click="showToast">{{ args.message }}</MkButton>',
		};
	},
	args: {
		message: i18n.ts.copiedToClipboard,
	},
	parameters: {
		layout: 'fullscreen',
	},
} satisfies StoryObj<typeof MkToast>;

export const LongMessage = {
	...Default,
	args: {
		message: Array(8).fill(i18n.ts.copiedToClipboard).join('\n'),
	},
} satisfies StoryObj<typeof MkToast>;

export const Success = {
	...Default,
	args: {
		message: i18n.ts.saved,
		status: 'success',
	},
} satisfies StoryObj<typeof MkToast>;

export const Warning = {
	...Default,
	args: {
		message: i18n.ts.somethingHappened,
		status: 'warning',
	},
} satisfies StoryObj<typeof MkToast>;

export const Error = {
	...Default,
	args: {
		message: i18n.ts.somethingHappened,
		status: 'error',
	},
} satisfies StoryObj<typeof MkToast>;
