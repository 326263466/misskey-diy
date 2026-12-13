<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader>
	<div class="_pageBody" :class="[$style.root, { [$style.still]: !prefer.s.animation }]" :aria-busy="loading">
		<section class="_panel _card" :class="$style.hero">
			<div :class="$style.headRow">
				<div :class="$style.headLead">
					<span :class="$style.headIcon" aria-hidden="true"><i class="ti ti-trophy"></i></span>
					<div :class="$style.headText">
						<h1>{{ i18n.ts.communityRanking }}</h1>
						<p>{{ displayedTab.rule }} {{ i18n.ts._communityRanking.rule }}</p>
					</div>
				</div>
				<div v-if="$i" :class="[$style.myRankCard, { [$style.myRankPending]: loading && !ranking }]">
					<MkAvatar :user="$i" :link="false" imageOnly :class="$style.myAvatar"/>
					<div :class="$style.myRankBody">
						<span :class="$style.myRankLabel">{{ i18n.ts._communityRanking.myRank }}</span>
						<div :class="$style.myRankValue">
							<strong>{{ !activeRanking ? '—' : activeRanking.myRank ? i18n.tsx._communityRanking.rankLabel({ rank: activeRanking.myRank.rank }) : i18n.ts._communityRanking.notRanked }}</strong>
							<span v-if="activeRanking?.myRank" :class="$style.myScore">{{ formatValue(activeRanking.myRank.value, activeTab.key) }} {{ activeTab.unit }}</span>
						</div>
					</div>
				</div>
				<button v-else-if="!$i" type="button" class="_button" :class="$style.loginPrompt" @click="pleaseLogin({ message: '' })">
					<i class="ti ti-login-2" aria-hidden="true"></i>
					<span>{{ i18n.ts._communityRanking.signInPrompt }}</span>
				</button>
			</div>

			<div :class="$style.toolbar">
				<nav :class="$style.tabs" :aria-label="i18n.ts.communityRanking">
					<MkA v-for="tab in tabs" :key="tab.key" :to="`/community-ranking?type=${tab.key}`" :class="[$style.tab, { [$style.selected]: type === tab.key }]" :aria-current="type === tab.key ? 'page' : undefined">
						<i :class="['ti', tab.icon]" aria-hidden="true"></i>
						<span>{{ tab.title }}</span>
					</MkA>
				</nav>
				<div :class="$style.toolbarMeta">
					<MkA v-if="type === 'checkin'" to="/checkin" class="_link" :class="$style.checkinLink">
						<span>{{ i18n.ts._checkin.goCheckin }}</span>
						<i class="ti ti-chevron-right" aria-hidden="true"></i>
					</MkA>
					<time :datetime="activeRanking?.updatedAt" :class="[$style.updatedAt, { [$style.updatedAtHidden]: !activeRanking || !updatedAt }]">
						{{ activeRanking && updatedAt ? i18n.tsx._communityRanking.updatedAt({ time: updatedAt }) : '\u00A0' }}
					</time>
				</div>
			</div>
		</section>

		<MkPagination :paginator="paginator" :pullToRefresh="false">
			<template #loading>
				<section v-if="previousItems.length > 0" class="_panel _card" :class="[$style.board, $style.switching]" aria-hidden="true">
					<ol v-if="previousPodium.length > 0" :class="$style.podium">
						<li v-for="item in previousPodium" :key="item.user.id" :value="item.rank" :class="[$style.podiumItem, { [$style.podiumMe]: item.user.id === $i?.id }]" :data-rank="item.rank">
							<span :class="$style.podiumWatermark">0{{ item.rank }}</span>
							<div :class="$style.podiumUser">
								<span :class="$style.podiumAvatarWrap">
									<i v-if="item.rank === 1" class="ti ti-crown" :class="$style.podiumCrown" aria-hidden="true"></i>
									<span :class="$style.podiumAvatarRing">
										<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.podiumAvatar"/>
									</span>
									<span :class="$style.podiumMedal"><i class="ti ti-medal" aria-hidden="true"></i>{{ item.rank }}</span>
								</span>
								<span :class="$style.podiumIdentity">
									<MkUserName :user="item.user" :class="$style.podiumName"/>
									<span :class="$style.podiumHandle">@{{ item.user.username }}</span>
								</span>
							</div>
							<div :class="[$style.podiumScore, { [$style.points]: activeTab.key === 'points' }]">
								<i v-if="activeTab.key === 'points'" class="ti ti-coins" aria-hidden="true"></i>
								<b>{{ formatValue(item.value, activeTab.key) }}</b>
								<span>{{ activeTab.unit }}</span>
							</div>
							<div :class="$style.podiumStep"><span>{{ i18n.tsx._communityRanking.rankLabel({ rank: item.rank }) }}</span></div>
						</li>
					</ol>
					<ol v-if="previousRemaining.length > 0" :class="$style.list" start="4">
						<li v-for="item in previousRemaining" :key="item.user.id" :value="item.rank" :class="[$style.row, { [$style.me]: item.user.id === $i?.id }]">
							<span :class="[$style.rank, { [$style.topTen]: item.rank <= 10 }]">{{ item.rank }}</span>
							<div :class="$style.user">
								<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.avatar"/>
								<span :class="$style.userName">
									<MkUserName :user="item.user"/>
									<span :class="$style.username">@{{ item.user.username }}</span>
								</span>
							</div>
							<div :class="[$style.value, { [$style.points]: activeTab.key === 'points' }]">
								<i v-if="activeTab.key === 'points'" class="ti ti-coins" aria-hidden="true"></i>
								<b>{{ formatValue(item.value, activeTab.key) }}</b>
								<span>{{ activeTab.unit }}</span>
							</div>
						</li>
					</ol>
				</section>
				<div v-else class="_panel _card" :class="$style.stateCard"><MkLoading/></div>
			</template>
			<template #error="{ retry }">
				<div class="_panel _card" :class="$style.stateCard" role="alert">
					<i class="ti ti-alert-circle" :class="$style.errorIcon" aria-hidden="true"></i>
					<p>{{ i18n.ts._communityRanking.loadFailed }}</p>
					<button type="button" class="_textButton" :disabled="loading" @click="retry">{{ i18n.ts.retry }}</button>
				</div>
			</template>
			<template #empty>
				<div class="_panel _card" :class="$style.stateCard">
					<i class="ti ti-trophy" :class="$style.emptyIcon" aria-hidden="true"></i>
					<h2>{{ i18n.ts._communityRanking.noEntries }}</h2>
					<p>{{ i18n.ts._communityRanking.noEntriesDescription }}</p>
				</div>
			</template>
			<template #default>
				<section class="_panel _card" :class="$style.board">
					<ol v-if="podium.length > 0" :class="$style.podium" :aria-label="i18n.ts._communityRanking.podium">
						<li v-for="item in podium" :key="item.user.id" :value="item.rank" :class="[$style.podiumItem, { [$style.podiumMe]: item.user.id === $i?.id }]" :data-rank="item.rank">
							<span :class="$style.podiumWatermark" aria-hidden="true">0{{ item.rank }}</span>
							<MkA :to="userPage(item.user)" :class="$style.podiumUser">
								<span :class="$style.podiumAvatarWrap">
									<i v-if="item.rank === 1" class="ti ti-crown" :class="$style.podiumCrown" aria-hidden="true"></i>
									<span :class="$style.podiumAvatarRing">
										<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.podiumAvatar"/>
									</span>
									<span :class="$style.podiumMedal" :aria-label="i18n.tsx._communityRanking.rankLabel({ rank: item.rank })"><i class="ti ti-medal" aria-hidden="true"></i>{{ item.rank }}</span>
								</span>
								<span :class="$style.podiumIdentity">
									<MkUserName :user="item.user" :class="$style.podiumName"/>
									<span :class="$style.podiumHandle">@{{ item.user.username }}</span>
								</span>
							</MkA>
							<div :class="[$style.podiumScore, { [$style.points]: displayedTab.key === 'points' }]">
								<i v-if="displayedTab.key === 'points'" class="ti ti-coins" aria-hidden="true"></i>
								<b>{{ formatValue(item.value) }}</b>
								<span>{{ displayedTab.unit }}</span>
							</div>
							<div :class="$style.podiumStep" aria-hidden="true"><span>{{ i18n.tsx._communityRanking.rankLabel({ rank: item.rank }) }}</span></div>
						</li>
					</ol>
					<ol v-if="remaining.length > 0" :class="$style.list" start="4" :aria-label="displayedTab.title">
						<li v-for="item in remaining" :key="item.user.id" :value="item.rank" :class="[$style.row, { [$style.me]: item.user.id === $i?.id }]">
							<span :class="[$style.rank, { [$style.topTen]: item.rank <= 10 }]" :aria-label="i18n.tsx._communityRanking.rankLabel({ rank: item.rank })">{{ item.rank }}</span>
							<MkA :to="userPage(item.user)" :class="$style.user">
								<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.avatar"/>
								<span :class="$style.userName">
									<MkUserName :user="item.user"/>
									<span :class="$style.username">@{{ item.user.username }}</span>
								</span>
							</MkA>
							<div :class="[$style.value, { [$style.points]: displayedTab.key === 'points' }]">
								<i v-if="displayedTab.key === 'points'" class="ti ti-coins" aria-hidden="true"></i>
								<b>{{ formatValue(item.value) }}</b>
								<span>{{ displayedTab.unit }}</span>
							</div>
						</li>
					</ol>
				</section>
			</template>
		</MkPagination>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, onActivated, onDeactivated, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { dateTimeFormat, versatileLang } from '@@/js/intl-const.js';
