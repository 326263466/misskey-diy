<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkStickyContainer v-if="paginator" :class="$style.root">
	<template #header>
		<MkPageHeader hideTitle translucentOnScroll :class="$style.header">
			<template #content>
				<div :class="$style.filters" role="group" :aria-label="i18n.ts.search">
					<button v-for="option in searchTypes" :key="option.value" type="button" class="_button" :class="[$style.filter, { [$style.active]: type === option.value }]" :title="option.label" :aria-pressed="type === option.value" @click="selectType(option.value)"><span>{{ option.label }}</span></button>
				</div>
			</template>
		</MkPageHeader>
	</template>

	<MkFoldableSection>
		<template #header>{{ i18n.ts.searchResult }}</template>
		<MkChannelList :paginator="paginator" directory inPageFooter/>
	</MkFoldableSection>
</MkStickyContainer>
<MkResult v-else type="empty" :text="i18n.ts._channel.searchPlaceholder"/>
</template>

<script lang="ts" setup>
import { markRaw, ref } from 'vue';
import MkChannelList from '@/components/MkChannelList.vue';
import MkFoldableSection from '@/components/MkFoldableSection.vue';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

type SearchType = 'nameAndDescription' | 'nameOnly';

// 搜索框在频道页外框中；这里按地址里的关键词和范围显示结果。
const props = defineProps<{
	query?: string;
	type?: string;
}>();

const router = useRouter();
const keyword = props.query?.trim() ?? '';
const type = ref<SearchType>(props.type === 'nameOnly' ? 'nameOnly' : 'nameAndDescription');
const searchTypes = [
	{ value: 'nameAndDescription', label: i18n.ts._channel.nameAndDescription },
	{ value: 'nameOnly', label: i18n.ts._channel.nameOnly },
] as const;

const paginator = keyword === '' ? null : markRaw(new PagedPaginator('channels/search', {
	params: {
		query: keyword,
		type: type.value,
	},
}));

function updateType() {
	if (keyword === '') return;
	router.replaceByPath(`/channels/search?q=${encodeURIComponent(keyword)}&type=${type.value}`);
}

function selectType(value: SearchType) {
	if (type.value === value) return;
	type.value = value;
	updateType();
}
</script>

<style lang="scss" module>
.root {
	width: 100%;
}

.header {
	:global([data-page-header]) > div { padding: 0; min-height: 0; }
}

.filters { display: flex; gap: 8px; }
.filter {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 76px;
	height: 30px;
	box-sizing: border-box;
	padding: 0 8px;
	border: 0;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 4%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fgTransparent);
	font-size: .9em;
	> span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	&.active { color: var(--MI_THEME-accent); background: var(--MI_THEME-accentedBg); }
	&:hover { color: var(--MI_THEME-accent); background: var(--MI_THEME-panelHighlight); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}
</style>
