<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.tabs, { [$style.centered]: props.centered }]">
	<div class="_tabList" :class="$style.tabsInner">
		<button
			v-for="t in tabs"
			:key="t.key"
			v-tooltip="t.iconOnly && t.key !== tab ? t.title : undefined"
			type="button"
			class="_button _tabUnderline"
			:class="[$style.tab, {
				[$style.active]: t.key != null && t.key === tab,
				_tabUnderlineAnimated: prefer.s.animation,
			}]"
			:aria-label="t.title"
			:aria-pressed="t.key != null && t.key === tab"
			@mousedown="(ev) => onTabMousedown(t, ev)"
			@click="(ev) => onTabClick(t, ev)"
		>
			<div :class="$style.tabInner">
				<i v-if="t.icon" :class="[$style.tabIcon, t.icon]"></i>
				<div
					v-if="!t.iconOnly || (!prefer.s.animation && t.key === tab)"
					:class="$style.tabTitle"
				>
					{{ t.title }}
				</div>
				<Transition v-else mode="in-out" v-bind="tabTitleTransition">
					<div v-show="t.key === tab" :class="[$style.tabTitle, $style.animate]">{{ t.title }}</div>
				</Transition>
			</div>
		</button>
	</div>
</div>
</template>

<script lang="ts">
export type Tab<K = string> = {
	key: K;
	onClick?: (ev: PointerEvent) => void;
	iconOnly?: boolean;
	title: string;
	icon?: string;
};
</script>

<script lang="ts" setup generic="const T extends Tab">
import { prefer } from '@/preferences.js';
import { tabTitleTransition } from '@/utility/tab-title-transition.js';

const props = withDefaults(defineProps<{
	tabs?: T[];
	centered?: boolean;
}>(), {
	tabs: () => ([] as T[]),
});

const emit = defineEmits<{
	(ev: 'tabClick', key: string): void;
}>();

const tab = defineModel<T['key']>('tab');

function onTabMousedown(selectedTab: Tab, ev: MouseEvent): void {
	// ユーザビリティの観点からmousedown時にはonClickは呼ばない
	if (ev.button === 0 && selectedTab.key && selectedTab.key !== tab.value) {
		tab.value = selectedTab.key;
	}
}

function onTabClick(t: Tab, ev: PointerEvent): void {
	emit('tabClick', t.key);

	if (t.onClick) {
		ev.preventDefault();
		ev.stopPropagation();
		t.onClick(ev);
	}

	if (t.key && t.key !== tab.value) {
		tab.value = t.key;
	}
}

</script>

<style lang="scss" module>
.tabs {
	--height: var(--MI-tabHeight);

	display: block;
	position: relative;
	margin: 0;
	height: var(--height);
	// 放在工具栏里时与同一行的按钮、搜索框同字号。
	font-size: var(--MI-toolbarFontSize, 85%);
	overflow-x: auto;
	overflow-y: hidden;
	scrollbar-width: none;

	&.centered {
		text-align: center;
	}
}

@container (max-width: 450px) {
	.tabs {
		font-size: var(--MI-toolbarFontSize, 80%);
	}
}

.tabsInner {
	display: inline-flex;
	height: var(--height);
	white-space: nowrap;
}

.tab {
	display: inline-block;
	position: relative;
	padding: 0;
	height: 100%;
	font-weight: normal;

	&.active {
		--MI-tabUnderlineOpacity: 1;
	}
}

.tabInner {
	display: flex;
	align-items: center;
	color: var(--MI_THEME-fg);
}

.tabIcon + .tabTitle {
	padding-left: 4px;
}

.tabTitle {
	overflow: hidden;

	&.animate {
		@media (prefers-reduced-motion: no-preference) {
			transition: width .15s ease, padding-left .15s ease;
		}
	}
}

</style>