import MkPagination from '@/components/MkPagination.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { userPage } from '@@/js/user.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { DI } from '@/di.js';
import { prefer } from '@/preferences.js';

const props = defineProps<{ type?: string }>();
const tabs = computed(() => [
	{ key: 'points' as const, title: i18n.ts._communityRanking.points, unit: i18n.ts._communityRanking.pointsUnit, rule: i18n.ts._communityRanking.pointsRule, icon: 'ti-coins' },
	{ key: 'replies' as const, title: i18n.ts._communityRanking.replies, unit: i18n.ts._communityRanking.repliesUnit, rule: i18n.ts._communityRanking.repliesRule, icon: 'ti-message-circle' },
	{ key: 'posts' as const, title: i18n.ts._communityRanking.posts, unit: i18n.ts._communityRanking.postsUnit, rule: i18n.ts._communityRanking.postsRule, icon: 'ti-pencil' },
	{ key: 'checkin' as const, title: i18n.ts._communityRanking.checkin, unit: i18n.ts._communityRanking.checkinUnit, rule: i18n.ts._communityRanking.checkinRule, icon: 'ti-calendar-check' },
	{ key: 'tips' as const, title: i18n.ts._communityRanking.tips, unit: i18n.ts._communityRanking.tipsUnit, rule: i18n.ts._communityRanking.tipsRule, icon: 'ti-heart-handshake' },
]);
const selectedTab = computed(() => tabs.value.find(tab => tab.key === props.type) ?? tabs.value[0]);
const type = computed(() => selectedTab.value.key);
const paginators = new Map<string, PagedPaginator<'users/ranking'>>();
const paginator = computed(() => {
	let saved = paginators.get(type.value);
	if (!saved) {
		const rankingType = type.value;
		saved = markRaw(new PagedPaginator('users/ranking', { computedParams: computed(() => ({ type: rankingType })) }));
		paginators.set(type.value, saved);
	}
	return saved;
});
const ranking = computed(() => paginator.value.response.value);
const lastLoadedPaginator = shallowRef<PagedPaginator<'users/ranking'> | null>(null);
watch([paginator, ranking], ([currentPaginator, currentRanking]) => {
	if (currentRanking) lastLoadedPaginator.value = currentPaginator;
}, { immediate: true });
const activeRanking = computed(() => ranking.value ?? lastLoadedPaginator.value?.response.value ?? null);
const activeTab = computed(() => tabs.value.find(tab => tab.key === activeRanking.value?.type) ?? selectedTab.value);
const displayedTab = computed(() => tabs.value.find(tab => tab.key === ranking.value?.type) ?? selectedTab.value);
const loading = computed(() => paginator.value.fetching.value);
const pageActive = inject(DI.pageActive, ref(true));
const podium = computed(() => paginator.value.items.value.filter(item => item.rank <= 3));
const remaining = computed(() => paginator.value.items.value.filter(item => item.rank > 3));
const previousItems = computed(() => lastLoadedPaginator.value?.items.value ?? []);
const previousPodium = computed(() => previousItems.value.filter(item => item.rank <= 3));
const previousRemaining = computed(() => previousItems.value.filter(item => item.rank > 3));
const numberFormat = new Intl.NumberFormat(versatileLang, { maximumFractionDigits: 2 });
const pointsFormat = new Intl.NumberFormat(versatileLang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const updatedAt = computed(() => activeRanking.value ? dateTimeFormat.format(new Date(activeRanking.value.updatedAt)) : '');
const active = ref(true);

function formatValue(value: number, tabKey = displayedTab.value.key) {
	return tabKey === 'points' ? pointsFormat.format(value) : numberFormat.format(value);
}

function refresh() {
	if (active.value && pageActive.value && window.document.visibilityState !== 'hidden' && !loading.value) void paginator.value.reload();
}

onMounted(() => { window.addEventListener('focus', refresh); });
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });
onUnmounted(() => { active.value = false; window.removeEventListener('focus', refresh); });

