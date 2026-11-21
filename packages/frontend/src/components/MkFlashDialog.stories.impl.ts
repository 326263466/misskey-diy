/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { HttpResponse, delay, http } from 'msw';
import { action } from 'storybook/actions';
import { flash } from '../../.storybook/fakes.js';
import { commonHandlers } from '../../.storybook/mocks.js';
import MkFlashDialog from './MkFlashDialog.vue';

const shortApp = {
	...flash(),
	title: 'A small interactive app',
	script: '/// @ 1.2.1\nUi:render([Ui:C:text({text: "Ready to play"})])',
};
const formApp = {
	...shortApp,
	title: 'An app with enough fields to scroll within the window',
	script: `/// @ 1.2.1\nUi:render([\n${Array.from({ length: 14 }, (_, index) => `Ui:C:textInput({label: "Field ${index + 1}"})`).join('\n')}\n])`,
};

export const Default = {
	render(args) {
		return {
			components: { MkFlashDialog },
			setup: () => ({ args, closed: action('closed') }),
			template: '<MkFlashDialog v-bind="args" @closed="closed"/>',
		};
	},
	args: { flashId: shortApp.id, initialFlash: shortApp, useHistory: false },
	parameters: {
		layout: 'fullscreen',
		msw: { handlers: [...commonHandlers, http.post('/api/flash/show', () => HttpResponse.json(shortApp))] },
	},
} satisfies StoryObj<typeof MkFlashDialog>;

export const LongForm = {
	...Default,
	args: { ...Default.args, initialFlash: formApp },
	parameters: {
		...Default.parameters,
		msw: { handlers: [...commonHandlers, http.post('/api/flash/show', () => HttpResponse.json(formApp))] },
	},
} satisfies StoryObj<typeof MkFlashDialog>;

export const Loading = {
	...Default,
	parameters: {
		...Default.parameters,
		msw: { handlers: [...commonHandlers, http.post('/api/flash/show', async () => {
			await delay('infinite');
			return HttpResponse.json(shortApp);
		})] },
	},
} satisfies StoryObj<typeof MkFlashDialog>;

export const FailedLoad = {
	...Default,
	parameters: {
		...Default.parameters,
		msw: { handlers: [...commonHandlers, http.post('/api/flash/show', () => HttpResponse.json({
			error: { message: 'No such app.', code: 'NO_SUCH_FLASH', id: 'f0d34a1a-d29a-401d-90ba-1982122b5630' },
		}, { status: 404 }))] },
	},
} satisfies StoryObj<typeof MkFlashDialog>;
