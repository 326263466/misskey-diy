<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @opened="focusSearch" @closed="emit('closed')">
	<section class="_dialogSurface" :class="$style.search" role="dialog" aria-modal="true" :aria-label="i18n.ts.search">
		<MkCloseButton :class="$style.searchClose" data-testid="modal-window-close" @click="close"/>
		<div>
			<div :class="$style.brand">
				<img v-if="instanceWordmarkUrl" :class="$style.brandLogo" :src="instanceWordmarkUrl" :alt="instance.name ?? i18n.ts.instance" loading="eager" fetchpriority="high" data-image-fade="off"/>
				<template v-else><img :src="instanceIconUrl" width="33" height="33" alt="" loading="eager" fetchpriority="high" data-image-fade="off"/><span>{{ instance.name ?? i18n.ts.instance }}</span></template>
			</div>
			<p :class="$style.searchHint">{{ i18n.ts._search.quickSearchHint }}</p>
			<form role="search" :aria-label="i18n.ts.search" @submit.prevent="submitSearch">
				<input ref="searchInput" v-model="query" :class="$style.searchInput" type="search" name="q" :aria-label="i18n.ts.search" :placeholder="i18n.ts._search.keywordPlaceholder" autocomplete="off" enterkeyhint="search" @compositionstart="composing = true" @compositionend="composing = false" @keydown.enter.prevent="onSearchEnter"/>
				<div :class="$style.searchActions"><button type="submit" class="_button" :class="$style.searchSubmit">{{ i18n.ts.search }}</button></div>
			</form>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { instanceIconUrl, instanceWordmarkUrl } from '@/utility/instance-branding.js';
import { mainRouter } from '@/router.js';

defineProps<{ returnFocusTo: HTMLElement | null }>();
const emit = defineEmits<{ closed: [] }>();
const modal = useTemplateRef('modal');
const searchInput = useTemplateRef('searchInput');
const query = ref('');
const composing = ref(false);

function focusSearch() {
	searchInput.value?.focus({ preventScroll: true });
}

function close() {
	modal.value?.close();
}

function onSearchEnter(event: KeyboardEvent) {
	if (!event.isComposing && event.keyCode !== 229) submitSearch();
}

function submitSearch() {
	const q = query.value.trim();
	if (composing.value || !q) return;
	mainRouter.pushByPath(`/search?${new URLSearchParams({ q, type: 'article' })}`);
	close();
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;
@use '@/styles/input.scss' as input;
@use '@/styles/window-header.scss' as window-header;

.search {
	@include dialog.surface;
	@include dialog.illustratedHeader;
	flex: none;
	box-sizing: border-box;
	margin: auto;
	overflow-y: auto;
	overscroll-behavior: contain;
	scrollbar-width: none;
	&::-webkit-scrollbar { display: none; }
	width: 440px;
	max-width: 95vw;
	max-height: calc(100dvh - 24px);
	padding: 32px 24px 24px;
	color: var(--MI_THEME-fg);
	box-shadow: 0 3px 10px var(--MI_THEME-shadow);
	font-size: 1em;
	line-height: 1.4;

	@media (max-width: 768px) {
		width: 320px;
		padding: 32px 20px 20px;
	}
}

.brand {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	height: 33px;
	font-size: 27px;
	line-height: 33px;
	img { flex: none; width: 33px; height: 33px; object-fit: contain; }
	img.brandLogo { width: auto; max-width: 100%; }
	span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
}

.searchClose {
	@include window-header.control;
	position: absolute;
	inset-block-start: 0;
	inset-inline-end: 0;
	width: var(--MI_THEME-headerHeight, 46px);
	height: var(--MI_THEME-headerHeight, 46px);

	@media (max-width: 500px) {
		width: var(--MI_THEME-headerHeightNarrow, 40px);
		height: var(--MI_THEME-headerHeightNarrow, 40px);
	}
}

.searchHint {
	margin: 20px 0;
	text-align: center;
	font-size: 1em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.searchInput {
	@include input.field;
	display: block;
	box-sizing: border-box;
	width: 100%;
	height: var(--MI-searchHeight, 40px);
	margin: 0;
	padding: 0 12px;
	border-radius: var(--MI-adminRadius, 6px);
	color: var(--MI_THEME-fg);
	font: inherit;
	&::placeholder { color: var(--MI_THEME-fgTransparentWeak); opacity: 1; }
}

.searchActions { margin-top: 16px; text-align: center; }
.searchSubmit {
	box-sizing: border-box;
	width: 104px;
	height: 38px;
	padding: 6px 24px;
	border: 1px solid transparent;
	border-radius: 4px;
	background: #e04a1c;
	color: #fff;
	font: inherit;
	line-height: 1.4;
	white-space: nowrap;
	transition: opacity .2s;
	&:active { opacity: .9; transform: translateY(1px); }
	@media (prefers-reduced-motion: reduce) { transition: none; }
}
</style>
