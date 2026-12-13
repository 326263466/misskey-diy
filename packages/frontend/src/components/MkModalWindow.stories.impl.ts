/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import MkModalWindow from './MkModalWindow.vue';
import MkResult from './global/MkResult.vue';

export const Default = {
	render: args => ({ components: { MkModalWindow, MkResult }, setup: () => ({ args }), template: '<MkModalWindow v-bind="args"><template #header>People</template><MkResult type="empty"/></MkModalWindow>' }),
	args: { width: 400 },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkModalWindow>;

export const StableEmptyList = {
	...Default,
	render: args => ({ components: { MkModalWindow, MkResult }, setup: () => ({ args }), template: '<MkModalWindow v-bind="args"><template #header>People</template><div style="padding: var(--MI-cardPadding);"><MkResult type="empty" static style="padding: 0;"/></div></MkModalWindow>' }),
	args: { ...Default.args },
	async play({ canvasElement }) {
		const surface = await within(canvasElement).findByRole('dialog');
		const body = surface.lastElementChild as HTMLElement;
		await expect(body.clientHeight).toBe((body.firstElementChild as HTMLElement).offsetHeight);
	},
} satisfies StoryObj<typeof MkModalWindow>;

export const LongList = {
	...Default,
	render: args => ({ components: { MkModalWindow }, setup: () => ({ args }), template: '<MkModalWindow v-bind="args"><template #header>People</template><ol style="margin: 0;"><li v-for="number in 200" :key="number">Person {{ number }}</li></ol></MkModalWindow>' }),
	async play({ canvasElement }) {
		const surface = await within(canvasElement).findByRole('dialog');
		const list = within(surface).getByRole('list');
		const body = list.parentElement!;
		const overlay = surface.closest<HTMLElement>('._modalMotionContent')!;
		await expect(overlay.scrollHeight).toBe(overlay.clientHeight);
		const scroller = body.scrollHeight > body.clientHeight ? body : surface;
		await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
		scroller.scrollTop = scroller.scrollHeight;
		await expect(list.lastElementChild!.getBoundingClientRect().bottom).toBeLessThanOrEqual(surface.getBoundingClientRect().bottom + 1);
	},
} satisfies StoryObj<typeof MkModalWindow>;

export const ChangingContent = {
	...Default,
	render: args => ({
		components: { MkModalWindow },
		setup: () => ({ args, count: ref(1) }),
		template: '<MkModalWindow v-bind="args"><template #header>People</template><button @click="count = 10">Load people</button><p v-for="number in count" :key="number">Person {{ number }}</p></MkModalWindow>',
	}),
	async play({ canvasElement }) {
		const canvas = within(canvasElement);
		const surface = await canvas.findByRole('dialog');
		const height = surface.offsetHeight;
		await userEvent.click(canvas.getByRole('button', { name: 'Load people' }));
		await waitFor(() => expect(surface.offsetHeight).toBeGreaterThan(height));
		const overlay = surface.closest<HTMLElement>('._modalMotionContent')!;
		const expectedTop = Math.max(parseFloat(getComputedStyle(overlay).paddingTop), (overlay.clientHeight - surface.offsetHeight) / 2);
		await expect(surface.getBoundingClientRect().top - overlay.getBoundingClientRect().top).toBeCloseTo(expectedTop, 0);
	},
} satisfies StoryObj<typeof MkModalWindow>;

export const Loading = {
	...StableEmptyList,
	render: args => ({
		components: { MkModalWindow, MkResult },
		setup() {
			const loading = ref(true);
			let timer: number;
			onMounted(() => { timer = window.setTimeout(() => { loading.value = false; }, 800); });
			onBeforeUnmount(() => window.clearTimeout(timer));
			return { args, loading };
		},
		template: '<MkModalWindow v-bind="args" :loading="loading"><template #header>People</template><MkResult type="empty" static/></MkModalWindow>',
	}),
	args: { ...StableEmptyList.args, loading: true },
} satisfies StoryObj<typeof MkModalWindow>;
