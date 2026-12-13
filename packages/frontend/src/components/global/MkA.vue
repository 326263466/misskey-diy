<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<a ref="el" :href="to" :target="documentLink ? '_blank' : target ?? undefined" :rel="linkRel" :class="[$style.root, active ? activeClass : null]" :aria-current="active ? 'page' : undefined" @click="nav" @auxclick.middle="modifiedClick" @contextmenu="onContextmenu">
	<slot></slot>
</a>
</template>

<script lang="ts">
import { url } from '@@/js/config.js';
import * as os from '@/os.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { i18n } from '@/i18n.js';
import { deviceKind } from '@/utility/device-kind.js';
import type { Router } from '@/router.js';
import type { MenuItem } from '@/types/menu.js';

export type MkABehavior = 'window' | 'browser' | null;

export function getLinkMenu(to: string, router: Router, options?: { plainCanvas?: boolean }): MenuItem[] {
	const items: MenuItem[] = [{
		type: 'label',
		text: to,
	}];
	if (deviceKind !== 'smartphone' && window.innerWidth > 500) items.push({
		icon: 'ti ti-app-window',
		text: i18n.ts.openInWindow,
		action: () => {
			os.closeMenus();
			os.pageWindow(to, options, router);
		},
	}, {
		icon: 'ti ti-player-eject',
		text: i18n.ts.openInCurrentPage,
		action: () => {
			os.closeMenus();
			router.pushByPath(to, 'forcePage');
		},
	});
	items.push({ type: 'divider' }, {
		icon: 'ti ti-external-link',
		text: i18n.ts.openInNewTab,
		action: () => {
			router.withEntryPermission(to, documentPath => os.openBrowserWindow(documentPath ?? to));
		},
	}, {
		icon: 'ti ti-link',
		text: i18n.ts.copyLink,
		action: () => {
			copyToClipboard(`${url}${to}`);
		},
	});
	return items;
}

</script>

<style lang="scss" module>
// 用户名链接悬停时不加下划线。
.root:has(> :global(._userName)):hover {
	text-decoration: none !important;
}
</style>

<script lang="ts" setup>
import { computed, inject, useTemplateRef } from 'vue';
import { useRouter } from '@/router.js';
import { isPublicDocumentLink } from '@/utility/public-document-link.js';

const props = withDefaults(defineProps<{
	to: string;
	target?: string | null;
	rel?: string | null;
	activeClass?: null | string;
	exact?: boolean;
	behavior?: MkABehavior;
}>(), {
	activeClass: null,
	exact: false,
	behavior: null,
});

const injectedBehavior = inject<MkABehavior>('linkNavigationBehavior', null);
const behavior = computed(() => props.behavior ?? injectedBehavior);
const isWindow = inject<boolean>('inWindow', false);
const plainCanvas = inject('pagePlainCanvas', false);

const el = useTemplateRef('el');

defineExpose({ $el: el });

const router = useRouter();
const documentLink = computed(() => isPublicDocumentLink(props.to));
const linkRel = computed(() => documentLink.value
	? [...new Set(['noopener', 'noreferrer', ...(props.rel?.match(/\S+/g) ?? [])])].join(' ')
	: props.rel ?? undefined);

const active = computed(() => {
	if (props.activeClass == null) return false;
	const targetPath = props.to.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
	const currentPath = router.currentRef.value._parsedRoute.fullPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
	// 同一父路由下的菜单必须区分实际地址，不能按路由名称一起选中。
	return currentPath === targetPath || (!props.exact && targetPath !== '/' && currentPath.startsWith(`${targetPath}/`));
});

function onContextmenu(ev: PointerEvent) {
	if (documentLink.value) return;
	ev.stopPropagation();
	const selection = window.getSelection();
	if (selection && selection.toString() !== '') return;
	os.contextMenu(getLinkMenu(props.to, router, { plainCanvas: plainCanvas || undefined }), ev);
}

function openWindow() {
	os.pageWindow(props.to, { plainCanvas: plainCanvas || undefined }, router);
}

function modifiedClick(ev: MouseEvent) {
	if (documentLink.value) return;
	const to = props.to;
	const allowed = router.checkEntryPermission(to);
	if (allowed === true) return;
	ev.preventDefault();
	void Promise.resolve(allowed).then(decision => {
		if (decision) void os.openBrowserWindow(decision === true ? to : decision.documentPath);
	});
}

function nav(ev: MouseEvent) {
	if (documentLink.value) return;
	if (ev.metaKey || ev.altKey || ev.ctrlKey) return modifiedClick(ev);
	ev.preventDefault();

	if (behavior.value === 'browser') {
		const to = props.to;
		router.withEntryPermission(to, documentPath => {
			if (isWindow) void os.openBrowserWindow(documentPath ?? to);
			else window.location.href = documentPath ?? to;
		}, !isWindow);
		return;
	}

	if ((behavior.value === 'window' || ev.shiftKey) && deviceKind !== 'smartphone' && window.innerWidth > 500) {
		return openWindow();
	}

	router.pushByPath(props.to);
}
</script>
