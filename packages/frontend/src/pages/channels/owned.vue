<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkStickyContainer>
	<template #header>
		<MkPageHeader hideTitle translucentOnScroll :class="$style.header">
			<template #content>
				<div :class="$style.filters" role="group" :aria-label="i18n.ts._channel.owned">
					<button v-for="option in filters" :key="option.value" type="button" class="_button" :class="[$style.filter, { [$style.active]: filter === option.value }]" :aria-pressed="filter === option.value" @click="filter = option.value">{{ option.label }}</button>
				</div>
			</template>
		</MkPageHeader>
	</template>
	<MkChannelList :key="filter" :paginator="filter === 'archived' ? archivedPaginator : ownedPaginator" directory inPageFooter/>
</MkStickyContainer>
</template>

<script lang="ts" setup>
import { markRaw, ref } from 'vue';
import MkChannelList from '@/components/MkChannelList.vue';
import { i18n } from '@/i18n.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const filter = ref<'active' | 'archived'>('active');
const filters = [{ value: 'active', label: i18n.ts._channel.unarchived }, { value: 'archived', label: i18n.ts.archived }] as const;

const ownedPaginator = markRaw(new PagedPaginator('channels/owned'));
const archivedPaginator = markRaw(new PagedPaginator('channels/owned', {
	params: { isArchived: true },
}));
</script>

<style lang="scss" module>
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
	white-space: nowrap;
	&.active { color: var(--MI_THEME-accent); background: var(--MI_THEME-accentedBg); }
	&:hover { color: var(--MI_THEME-accent); background: var(--MI_THEME-panelHighlight); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}
</style>
