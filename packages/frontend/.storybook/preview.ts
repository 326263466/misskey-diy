/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { FORCE_RE_RENDER, FORCE_REMOUNT } from '@storybook/core-events';
import { addons } from '@storybook/preview-api';
import { type Preview, setup } from '@storybook/vue3';
import { createHead } from '@unhead/vue/client';
import isChromatic from 'chromatic/isChromatic';
import { setupWorker } from 'msw/browser';
import { mswLoader } from 'msw-storybook-addon/csf3';
import { watch } from 'vue';
import { initializeImageFade } from '@@/js/image-fade.js';
import { userDetailed } from './fakes.js';
import { commonHandlers, onUnhandledFrame } from './mocks.js';
import themes from './themes.js';
import '../src/style.scss';
import 'virtual:tabler-icons.css';

const appInitialized = Symbol();

let lastStory: string | null = null;
let moduleInitialized = false;
let unobserve = () => {};
let misskeyOS = null;

function loadTheme(themeMaganer: typeof import('../src/theme')['themeManager']) {
	unobserve();
	const theme = themes[window.document.documentElement.dataset.misskeyTheme];
	if (theme) {
		themeMaganer.updateTheme(themes[window.document.documentElement.dataset.misskeyTheme]);
	} else {
		themeMaganer.updateTheme(themes['l-light']);
	}
	const observer = new MutationObserver((entries) => {
		for (const entry of entries) {
			if (entry.attributeName === 'data-misskey-theme') {
				const target = entry.target as HTMLElement;
				const theme = themes[target.dataset.misskeyTheme];
				if (theme) {
					themeMaganer.updateTheme(themes[target.dataset.misskeyTheme]);
				} else {
					target.removeAttribute('style');
				}
			}
		}
	});
	observer.observe(window.document.documentElement, {
		attributes: true,
		attributeFilter: ['data-misskey-theme'],
	});
	unobserve = () => observer.disconnect();
}

function initLocalStorage() {
	localStorage.clear();
	localStorage.setItem('account', JSON.stringify({
		...userDetailed(),
		policies: {},
	}));
}

initLocalStorage();
queueMicrotask(() => {
	Promise.all([
		import('../src/components/index.js'),
		import('../src/directives/index.js'),
		import('../src/widgets/index.js'),
		import('../src/theme.js'),
		import('../src/preferences.js'),
		import('../src/os.js'),
	]).then(([{ default: components }, { default: directives }, { default: widgets }, { themeManager }, { prefer }, os]) => {
		const imageFade = initializeImageFade({ animationsEnabled: () => prefer.s.animation });
		const stopImageFadeWatch = watch(prefer.r.animation, () => imageFade.refresh());
		import.meta.hot?.dispose(() => {
			stopImageFadeWatch();
			imageFade.disconnect();
		});
		setup((app) => {
			moduleInitialized = true;
			if (app[appInitialized]) {
				return;
			}
			app[appInitialized] = true;
			app.use(createHead());
			loadTheme(themeManager);
			components(app);
			directives(app);
			widgets(app);
			misskeyOS = os;
			if (isChromatic()) {
				prefer.commit('animation', false);
			}
		});
	});
});

const preview = {
	decorators: [
		(Story, context) => {
			if (lastStory === context.id) {
				lastStory = null;
			} else {
				lastStory = context.id;
				const channel = addons.getChannel();
				const resetIndexedDBPromise = globalThis.indexedDB?.databases
					? indexedDB.databases().then((r) => {
							for (let i = 0; i < r.length; i++) {
								indexedDB.deleteDatabase(r[i].name!);
							}
						}).catch(() => {})
					: Promise.resolve();
				const resetDefaultStorePromise = import('../src/store').then(({ store }) => {
						// @ts-expect-error Storybook 需要调用未公开在 Store 类型中的初始化方法。
					store.init();
				}).catch(() => {});
				Promise.all([resetIndexedDBPromise, resetDefaultStorePromise]).then(() => {
					initLocalStorage();
					channel.emit(FORCE_RE_RENDER, { storyId: context.id });
				});
			}
			const story = Story();
			if (!moduleInitialized) {
				const channel = addons.getChannel();
				(globalThis.requestIdleCallback || setTimeout)(() => {
					channel.emit(FORCE_REMOUNT, { storyId: context.id });
				});
			}
			return story;
		},
		(Story, context) => {
			return {
				setup() {
					return {
						context,
						popups: misskeyOS.popups,
					};
				},
				template:
					'<div id="misskey-popups" style="display: contents"><component :is="popup.component" v-for="popup in popups" :key="popup.id" v-bind="popup.props" v-on="popup.events"/></div>' +
					'<story />',
			};
		},
	],
	loaders: [mswLoader(async () => {
		const worker = setupWorker();
		await worker.start({ onUnhandledFrame });
		return worker;
	})],
	parameters: {
		controls: {
			exclude: /^__/,
		},
		msw: {
			handlers: commonHandlers,
		},
	},
} satisfies Preview;

export default preview;
