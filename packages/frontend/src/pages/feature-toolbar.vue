<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 功能页内容区顶部的常驻工具栏：左侧放搜索或排序，右侧放新建入口，切换左侧菜单时保持位置不变。 -->
<template>
<MkPageHeader hideTitle translucentOnScroll :class="$style.root">
	<template #content>
		<div v-if="$slots.default" :class="$style.main">
			<slot></slot>
		</div>
		<div v-if="$slots.actions" :class="$style.actions">
			<slot name="actions"></slot>
		</div>
	</template>
</MkPageHeader>
</template>

<script lang="ts" setup>
import MkPageHeader from '@/components/global/MkPageHeader.vue';

defineSlots<{
	default?: () => void;
	actions?: () => void;
}>();
</script>

<style lang="scss" module>
.root {
	--MI-toolbarFontSize: 1em;
}

.main {
	display: flex;
	flex: 1 1 220px;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px 16px;
	min-width: 0;
}

.actions {
	display: flex;
	flex-shrink: 0;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px;
	max-width: 100%;
	margin-left: auto;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>
