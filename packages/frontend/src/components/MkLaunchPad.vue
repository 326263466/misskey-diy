<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" v-slot="{ type, maxHeight }" :preferType="preferedModalType" :anchor="anchor" :transparentBg="true" :anchorElement="anchorElement" @click="modal?.close()" @closed="emit('closed')" @esc="modal?.close()">
	<div class="szkkfdyq _popup _shadow" :class="{ asDrawer: type === 'drawer' }" :style="{ maxHeight: maxHeight ? Math.min(maxHeight, 560) + 'px' : '' }">
		<div class="main">
			<template v-for="item in items" :key="item.text">
				<button v-if="item.action != null" v-click-anime type="button" class="_button item" @click="$event => { item.action!($event); close(); }">
					<i class="icon" :class="item.icon" aria-hidden="true"></i>
					<div class="text">{{ item.text }}</div>
					<span v-if="item.indicate && item.indicateValue" class="_indicateCounter indicatorWithValue">{{ item.indicateValue }}</span>
					<span v-else-if="item.indicate" class="indicator _blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</button>
				<MkA v-else-if="item.to != null" v-click-anime :to="item.to" class="item" activeClass="active" @click.passive="close()">
					<i class="icon" :class="item.icon" aria-hidden="true"></i>
					<div class="text">{{ item.text }}</div>
					<span v-if="item.indicate && item.indicateValue" class="_indicateCounter indicatorWithValue">{{ item.indicateValue }}</span>
					<span v-else-if="item.indicate" class="indicator _blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</MkA>
			</template>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import { navbarItemDef } from '@/navbar.js';
import { deviceKind } from '@/utility/device-kind.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	anchorElement?: HTMLElement | null;
	anchor?: { x: string; y: string; };
	excludedItems?: readonly string[];
	includeMenuItems?: boolean;
	preferredOrder?: readonly string[];
}>(), {
	anchorElement: null,
	anchor: () => ({ x: 'right', y: 'center' }),
	excludedItems: () => [],
	includeMenuItems: false,
	preferredOrder: () => [],
});

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const preferedModalType = (deviceKind === 'desktop' && props.anchorElement != null) ? 'popup' :
	deviceKind === 'smartphone' ? 'drawer' :
	'dialog';

const modal = useTemplateRef('modal');

const menu = prefer.s.menu;

const orderRanks = new Map(props.preferredOrder.map((key, index) => [key, index]));
const items = Object.keys(navbarItemDef).sort((first, second) => (orderRanks.get(first) ?? orderRanks.size) - (orderRanks.get(second) ?? orderRanks.size)).filter(key => (props.includeMenuItems || !menu.includes(key)) && !props.excludedItems.includes(key)).map(key => navbarItemDef[key]).filter(def => def.show == null ? true : def.show).map(def => ({
	type: def.to ? 'link' : 'button',
	text: def.title,
	icon: def.icon,
	to: def.to,
	action: def.action,
	indicate: def.indicated,
	indicateValue: def.indicateValue,
}));

function close() {
	modal.value?.close();
}
</script>

<style lang="scss" scoped>
@use '../styles/navigation-item.scss' as navigation-item;

.szkkfdyq {
	max-height: min(560px, calc(100dvh - var(--MI-pageGap) * 2));
	width: min(230px, calc(100vw - 32px));
	margin: auto;
	padding: 8px;
	box-sizing: border-box;
	overflow: auto;
	overscroll-behavior: contain;
	text-align: left;
	border-radius: var(--MI-radius);

	&.asDrawer {
		width: 100%;
		padding: var(--MI-cardPadding) var(--MI-cardPadding) max(env(safe-area-inset-bottom, 0px), var(--MI-cardPadding));
		border-radius: 24px;
		border-bottom-right-radius: 0;
		border-bottom-left-radius: 0;
		text-align: center;

		> .main > .item {
			min-height: var(--MI-mobileTouchTarget);
		}
	}

	> .main {
		display: flex;
		flex-direction: column;
		gap: 4px;

		> .item {
			@include navigation-item.item;
			justify-content: flex-start;

			&.active {
				@include navigation-item.active;
			}

			> .icon {
				@include navigation-item.icon;
			}

			> .text {
				min-width: 0;
				font-size: 1em;
				line-height: 1.5;
				overflow-wrap: anywhere;
				white-space: normal;
				text-align: left;
			}

			> .indicatorWithValue {
				flex-shrink: 0;
				margin-inline-start: auto;
				font-size: 10px;
			}

			> .indicator {
				position: absolute;
				top: 4px;
				right: 6px;
				color: var(--MI_THEME-indicator);
				font-size: 8px;
			}
		}
	}
}
</style>