definePage(() => ({ title: i18n.ts.communityRanking, icon: 'ti ti-trophy' }));
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	max-width: var(--MI-pageWidth);
	margin-inline: auto;
}

.hero {
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 18px 22px 16px;
	background: var(--MI_THEME-panel);
}

.headRow {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 12px 18px;
}

.headLead {
	display: flex;
	align-items: center;
	gap: 14px;
	flex: 1 1 260px;
	min-width: 0;
}

.headIcon {
	flex-shrink: 0;
	display: grid;
	place-items: center;
	width: 40px;
	height: 40px;
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI-rankingGold) 13%, var(--MI_THEME-panel));
	color: var(--MI-rankingGold);
	font-size: 20px;
}

.headText {
	min-width: 0;

	h1 {
		margin: 0;
		color: var(--MI_THEME-fg);
		font-size: 21px;
		font-weight: 750;
		letter-spacing: -.3px;
		line-height: 1.3;
	}

	p {
		margin: 3px 0 0;
		color: color-mix(in srgb, var(--MI_THEME-fg) 68%, var(--MI_THEME-panel));
		font-size: 12.5px;
		line-height: 1.5;
	}
}

.myRankCard {
	display: inline-flex;
	align-items: center;
	gap: 10px;
	flex-shrink: 0;
	min-width: 196px;
	min-height: 48px;
	box-sizing: border-box;
	padding: 7px 14px 7px 9px;
	border: var(--MI-divider);
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 2.5%, var(--MI_THEME-panel));
	transition: opacity 140ms ease;
}

