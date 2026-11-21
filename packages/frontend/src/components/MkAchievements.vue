<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<div class="_gaps_s" :class="{ [$style.card]: card }">
		<Teleport v-if="toolbarTarget == null || active" :to="toolbarTarget ?? 'body'" :disabled="toolbarTarget == null">
			<div ref="toolbarEl" :class="[$style.toolbar, { [$style.scrolled]: scrolled, [$style.inHeader]: toolbarTarget != null }]">
				<component :is="card && !hideTitle ? 'h1' : 'div'" :class="$style.count" :role="hideTitle ? 'group' : undefined" :aria-label="hideTitle ? i18n.ts.achievements : undefined">
					<template v-if="!hideTitle">
						<i class="ti ti-medal" aria-hidden="true"></i>
						<span>{{ i18n.ts.achievements }}</span>
					</template>
					<b>{{ unlockedCount }}</b><span :class="$style.countTotal">/ {{ totalCount }}</span>
				</component>
				<MkButton small :class="$style.sort" :aria-label="`${i18n.ts.sort}: ${sortLabel}`" aria-haspopup="menu" @click="selectSort">{{ sortLabel }} <i class="ti ti-chevron-down" aria-hidden="true"></i></MkButton>
			</div>
		</Teleport>
		<MkResult v-if="items.length === 0" type="empty" :page="card" :loading="achievements === null"/>
		<div v-else :class="$style.root">
			<div
				v-for="item in items"
				:key="item.name"
				class="_panel _card"
				:class="[$style.achievement, { [$style.locked]: item.unlockedAt == null }]"
				:role="isClickHere(item) ? 'button' : undefined"
				:tabindex="isClickHere(item) ? 0 : undefined"
				@click="isClickHere(item) && clickHere()"
				@keydown.enter="isClickHere(item) && clickHere()"
				@keydown.space.prevent="isClickHere(item) && clickHere()"
			>
				<div :class="$style.icon">
					<button
						v-if="item.unlockedAt != null"
						type="button"
						class="_button"
						:class="$style.iconButton"
						:aria-label="`${getAchievementTitle(item)} ${i18n.ts.details}`"
						aria-haspopup="dialog"
						@click.stop="openDetails(item, $event)"
					>
						<MkAchievementBadge :name="item.name"/>
					</button>
					<MkAchievementBadge v-else :name="item.name"/>
				</div>
				<div :class="$style.body">
					<div :class="$style.header">
						<span :class="$style.title">{{ getAchievementTitle(item) }}</span>
						<span v-if="item.unlockedAt != null" :class="$style.time">
							<time v-tooltip="new Date(item.unlockedAt).toLocaleString()">{{ new Date(item.unlockedAt).getFullYear() }}/{{ new Date(item.unlockedAt).getMonth() + 1 }}/{{ new Date(item.unlockedAt).getDate() }}</time>
						</span>
					</div>
					<div :class="$style.description">{{ withDescription ? getAchievementDescription(item) : '???' }}</div>
					<div v-if="withDescription && getAchievementFlavor(item) != null" :class="$style.flavor">{{ getAchievementFlavor(item) }}</div>
				</div>
			</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import { inject, onActivated, onDeactivated, onMounted, ref, computed, watch, useTemplateRef } from 'vue';
import MkAchievementBadge from '@/components/MkAchievementBadge.vue';
import MkAchievementDetailDialog from '@/components/MkAchievementDetailDialog.vue';
import MkButton from '@/components/MkButton.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getScrollContainer } from '@@/js/scroll.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { ACHIEVEMENT_TYPES, claimAchievement } from '@/utility/achievements.js';
import { DI } from '@/di.js';

type AchievementName = typeof ACHIEVEMENT_TYPES[number];

type AchievementItem = {
	name: AchievementName;
	unlockedAt: number | null;
};

type SortKey = 'newest' | 'oldest' | 'default';

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	withLocked?: boolean;
	withDescription?: boolean;
	card?: boolean;
	hideTitle?: boolean;
	toolbarTarget?: HTMLElement | null;
}>(), {
	withLocked: true,
	withDescription: true,
	card: false,
	hideTitle: false,
	toolbarTarget: null,
});

const achievements = ref<Misskey.entities.UsersAchievementsResponse | null>(null);
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });
const sortKey = ref<SortKey>('newest');

const sortOptions: { key: SortKey; title: string }[] = [
	{ key: 'newest', title: i18n.ts.descendingOrder },
	{ key: 'oldest', title: i18n.ts.ascendingOrder },
	{ key: 'default', title: i18n.ts.default },
];
const sortLabel = computed(() => sortOptions.find(option => option.key === sortKey.value)!.title);

function selectSort(ev: PointerEvent) {
	const closeRequested = ref(false);
	os.popupMenu(sortOptions.map(option => ({
		type: 'radioOption' as const,
		text: option.title,
		active: option.key === sortKey.value,
		action: () => {
			sortKey.value = option.key;
			closeRequested.value = true;
		},
	})), ev.currentTarget ?? ev.target, { closeRequested });
}

const unlockedAtMap = computed(() => {
	const map = new Map<AchievementName, number>();
	for (const achievement of achievements.value ?? []) {
		map.set(achievement.name as AchievementName, achievement.unlockedAt);
	}
	return map;
});

const totalCount = computed(() => ACHIEVEMENT_TYPES.length);
const unlockedCount = computed(() => ACHIEVEMENT_TYPES.filter(x => unlockedAtMap.value.has(x)).length);

