/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import MkAdminTable from './MkAdminTable.vue';
import { i18n } from '@/i18n.js';

export const Default = {
	render(args) {
		return {
			components: { MkAdminTable },
			setup: () => ({ args, i18n }),
			template: '<MkAdminTable v-bind="args"><tr><td>Misskey</td><td>{{ i18n.ts.enabled }}</td></tr></MkAdminTable>',
		};
	},
	args: { columns: [{ label: i18n.ts.name }, { label: i18n.ts.state }] },
} satisfies StoryObj<typeof MkAdminTable>;

export const Empty = { ...Default, args: { ...Default.args, empty: true } } satisfies StoryObj<typeof MkAdminTable>;
