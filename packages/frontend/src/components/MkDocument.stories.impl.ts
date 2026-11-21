/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import MkDocument from './MkDocument.vue';
import MkMarkdown from './MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import content from '@/content/usage-notes.md?raw';

export const Default = {
	render: args => ({
		components: { MkDocument, MkMarkdown },
		setup: () => ({ args, content }),
		template: '<MkDocument v-bind="args"><MkMarkdown :text="content"/></MkDocument>',
	}),
	args: { title: i18n.ts.basicNotesBeforeCreateAccount, version: '1.0', updatedAt: '2026-11-09' },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkDocument>;
