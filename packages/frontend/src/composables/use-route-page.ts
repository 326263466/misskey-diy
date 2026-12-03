/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, defineComponent, h, inject, onActivated, onDeactivated, onErrorCaptured, provide, ref, watch } from 'vue';
import type { Component } from 'vue';
import type { Router } from '@/router.js';
import type { PathResolvedResult } from '@/lib/nirax.js';
import { getRouteViewKey } from '@/lib/nirax.js';
import { DI } from '@/di.js';
import { getPageResourceStatus } from '@/page.js';

export const RoutePage = defineComponent((props: {
	router: Router;
	resolved: PathResolvedResult;
	component: Component | string;
	viewKey: string;
	depth: number;
}) => {
	const parentActive = inject(DI.pageActive, ref(true));
	const activated = ref(true);
	const createdNavigation = props.router.navigationRef.value;
	const active = computed(() => {
		if (!parentActive.value || !activated.value) return false;
		let current: PathResolvedResult | undefined = props.router.currentRef.value;
		for (let depth = 0; depth < props.depth; depth++) current = current?.child;
		return current != null && current.route.path === props.resolved.route.path && getRouteViewKey(current, props.router.navigationRef.value.entryId) === props.viewKey;
	});
	provide(DI.pageActive, active);
	const reportStatus = inject(DI.reportPageStatus, null);
	const setupStatus = ref<number>();
	onErrorCaptured((error, source) => {
		// Some route components await their primary read in setup. Descendant widgets
		// and subsequent actions have their own error handling.
		if (!reportStatus || !active.value || !source || source.$.isMounted) return;
		const page = props.component;
		if (source.$.type !== page && !(typeof page === 'object' && '__asyncResolved' in page && page.__asyncResolved === source.$.type)) return;
		const status = getPageResourceStatus(error);
		if (status != null && reportStatus(props.router, status)) {
			setupStatus.value = status;
			return false;
		}
		return undefined;
	});
	// A rejected setup cannot run again just because its cached history entry reactivated.
	watch(active, visible => {
		if (visible && setupStatus.value != null) reportStatus?.(props.router, setupStatus.value);
	});
	provide(DI.pageHistoryRestoring, computed(() => active.value && props.router.navigationRef.value.type === 'traverse'
		&& props.router.navigationRef.value !== createdNavigation));
	onActivated(() => { activated.value = true; });
	onDeactivated(() => { activated.value = false; });
	return () => h('div', { inert: !active.value, 'data-route-active': active.value ? 'true' : 'false', style: { display: 'contents' } }, [
		h(props.component, Object.fromEntries(props.resolved.props)),
	]);
}, { name: 'RoutePage', props: ['router', 'resolved', 'component', 'viewKey', 'depth'] });
