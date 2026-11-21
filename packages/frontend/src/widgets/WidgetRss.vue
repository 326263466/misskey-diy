<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="widgetProps.showHeader" data-testid="mkw-rss" class="mkw-rss">
	<template #icon><i class="ti ti-rss"></i></template>
	<template #header>RSS</template>
	<template #func="{ buttonStyleClass }"><button class="_button _iconButton" :class="buttonStyleClass" @click="configure"><i class="ti ti-settings"></i></button></template>

	<div class="ekmkgxbj">
		<div v-if="items.length > 0" :class="$style.feed">
			<a v-for="item in items" :key="item.link" :class="$style.item" :href="item.link" rel="nofollow noopener" target="_blank" :title="item.title">{{ item.title }}</a>
		</div>
		<MkLoading v-else-if="fetching"/>
		<MkError v-else-if="loadFailed" @retry="tick"/>
		<MkResult v-else type="empty"/>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { ref, watch, computed } from 'vue';
import * as Misskey from 'misskey-js';
import { url as base } from '@@/js/config.js';
import { useInterval } from '@@/js/use-interval.js';
import { tryParseUrl } from '@@/js/url.js';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import { i18n } from '@/i18n.js';
import MkContainer from '@/components/MkContainer.vue';

const name = 'rss';

const widgetPropsDef = {
	url: {
		type: 'string',
		label: i18n.ts._widgetOptions._rss.url,
		default: 'http://feeds.afpbb.com/rss/afpbb/afpbbnews',
		manualSave: true,
	},
	refreshIntervalSec: {
		type: 'number',
		label: i18n.ts._widgetOptions._rss.refreshIntervalSec,
		default: 60,
	},
	maxEntries: {
		type: 'number',
		label: i18n.ts._widgetOptions._rss.maxEntries,
		default: 15,
	},
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
		default: true,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure } = useWidgetPropsManager(name,
	widgetPropsDef,
	props,
	emit,
);

const rawItems = ref<Misskey.entities.FetchRssResponse['items']>([]);
const items = computed(() => rawItems.value.slice(0, widgetProps.maxEntries));
const fetching = ref(true);
const loadFailed = ref(false);
const fetchEndpoint = computed(() => {
	const url = new URL('/api/fetch-rss', base);
	url.searchParams.set('url', widgetProps.url);
	return url.toString();
});
let intervalClear: (() => void) | null | undefined = null;
let requestInProgress = false;

const tick = async () => {
	if (requestInProgress) return;
	requestInProgress = true;
	fetching.value = true;
	loadFailed.value = false;
	const endpoint = fetchEndpoint.value;
	try {
		const res = await window.fetch(endpoint, {});
		if (!res.ok) throw new Error('Failed to fetch RSS');
		const feed: Misskey.entities.FetchRssResponse = await res.json();
		if (!Array.isArray(feed.items)) throw new Error('Invalid RSS response');
		if (endpoint !== fetchEndpoint.value) return;
		rawItems.value = feed.items.filter((item) => {
			if (typeof item.link !== 'string' || !item.link.trim() || typeof item.title !== 'string' || !item.title.trim()) return false;
			const itemUrl = tryParseUrl(item.link, base);
			return itemUrl != null && ['http:', 'https:'].includes(itemUrl.protocol);
		});
	} catch {
		if (endpoint === fetchEndpoint.value) loadFailed.value = true;
	} finally {
		fetching.value = false;
		requestInProgress = false;
		// 配置在拉取时变化，旧响应不覆盖新订阅，并在当前请求结束后拉取新地址。
		if (endpoint !== fetchEndpoint.value) void tick();
	}
};

watch(fetchEndpoint, tick);
watch(() => widgetProps.refreshIntervalSec, () => {
	if (intervalClear != null) {
		intervalClear();
	}
	intervalClear = useInterval(tick, Math.max(10000, widgetProps.refreshIntervalSec * 1000), {
		immediate: true,
		afterMounted: true,
	});
}, { immediate: true });

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" module>
.feed {
	padding: 0;
	font-size: 0.9em;
}

.item {
	display: block;
	padding: 8px var(--MI-cardPadding, 18px);
	color: var(--MI_THEME-fg);
	white-space: nowrap;
	text-overflow: ellipsis;
	overflow: hidden;

	&:nth-child(even) {
		background: rgba(#000, 0.05);
	}
}
</style>