.myRankPending {
	opacity: .65;
}

.myAvatar {
	width: 34px;
	height: 34px;
	flex-shrink: 0;
}

.myRankBody {
	display: flex;
	flex-direction: column;
	gap: 1px;
	min-width: 0;
}

.myRankLabel {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 11px;
	line-height: 1.35;
}

.myRankValue {
	display: flex;
	align-items: baseline;
	gap: 8px;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;

	strong {
		color: var(--MI_THEME-accent);
		font-size: 14px;
		font-weight: 750;
	}
}

.myScore {
	padding-left: 8px;
	border-left: var(--MI-divider);
	color: var(--MI_THEME-fg);
	font-size: 12.5px;
	font-weight: 600;
}

.loginPrompt {
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-height: 36px;
	padding: 0 15px;
	border-radius: 999px;
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
	font-size: 13px;
	font-weight: 600;
	white-space: nowrap;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.toolbar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 10px 16px;
	padding-top: 14px;
	border-top: var(--MI-divider);
}

.tabs {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	max-width: 100%;
	padding: 4px;
	box-sizing: border-box;
	border-radius: 11px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 4.2%, var(--MI_THEME-panel));
	overflow-x: auto;
	scrollbar-width: none;
}

.tab {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	flex-shrink: 0;
	min-height: 33px;
	padding: 0 14px;
	border-radius: 8px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 13.5px;
	font-weight: 600;
	white-space: nowrap;
	transition: background-color 140ms ease, color 140ms ease;

	> i { font-size: 15px; }
	&:hover { color: var(--MI_THEME-fg); text-decoration: none; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }

	&.selected {
		background: var(--MI_THEME-panel);
		box-shadow: 0 1px 4px color-mix(in srgb, var(--MI_THEME-shadow) 22%, transparent);
		color: var(--MI_THEME-accent);
	}
}