const items = computed<AchievementItem[]>(() => {
	if (achievements.value == null) return [];
	const source = props.withLocked ? ACHIEVEMENT_TYPES : ACHIEVEMENT_TYPES.filter(x => unlockedAtMap.value.has(x));
	const list: AchievementItem[] = source.map(name => ({ name, unlockedAt: unlockedAtMap.value.get(name) ?? null }));
	if (sortKey.value === 'default') return list;

	// 未獲得の実績は日時を持たないので、昇順/降順いずれでも末尾に置く
	return list.sort((a, b) => {
		if (a.unlockedAt == null || b.unlockedAt == null) return (a.unlockedAt == null ? 1 : 0) - (b.unlockedAt == null ? 1 : 0);
		return sortKey.value === 'newest' ? b.unlockedAt - a.unlockedAt : a.unlockedAt - b.unlockedAt;
	});
});

function isClickHere(item: AchievementItem): boolean {
	return item.name === 'clickedClickHere' && item.unlockedAt == null;
}

function getAchievementTitle(item: AchievementItem): string {
	return i18n.ts._achievements._types[`_${item.name}`].title;
}

function getAchievementDescription(item: AchievementItem): string {
	return i18n.ts._achievements._types[`_${item.name}`].description;
}

function getAchievementFlavor(item: AchievementItem): string | null {
	const achievement = i18n.ts._achievements._types[`_${item.name}`];
	return 'flavor' in achievement ? achievement.flavor : null;
}

function openDetails(item: AchievementItem, ev: MouseEvent): void {
	if (item.unlockedAt == null) return;
	const { dispose } = os.popup(MkAchievementDetailDialog, {
		name: item.name,
		unlockedAt: item.unlockedAt,
		withDescription: props.withDescription,
		returnFocusTo: ev.currentTarget as HTMLElement,
	}, {
		closed: () => dispose(),
	});
}

function _fetch_() {
	misskeyApi('users/achievements', { userId: props.user.id }).then(res => {
		achievements.value = res;
	});
}

function clickHere() {
	claimAchievement('clickedClickHere');
	_fetch_();
}

const toolbarEl = useTemplateRef('toolbarEl');

const scrolled = ref(false);
let scrollContainer: HTMLElement | null = null;

function onToolbarScroll() {
	scrolled.value = (scrollContainer?.scrollTop ?? window.scrollY) > 4;
}

watch([toolbarEl, () => props.card], ([el, card], _previous, onCleanup) => {
	if (el == null || !card) {
		scrollContainer = null;
		scrolled.value = false;
		return;
	}
	scrollContainer = getScrollContainer(el);
	const target: EventTarget = scrollContainer ?? window;
	target.addEventListener('scroll', onToolbarScroll, { passive: true });
	onCleanup(() => target.removeEventListener('scroll', onToolbarScroll));
	onToolbarScroll();
}, { flush: 'post' });

onMounted(() => {
	_fetch_();
});
</script>

<style lang="scss" module>
@use "../styles/page-header.scss";

.toolbar {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px 12px;
	max-width: 100%;
}

.toolbar.inHeader {
	flex-wrap: nowrap;
	min-width: 0;
	font-size: 1em;
	white-space: nowrap;
	overflow-x: auto;
	overflow-y: hidden;
	overscroll-behavior-x: contain;
	scrollbar-width: none;

	&::-webkit-scrollbar { display: none; }

	.count,
	.sort {
		flex: none;
	}
}

.card {
	.toolbar {
		@include page-header.surface;
		background: var(--MI_THEME-panel);
		-webkit-backdrop-filter: none;
		backdrop-filter: none;
		position: sticky;
		top: var(--MI-stickyTop, 0px);
		z-index: 1;
		min-height: var(--height);
		padding: 0 var(--MI-pageToolbarInset, 16px);

		&.scrolled {
			background: color(from var(--MI_THEME-panel) srgb r g b / 0.75);
			-webkit-backdrop-filter: var(--MI-blur, blur(15px));
			backdrop-filter: var(--MI-blur, blur(15px));
		}
	}

	.count {
		margin: 0;
		font-weight: bold;
	}
}

.count {
	display: flex;
	align-items: baseline;
	gap: 6px;
	font-size: 1em;

	> b {
		color: var(--MI_THEME-accent);
	}
}

.countTotal {
	color: var(--MI_THEME-fgTransparentWeak);
}

.sort {
	@include page-header.control;
	margin-left: auto;
}

.root {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(25rem, 100%), 1fr));
	grid-gap: 12px;
}

.achievement {
	display: flex;
	padding: var(--MI-cardPadding);

	&.locked {
		.icon {
			filter: grayscale(1);
			opacity: 0.5;
		}

		.title,
		.description,
		.flavor {
			opacity: 0.6;
		}
	}
}

.icon {
	flex-shrink: 0;
	margin-right: 12px;
}

.iconButton {
	display: block;
	border-radius: 100%;

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 3px;
	}
}

.body {
	flex: 1;
	min-width: 0;
}

.header {
	margin-bottom: 8px;
	display: flex;
}

.title {
	font-weight: bold;
}

.time {
	margin-left: auto;
	color: var(--MI_THEME-fgTransparentWeak);
}

.flavor {
	color: var(--MI_THEME-fgTransparentWeak);
	transform: skewX(-15deg);
	margin-top: 8px;
}

.description {
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>
