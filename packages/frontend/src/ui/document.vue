<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<KeepAlive>
	<StatusPage v-if="status != null" :status="status"/>
	<component :is="shell" v-else/>
</KeepAlive>
</template>

<script setup lang="ts">
import { computed, provide, shallowRef } from 'vue';
import { useHead } from '@unhead/vue';
import type { Component } from 'vue';
import type { PathResolvedResult } from '@/lib/nirax.js';
import type { Router } from '@/router.js';
import { DI } from '@/di.js';
import { isStandaloneNotFoundRoute } from '@/page.js';
import { StatusPage } from '@/router.definition.js';

const props = defineProps<{ shell: Component; router: Router }>();
const failedResource = shallowRef<{ route: PathResolvedResult; status: number }>();
provide(DI.router, props.router);
provide(DI.reportPageStatus, (source, status) => {
	// A route window has its own router and must never replace the main document.
	if (source !== props.router) return false;
	failedResource.value = { route: source.currentRef.value, status };
	return true;
});
const status = computed(() => {
	const route = props.router.currentRef.value;
	if (isStandaloneNotFoundRoute(route)) return 404;
	return failedResource.value?.route === route ? failedResource.value.status : undefined;
});
useHead(() => status.value != null ? {
	title: String(status.value),
	titleTemplate: () => String(status.value),
} : {}, { tagPriority: 'critical' });
</script>
