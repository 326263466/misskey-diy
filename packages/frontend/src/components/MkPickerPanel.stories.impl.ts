/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { StoryObj } from '@storybook/vue3';
import { i18n } from '@/i18n.js';
import MkPickerPanel from './MkPickerPanel.vue';

export const Default = {
	render: args => ({
		components: { MkPickerPanel },
		setup: () => ({ args, i18n }),
		template: '<MkPickerPanel v-bind="args">{{ i18n.ts._topics.empty }}</MkPickerPanel>',
	}),
	args: { label: i18n.ts._topics.title },
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkPickerPanel>;
