/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import MkModalWindow from './MkModalWindow.vue';
import MkLoading from './global/MkLoading.vue';
import MkResult from './global/MkResult.vue';

export const Default = {
	render: args => ({ components: { MkModalWindow, MkResult }, setup: () => ({ args }), template: '<MkModalWindow v-bind="args"><template #header>People</template><MkResult type="empty"/></MkModalWindow>' }),
	args: { width: 400, height: 480, autoHeight: true, closeButtonRight: true },
	parameters: { layout: 'fullscreen' },
} satisfies StoryObj<typeof MkModalWindow>;

export const StableEmptyList = {
	...Default,
	render: args => ({ components: { MkModalWindow, MkResult }, setup: () => ({ args }), template: '<MkModalWindow v-bind="args"><template #header>People</template><div style="padding: var(--MI-cardPadding);"><MkResult type="empty" static style="padding: 0;"/></div></MkModalWindow>' }),
	args: { ...Default.args },
} satisfies StoryObj<typeof MkModalWindow>;

export const Loading = {
	...StableEmptyList,
	render: args => ({
		components: { MkModalWindow, MkResult, MkLoading },
		setup() {
			const loading = ref(true);
			let timer: number;
			onMounted(() => { timer = window.setTimeout(() => { loading.value = false; }, 800); });
			onBeforeUnmount(() => window.clearTimeout(timer));
			return { args, loading };
		},
		template: '<MkModalWindow v-bind="args" :loading="loading"><template #header>People</template><MkLoading v-if="loading"/><MkResult v-else type="empty" static/></MkModalWindow>',
	}),
	args: { ...StableEmptyList.args, autoHeight: false, loading: true },
} satisfies StoryObj<typeof MkModalWindow>;
