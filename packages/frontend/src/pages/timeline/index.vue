<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="el" class="_pageBody" :class="[$style.root, { [$style.withSidebar]: !narrow }]">
	<aside v-if="!narrow" data-page-column :class="$style.aside">
		<MkA class="_pageNavigation _button" :class="[$style.item, $style.rankingCard]" to="/community-ranking">
			<i class="ti ti-trophy" :class="$style.rankingIcon" aria-hidden="true"></i>
			<span>{{ i18n.ts.communityRanking }}</span>
		</MkA>
		<MkContainer :class="$style.menu">
			<template #header>{{ i18n.ts._channel.featuredChannels }}</template>
			<template #func>
				<MkA :class="$style.more" to="/channels">{{ i18n.ts.more }}<i class="ti ti-chevron-right" aria-hidden="true"></i></MkA>
			</template>
			<nav v-if="channels.length > 0" :class="$style.channels" :aria-label="i18n.ts._channel.featuredChannels">
				<MkA v-for="channel in channels" :key="channel.id" :class="$style.channel" :to="`/channels/${channel.id}`">
					<span :class="$style.channelBody">
						<span :class="$style.channelNameRow">
							<span :class="$style.channelName"><Mfm :text="channel.name" :plain="true" :nowrap="true"/></span>
							<MkChannelTypeBadge :type="channel.listingType"/>
						</span>
						<span :class="$style.channelMeta">{{ i18n.tsx._channel.usersCount({ n: channel.usersCount }) }} · {{ i18n.tsx._channel.notesCount({ n: channel.notesCount }) }}</span>
					</span>
				</MkA>
			</nav>
			<MkError v-else-if="!fetching && loadFailed" @retry="fetchChannels"/>
			<MkResult v-else-if="!fetching" type="empty"/>
		</MkContainer>
	</aside>
	<div :class="$style.content">
		<NestedRouterView :initialRoute="initialRoute"/>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed, onActivated, ref, shallowRef, useTemplateRef } from 'vue';
import type * as Misskey from 'misskey-js';
import MkContainer from '@/components/MkContainer.vue';
import MkChannelTypeBadge from '@/components/MkChannelTypeBadge.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { store } from '@/store.js';
import { resolveTimelineTab } from '@/timelines.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { usePageNavigationNarrow } from '@/composables/use-page-navigation-narrow.js';

const CHANNEL_LIMIT = 5;

const router = useRouter();
const initialRoute = router.current.route.path === '/timeline' ? router.current : router.resolve('/timeline')!;
const currentRoute = shallowRef(initialRoute);
const el = useTemplateRef('el');
const narrow = usePageNavigationNarrow(el);

router.useListener('change', ({ resolved }) => {
	if (resolved.route.path === '/timeline') currentRoute.value = resolved;
});

const activeTab = computed(() => resolveTimelineTab(currentRoute.value.child?.props.get('initialTab'), store.r.tl.value.tab));

const channels = ref<Misskey.entities.Channel[]>([]);
const fetching = ref(false);
const loadFailed = ref(false);

// 热门频道随时间变化，返回页面时刷新前 5 项。
async function fetchChannels() {
	if (fetching.value) return;
	fetching.value = true;
	loadFailed.value = false;
	try {
		const featured = await misskeyApi('channels/featured', { page: 1, pageSize: CHANNEL_LIMIT });
		channels.value = featured.items;
	} catch {
		// 列表只是快捷入口，加载失败时保留上次结果
		loadFailed.value = true;
	} finally {
		fetching.value = false;
	}
}

void fetchChannels();
onActivated(fetchChannels);

definePage(() => ({
	title: i18n.ts.timeline,
	icon: activeTab.value === 'following' ? 'ti ti-home' : activeTab.value === 'latest' ? 'ti ti-clock' : 'ti ti-sparkles',
}));
</script>

<style lang="scss" module>
@use '../../styles/layout.scss' as layout;
.root {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	align-items: start;
	gap: var(--MI-columnGap, var(--MI-pageGap));
}

.withSidebar {
	grid-template-columns: var(--MI-pageNavigationWidth) minmax(0, 1fr);
}

.content {
	min-width: 0;
	container-type: inline-size;
}

.aside {
	@include layout.pageColumnScroll;
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	min-height: 0;

	> :global(._pageNavigation) {
		flex-shrink: 0;
		align-self: stretch;
		max-height: none;
		overflow: clip;
	}
}

.menu {
	flex-shrink: 0;
}

.item {
	display: flex;
	align-items: center;
	gap: 10px;
	box-sizing: border-box;
	border-radius: var(--MI-cardRadius);
	color: var(--MI_THEME-fg);

	&:hover {
		text-decoration: none;
		color: var(--MI_THEME-accent);
	}
}

.rankingCard {
	min-height: 56px;
	padding: 10px 20px;

	&,
	&:hover {
		background: var(--MI_THEME-panel);
	}
}

.rankingIcon {
	color: var(--MI_THEME-warn);
}

.channels {
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 6px;
}

.channel {
	display: block;
	min-width: 0;
	padding: 10px 12px;
	border-radius: var(--MI-radius);
	overflow: clip;
	color: var(--MI_THEME-fg);
	transition: background 0.15s ease;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.channelBody {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.channelNameRow {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
}

.channelName {
	display: block;
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 1em;
	line-height: 1.4;
}

.channelMeta {
	display: flex;
	align-items: center;
	min-width: 0;
	overflow: hidden;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .86em;
	line-height: 1.4;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.more {
	flex-shrink: 0;
	font-size: 13px;
	font-weight: normal;
	color: var(--MI_THEME-fgTransparentWeak);
	white-space: nowrap;
	background: transparent;

	&:hover {
		color: var(--MI_THEME-accent);
		text-decoration: none;
		background: transparent;
	}
}
</style>
