<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<dl :class="$style.root" :aria-label="i18n.ts.statistics">
	<div v-for="card in cards" :key="card.key" :class="$style.card" :aria-busy="card.value == null && !card.failed">
		<dt :class="$style.label" :title="card.hint">
			<span>{{ card.label }}</span>
			<i :class="card.icon" aria-hidden="true"></i>
		</dt>
		<dd :class="[$style.value, { [$style.unavailable]: card.failed && card.value == null }]">
			<XNumber v-if="card.value != null" :value="card.value"/>
			<span v-else :aria-label="card.failed ? i18n.ts.unavailable : i18n.ts.loading">{{ card.failed ? i18n.ts.unavailable : '—' }}</span>
		</dd>
		<dd v-if="card.key === 'online'" :class="$style.growth">{{ card.hint }}</dd>
		<dd v-else :class="$style.growth" :title="todayHint">
			<span>{{ i18n.ts._dashboard.todayNew }}</span>
			<strong :class="{ [$style.increase]: card.today != null && card.today > 0 }">
				<XNumber v-if="card.today != null" :value="card.today" prefix="+" :duration="900"/>
				<template v-else>—</template>
			</strong>
		</dd>
	</div>
</dl>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type { entities } from 'misskey-js';
import { dateTimeFormat } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';
import XNumber from './overview.number.vue';

const props = defineProps<{
	stats: entities.AdminOverviewResponse | null;
	onlineCount: number | null;
	failed: boolean;
	onlineFailed: boolean;
}>();

const todayHint = computed(() => props.stats ? i18n.tsx._dashboard.todaySince({ time: dateTimeFormat.format(new Date(props.stats.dayStart)) }) : i18n.ts._dashboard.todayNew);
const cards = computed(() => [
	{ key: 'users', label: i18n.ts._dashboard.localUsers, icon: 'ti ti-users', value: props.stats?.usersCount, today: props.stats?.today.usersCount, failed: props.failed, hint: i18n.ts._dashboard.localUsersHint },
	{ key: 'notes', label: i18n.ts._dashboard.localNotes, icon: 'ti ti-pencil', value: props.stats?.notesCount, today: props.stats?.today.notesCount, failed: props.failed, hint: i18n.ts._dashboard.localNotesHint },
	{ key: 'articles', label: i18n.ts._dashboard.publicArticles, icon: 'ti ti-file-text', value: props.stats?.articlesCount, today: props.stats?.today.articlesCount, failed: props.failed, hint: i18n.ts._dashboard.publicArticlesHint },
	{ key: 'online', label: i18n.ts._dashboard.onlineUsers, icon: 'ti ti-user-check', value: props.onlineCount, today: undefined, failed: props.onlineFailed, hint: i18n.ts._dashboard.onlineUsersHint },
]);
</script>

<style lang="scss" module>
.root {
	--metric-valueSize: 2.05em;
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: var(--MI-cardGap);
	min-width: 0;
	margin: 0;
}

.card {
	display: grid;
	grid-template-rows: auto auto auto;
	gap: var(--MI-marginHalf);
	min-width: 0;
	padding: 16px 18px;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	overflow-wrap: anywhere;
}

.label {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--MI-marginHalf);
	color: var(--MI_THEME-fgTransparent);
	font-weight: 600;
	line-height: 1.45;

	> i {
		flex: none;
		color: var(--MI_THEME-accent);
		font-size: 1.15em;
	}
}

.value {
	margin: 0;
	color: var(--MI_THEME-fgHighlighted);
	font-size: var(--metric-valueSize);
	font-weight: 700;
	line-height: 1.2;
	font-variant-numeric: tabular-nums;

	&.unavailable {
		align-self: center;
		color: var(--MI_THEME-error);
		font-size: 1.2em;
	}
}

.growth {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: space-between;
	gap: 2px .5em;
	margin: 4px 0 0;
	padding-top: 10px;
	border-top: var(--MI-divider);
	color: var(--MI_THEME-fgTransparent);
	font-size: .9em;
	line-height: 1.45;

	> strong {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
}

.increase {
	color: color-mix(in srgb, var(--MI_THEME-fgHighlighted) 55%, var(--MI_THEME-accent));
}

@container (max-width: 52em) {
	.root {
		--metric-valueSize: 2em;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@container (max-width: 24em) {
	.root { grid-template-columns: minmax(0, 1fr); }
}
</style>
