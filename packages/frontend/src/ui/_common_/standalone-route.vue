<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<StackingRouterView v-if="stacked" :viewportClass="pageClass"/>
<RouterView v-else :class="pageClass(mainRouter.currentRoute.value)"/>
</template>

<script setup lang="ts">
import { useCssModule } from 'vue';
import RouterView from '@/components/global/RouterView.vue';
import type { RouteDef } from '@/lib/nirax.js';
import { mainRouter } from '@/router.js';
import { guestEntrance } from '@/router.definition.js';

const props = defineProps<{
	stacked?: boolean;
	minimum?: boolean;
}>();
const styles = useCssModule();

function pageClass(route: RouteDef) {
	// 独立授权、验证子程序中，仅普通带页头的页面使用外壳间距。
	const hasPageLayout = (!props.minimum || ['/share', '/auth/:token'].includes(route.path))
		&& 'component' in route && route.component !== guestEntrance.component
		&& !['/admin', '/articles/new', '/articles/edit/:articleId'].includes(route.path);
	return hasPageLayout ? styles.page : undefined;
}
</script>

<style lang="scss" module>
@use '@/styles/layout.scss';

.page:global(._routeViewport) {
	--MI-pageScrollInset: var(--MI-pageEdgeGap);
	@include layout.routeViewport;
	@include layout.pageRouteEdges;
}
</style>