.toolbarMeta {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 12px;
	min-height: 22px;
	margin-left: auto;
}

.checkinLink {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	font-size: 12.5px;
	font-weight: 600;
}

.updatedAt {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 12px;
	font-variant-numeric: tabular-nums;
	line-height: 22px;
}

.updatedAtHidden {
	visibility: hidden;
}

.board {
	overflow: clip;
	transition: opacity 150ms ease;
}

.switching {
	opacity: .55;
	pointer-events: none;
}

.stateCard {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-height: 280px;
	padding: 40px 20px;
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);

	h2 { margin: 4px 0 0; color: var(--MI_THEME-fg); font-size: 16px; }
	p { margin: 0; font-size: 13.5px; }
}

.emptyIcon,
.errorIcon {
	font-size: 32px;
}

.errorIcon {
	color: var(--MI_THEME-error);
}

.podium {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	align-items: end;
	gap: 14px;
	margin: 0;
	padding: 26px 24px 22px;
	background: var(--MI_THEME-panel);
	list-style: none;
}

.podium + .list {
	border-top: var(--MI-divider);
}

.podiumItem {
	--rankColor: var(--MI-rankingGold);
	--stepHeight: 34px;
	grid-row: 1;
	grid-column: 2;
	position: relative;
	isolation: isolate;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10px;
	min-width: 0;
	padding: 28px 14px 0;
	box-sizing: border-box;
	overflow: clip;
	border: 1px solid color-mix(in srgb, var(--rankColor) 36%, transparent);
	border-radius: 14px;
	background: var(--MI_THEME-panel);
	text-align: center;

	&::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 4px;
		background: var(--rankColor);
	}

	&[data-rank='2'] {
		--rankColor: var(--MI-rankingSilver);
		--stepHeight: 28px;
		grid-column: 1;
		padding-top: 20px;
	}

	&[data-rank='3'] {
		--rankColor: var(--MI-rankingBronze);
		--stepHeight: 24px;
		grid-column: 3;
		padding-top: 18px;
	}
}

.podiumWatermark {
	position: absolute;
	top: 10px;
	right: 14px;
	z-index: -1;
	color: var(--rankColor);
	font-size: 38px;
	font-weight: 850;
	font-variant-numeric: tabular-nums;
	line-height: 1;
	letter-spacing: -1.5px;
	opacity: .14;
	pointer-events: none;
	user-select: none;
}

.podiumMe {
	box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--MI_THEME-accent) 45%, transparent);
}

.podiumUser {
	display: flex;
	align-items: center;
	flex-direction: column;
	gap: 12px;
	width: 100%;
	min-width: 0;

	&:hover { text-decoration: none; color: var(--MI_THEME-accent); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 4px; border-radius: var(--MI-radius); }
}

.podiumAvatarWrap {
	position: relative;
	display: inline-flex;
	align-items: center;
	justify-content: center;
}

.podiumAvatarRing {
	display: block;
	padding: 3px;
	border: 2.5px solid var(--rankColor);
	border-radius: 50%;
	background: var(--MI_THEME-panel);
}

.podiumAvatar { display: block; width: 56px; height: 56px; }
.podiumItem[data-rank='1'] .podiumAvatar { width: 68px; height: 68px; }

.podiumCrown {
	position: absolute;
	bottom: calc(100% - 2px);
	left: 50%;
	transform: translateX(-50%) rotate(-5deg);
	color: var(--rankColor);
	font-size: 22px;
}

.podiumMedal {
	position: absolute;
	bottom: -8px;
	left: 50%;
	transform: translateX(-50%);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 2px;
	min-width: 30px;
	height: 21px;
	padding: 0 7px;
	box-sizing: border-box;
	border: 2px solid var(--MI_THEME-panel);
	border-radius: 999px;
	background: var(--rankColor);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 11px;
	font-weight: 800;
	font-variant-numeric: tabular-nums;
	line-height: 1;

	> i { font-size: 12px; }
}

