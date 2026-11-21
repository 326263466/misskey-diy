/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { action } from 'storybook/actions';
import { flash } from '../../.storybook/fakes.js';
import MkFlashSourceDialog from './MkFlashSourceDialog.vue';

const shortApp = {
	...flash(),
	title: 'A short source example',
	script: '/// @ 1.2.1\nUi:render([Ui:C:text({text: "Ready to play"})])',
};

export const Default = {
	render(args) {
		return {
			components: { MkFlashSourceDialog },
			setup: () => ({ args, closed: action('closed'), edited: action('edit') }),
			template: '<MkFlashSourceDialog v-bind="args" @closed="closed" @edit="edited"/>',
		};
	},
	args: { flash: shortApp },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkFlashSourceDialog>;

export const LongSource = {
	...Default,
	args: {
		flash: {
			...shortApp,
			script: `/// @ 1.2.1\n${Array.from({ length: 90 }, (_, index) => `let message${index} = "${'A long line that should scroll horizontally. '.repeat(6)}"`).join('\n')}`,
		},
	},
} satisfies StoryObj<typeof MkFlashSourceDialog>;
