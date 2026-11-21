<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageLayout _pageLayoutThreeColumnWidth">
	<div class="_pageContent">
		<NestedRouterView :initialRoute="initialRoute"/>
	</div>
</div>
</template>

<script setup lang="ts">
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';

const router = useRouter();
const initialRoute = router.current.route.path === '/play' ? router.current : router.resolve('/play')!;

definePage(() => ({
	title: i18n.ts.play,
	icon: 'ti ti-apps',
}));
</script>