.podiumStep {
	display: flex;
	align-items: center;
	justify-content: center;
	width: calc(100% + 28px);
	height: var(--stepHeight);
	margin-top: 4px;
	border-top: 1px solid color-mix(in srgb, var(--rankColor) 22%, transparent);
	background: color-mix(in srgb, var(--rankColor) 11%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--rankColor) 55%, var(--MI_THEME-fg));
	font-size: 11.5px;
	font-weight: 700;
	letter-spacing: .4px;
}

.podiumIdentity {
	display: flex;
	flex-direction: column;
	gap: 2px;
	max-width: 100%;
	min-width: 0;
}

.podiumName {
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 15px;
	font-weight: 700;
	line-height: 1.4;
}

.podiumHandle {
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: color-mix(in srgb, var(--MI_THEME-fg) 64%, var(--MI_THEME-panel));
	font-size: 12px;
	line-height: 1.35;
}

.podiumScore {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 4px;
	max-width: 100%;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;

	b { font-size: 15px; font-weight: 700; }
	span { flex-shrink: 0; font-size: 12px; color: var(--MI_THEME-fgTransparentWeak); }
}

// 积分与集市价格同样式：金币图标、强调色数字。
.points {
	color: var(--MI_THEME-accent);

	> i { display: inline-flex; align-items: center; flex-shrink: 0; line-height: 1; }
	b { font-weight: 750; }
	span { color: var(--MI_THEME-fgTransparentWeak); }
}

.list {
	margin: 0;
	padding: 0;
	list-style: none;
}

.row {
	position: relative;
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 13px 24px;
	background: var(--MI_THEME-panel);
	transition: background-color 140ms ease;

	& + & { border-top: var(--MI-divider); }
	&.me {
		background: color-mix(in srgb, var(--MI_THEME-accent) 6%, var(--MI_THEME-panel));
		box-shadow: inset 3px 0 0 var(--MI_THEME-accent);
	}

	&:is(:hover, :focus-within) {
		background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 65%, var(--MI_THEME-panel));
	}
}

.rank {
	display: inline-grid;
	place-items: center;
	flex: 0 0 28px;
	height: 28px;
	border-radius: 8px;
	font-size: 13.5px;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
	color: var(--MI_THEME-fgTransparentWeak);
}

.topTen {
	background: color-mix(in srgb, var(--MI_THEME-fg) 4.5%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
}

.user {
	display: flex;
	align-items: center;
	gap: 12px;
	min-width: 0;
	flex: 1;

	&:hover { text-decoration: none; color: inherit; }
}

.avatar { width: 40px; height: 40px; flex-shrink: 0; }
.userName { min-width: 0; font-size: 14px; font-weight: 650; }
.userName > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.username { margin-top: 1px; color: var(--MI_THEME-fgTransparentWeak); font-size: 12px; font-weight: normal; }

.value {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
	font-size: 14.5px;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;

	b { font-weight: 750; }
	span { flex-shrink: 0; color: var(--MI_THEME-fgTransparentWeak); font-size: 12.5px; }
}

.still .row,
.still .tab,
.still .board { transition: none; }

@media (prefers-reduced-motion: reduce) {
	.row,
	.tab,
	.board { transition: none; }
}

@container (max-width: 640px) {
	.hero {
		padding: var(--MI-cardPadding);
	}

	.myRankCard {
		width: 100%;
		box-sizing: border-box;
	}

	.podium {
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		padding: var(--MI-cardPadding);
	}

	.podiumItem,
	.podiumItem[data-rank='2'],
	.podiumItem[data-rank='3'] {
		grid-row: auto;
		grid-column: 1;
		flex-direction: row;
		justify-content: space-between;
		padding: 12px 14px;
		text-align: left;
	}

	.podiumWatermark,
	.podiumCrown,
	.podiumStep {
		display: none;
	}

	.podiumUser {
		flex-direction: row;
		flex: 1;
		gap: 12px;
	}

	.podiumAvatar,
	.podiumItem[data-rank='1'] .podiumAvatar {
		width: 44px;
		height: 44px;
	}

	.row {
		gap: 10px;
		padding-inline: var(--MI-cardPadding);
	}

	.avatar {
		width: 34px;
		height: 34px;
	}
}
</style>
