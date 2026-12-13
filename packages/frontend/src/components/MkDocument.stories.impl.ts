/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import type { StoryObj } from '@storybook/vue3';
import { shallowRef } from 'vue';
import MkDocument from './MkDocument.vue';
import MkMarkdown from './MkMarkdown.vue';
import type { MarkdownHeading } from './MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import content from '@/content/terms-of-service.md?raw';

export const Default = {
	render: args => ({
		components: { MkDocument, MkMarkdown },
		setup: () => ({ args, content, headings: shallowRef<MarkdownHeading[]>([]) }),
		template: '<MkDocument v-bind="args" :headings="headings"><MkMarkdown :text="content" @catalog="headings = $event"/></MkDocument>',
	}),
	args: { title: i18n.ts._signup.userAgreement, version: '1.1', updatedAt: '2026-12-08' },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkDocument>;
