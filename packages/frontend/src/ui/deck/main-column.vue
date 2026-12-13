<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<XColumn
	v-if="prefer.s['deck.alwaysShowMainColumn'] || mainRouter.currentRoute.value.name !== 'index'"
	:column="column"
	:isStacked="isStacked"
	:handleScrollToTop="false"
	@headerClick="onHeaderClick"
>
	<template #header>
		<template v-if="pageMetadata">
			<i :class="pageMetadata.icon"></i> <Mfm v-if="pageMetadata.title" :text="pageMetadata.title" :plain="true" :nowrap="true" :author="pageMetadata.avatar ?? undefined" :emojiUrls="pageMetadata.avatar?.emojis"/>
		</template>
	</template>

	<div ref="rootEl" style="height: 100%;">
		<XStandaloneRoute :stacked="prefer.s['experimental.stackingRouterView']" @contextmenu.stop="onContextmenu"/>
	</div>
</XColumn>
</template>

<script lang="ts" setup>
import { provide, useTemplateRef, ref } from 'vue';
import { isLink } from '@@/js/is-link.js';
import { getScrollContainer } from '@@/js/scroll.js';
import XColumn from './column.vue';
import XStandaloneRoute from '../_common_/standalone-route.vue';
import type { Column } from '@/deck.js';
import type { PageMetadata } from '@/page.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { provideDocumentMetadata } from '@/page.js';
import { mainRouter } from '@/router.js';
import { prefer } from '@/preferences.js';
import { DI } from '@/di.js';

defineProps<{
	column: Column;
	isStacked: boolean;
}>();

const pageMetadata = ref<null | PageMetadata>(null);
const rootEl = useTemplateRef('rootEl');

provide(DI.router, mainRouter);
provideDocumentMetadata(pageMetadata, mainRouter);

/*
function back() {
	history.back();
}
*/
function onContextmenu(ev: PointerEvent) {
	if (!ev.target) return;

	if (isLink(ev.target as HTMLElement)) return;
	if (['INPUT', 'TEXTAREA', 'IMG', 'VIDEO', 'CANVAS'].includes((ev.target as HTMLElement).tagName) || (ev.target as HTMLElement).attributes.getNamedItem('contenteditable') != null) return;
	if (window.getSelection()?.toString() !== '') return;
	const path = mainRouter.currentRoute.value.path;
	os.contextMenu([{
		type: 'label',
		text: path,
	}, {
		icon: 'ti ti-window-maximize',
		text: i18n.ts.openInWindow,
		action: () => {
			os.pageWindow(path);
		},
	}], ev);
}

function onHeaderClick() {
	if (!rootEl.value) return;
	const activePage = (selector: string) => Array.from(rootEl.value!.querySelectorAll<HTMLElement>(selector)).find(el => el.getClientRects().length > 0 && !el.closest('[data-route-active="false"]'));
	const pageEl = activePage('._pageScrollable,._pageScrollableReversed') ?? activePage('._routeViewport');
	const scrollEl = pageEl ? getScrollContainer(pageEl) : null;
	if (scrollEl) {
		scrollEl.scrollTo({
			top: 0,
			behavior: 'smooth',
		});
	}
}
</script>
