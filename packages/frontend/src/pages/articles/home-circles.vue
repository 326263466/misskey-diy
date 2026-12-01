<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section class="_panel _card" :class="$style.root" :aria-label="i18n.ts._homeCircles.quickAccess">
	<header :class="$style.header">
		<MkA to="/channels" :class="$style.all">{{ i18n.ts._homeCircles.all }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA>
	</header>
	<MkPagination :paginator="paginator" :paged="false" :showPagination="false" :pullToRefresh="false">
		<template #empty><MkResult type="empty" :text="i18n.ts._homeCircles.empty"/></template>
		<template #default="{ items }">
			<ul :class="$style.grid">
				<li v-for="circle in items" :key="circle.id">
					<MkA :to="`/channels/${circle.id}`" :class="$style.circle" :data-type="circle.listingType">
						<span :class="$style.avatar" aria-hidden="true">
							<img v-if="circle.bannerUrl && !circle.isSensitive && !circle.isMuting" :src="circle.bannerUrl" alt="" width="38" height="38" decoding="async"/>
							<i v-else :class="navigationIcons.channels"></i>
						</span>
						<span :class="$style.info">
							<span :class="$style.name"><Mfm :text="circle.name" plain nowrap/></span>
							<span :class="$style.counts"><span>{{ i18n.tsx._channel.usersCount({ n: count.format(circle.usersCount) }) }}</span><span>{{ i18n.tsx._channel.notesCount({ n: count.format(circle.notesCount) }) }}</span></span>
						</span>
						<MkChannelTypeBadge :type="circle.listingType" corner :class="$style.badge"/>
					</MkA>
				</li>
			</ul>
		</template>
	</MkPagination>
</section>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import { versatileLang } from '@@/js/intl-const.js';
import MkPagination from '@/components/MkPagination.vue';
import MkChannelTypeBadge from '@/components/MkChannelTypeBadge.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const paginator = markRaw(new PagedPaginator('channels/featured', { pageSize: 6 }));
const count = new Intl.NumberFormat(versatileLang, { notation: 'compact', maximumFractionDigits: 1 });
</script>

<style lang="scss" module>
.root {
	padding: 10px;
	container-type: inline-size;
}

.header {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	padding: 0 5px 10px;
}

.all {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	font-size: .9rem;
	font-weight: 400;
	color: var(--MI_THEME-fgTransparentWeak);
}

.grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 10px;
	list-style: none;
	margin: 0;
	padding: 0;
}

.circle {
	position: relative;
	display: flex;
	align-items: center;
	gap: 10px;
	height: 100%;
	min-height: 61px;
	padding: 10px;
	box-sizing: border-box;
	border: var(--MI-divider);
	border-radius: var(--MI-cardRadius);

	&[data-type="exclusive"] { --circle-label: var(--MI-circleExclusive); }
	&[data-type="paid"] { --circle-label: var(--MI-circlePaid); }
	&[data-type="exclusive"], &[data-type="paid"] {
		border-color: color-mix(in srgb, var(--circle-label) 30%, var(--MI_THEME-panel));
		padding-inline-end: 28px;
	}
	&:hover { background: var(--MI_THEME-panelHighlight); text-decoration: none; }
}

.badge {
	position: absolute;
	inset-block-start: 0;
	inset-inline-end: 0;
}

.all:focus-visible,
.circle:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }

.avatar {
	display: grid;
	place-items: center;
	flex: none;
	width: 38px;
	height: 38px;
	overflow: hidden;
	border-radius: 50%;
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
	font-size: 1.3rem;

	img { width: 100%; height: 100%; object-fit: cover; }
}

.info { display: grid; min-width: 0; gap: 1px; line-height: 1.4; }
.name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 1rem; font-weight: 400; }
.counts { display: flex; gap: .5em; flex-wrap: wrap; color: var(--MI_THEME-fgTransparent); font-size: .857rem; }
.counts > span { white-space: nowrap; }

@container (max-width: 580px) {
	.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.circle { gap: 8px; padding: 8px; }
	.avatar { width: 32px; height: 32px; }
}

@container (max-width: 315px) {
	.grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
