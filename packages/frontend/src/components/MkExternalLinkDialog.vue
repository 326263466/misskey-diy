<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="modal" :width="400" :height="600" autoHeight closeButtonRight zPriority="high" :returnFocusTo="returnFocusTo" :ariaDescribedby="descriptionId" @close="cancel" @closed="emit('closed')">
	<template #header>
		<i class="ti ti-alert-triangle" :class="$style.icon" aria-hidden="true"></i>
		{{ i18n.ts._externalLink.title }}
	</template>
	<div :class="$style.content">
		<section :class="$style.destination" class="_selectable" dir="ltr">
			<strong :class="$style.linkTitle">{{ displayTitle }}</strong>
			<p :class="$style.url">{{ url }}</p>
		</section>
		<p :id="descriptionId" :class="$style.description">{{ i18n.ts._externalLink.description }}</p>
	</div>
	<template #footer>
		<div :class="$style.actions">
			<MkButton type="a" :href="url" target="_blank" rel="nofollow noopener noreferrer" rounded @click="cancel">{{ i18n.ts._externalLink.continue }}<i class="ti ti-external-link" :class="$style.newTab" aria-hidden="true"></i></MkButton>
			<MkButton primary rounded autofocus @click="cancel">{{ i18n.ts._externalLink.stay }}</MkButton>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, useId, useTemplateRef } from 'vue';
import { i18n } from '@/i18n.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';

const props = defineProps<{
	url: string;
	linkTitle?: string;
	returnFocusTo?: HTMLElement;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const descriptionId = useId();
const host = computed(() => new URL(props.url).host);
const displayTitle = computed(() => props.linkTitle?.trim() || host.value);

function cancel(): void {
	modal.value?.close();
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.content {
	padding: var(--MI-cardPadding);
}

.icon {
	color: var(--MI_THEME-warn);
	margin-inline-end: var(--MI-marginHalf);
}

// 标题最多显示一行，地址最多显示两行；悬停仍可核对完整内容。
.destination {
	padding: 14px 16px;
	overflow-wrap: anywhere;
	unicode-bidi: isolate;
	background: color-mix(in srgb, var(--MI_THEME-panel) 62%, transparent);
	border-radius: calc(var(--MI-radius) * 0.85);
}

.linkTitle {
	display: block;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--MI_THEME-fgHighlighted);
	font-size: 1em;
	line-height: 1.5;
}

.url {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	margin: 4px 0 0;
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.82em;
	line-height: 1.55;
}

.description {
	margin: 14px 2px 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.9em;
	line-height: 1.6;
}

// 主按钮放在最右侧，默认焦点仍在“留在本站”。
.actions {
	@include dialog.actions;
}

.newTab {
	margin-left: 4px;
}
</style>
