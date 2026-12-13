<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<time :datetime="datetime" :title="!invalid && (displayMode === 'relative' || displayMode === 'date' || precision === 'minute' || omitDateIfToday) ? absolute : undefined" :class="{ [$style.old1]: colored && (ago > 60 * 60 * 24 * 90), [$style.old2]: colored && (ago > 60 * 60 * 24 * 180) }">
	<template v-if="invalid">{{ i18n.ts._ago.invalid }}</template>
	<template v-else-if="displayMode === 'relative'">{{ relative }}</template>
	<template v-else-if="displayMode === 'absolute'">{{ displayAbsolute }}</template>
	<template v-else-if="displayMode === 'date'">{{ date }}</template>
	<template v-else-if="displayMode === 'detail'">{{ displayAbsolute }} ({{ relative }})</template>
</time>
</template>

<script lang="ts" setup>
import isChromatic from 'chromatic/isChromatic';
import { computed } from 'vue';
import { i18n } from '@/i18n.js';
import { dateOnlyFormat, dateTimeFormat, dateTimeMinuteFormat, timeOnlyFormat, timeOnlyMinuteFormat } from '@@/js/intl-const.js';
import { AUTO_TIME_DATE_THRESHOLD_SECONDS, parseTime, formatRelativeTime } from '@@/js/relative-time.js';
import { useLowresTime } from '@@/js/use-lowres-time.js';

const props = withDefaults(defineProps<{
	time: Date | string | number | null;
	origin?: Date | null;
	/** Auto switches from relative time to a date at seven days; relative always shows elapsed/remaining time. */
	mode?: 'auto' | 'relative' | 'absolute' | 'detail' | 'date';
	precision?: 'minute' | 'second';
	/** Hide the date in absolute/detail mode only when it is today in the local time zone. */
	omitDateIfToday?: boolean;
	colored?: boolean;
}>(), {
	origin: isChromatic() ? () => new Date('2023-04-01T00:00:00Z') : null,
	mode: 'auto',
	precision: 'second',
});

const _time = computed(() => parseTime(props.time));
const invalid = computed(() => Number.isNaN(_time.value));
const absolute = computed(() => (!invalid.value ? dateTimeFormat.format(_time.value) : i18n.ts._ago.invalid));
const displayAbsolute = computed(() => {
	if (invalid.value) return i18n.ts._ago.invalid;
	const timeOnly = props.omitDateIfToday && date.value === dateOnlyFormat.format(now.value);
	const formatter = props.precision === 'minute'
		? (timeOnly ? timeOnlyMinuteFormat : dateTimeMinuteFormat)
		: (timeOnly ? timeOnlyFormat : dateTimeFormat);
	return formatter.format(_time.value);
});
const datetime = computed(() => invalid.value ? undefined : new Date(_time.value).toISOString());
const date = computed(() => (!invalid.value ? dateOnlyFormat.format(_time.value) : i18n.ts._ago.invalid));

// 10秒ごとの再計算のたびに作り直さないよう、インスタンスごとに一度だけ作る
const relativeTimeLocale = {
	ago: i18n.tsx._ago,
	timeIn: i18n.tsx._timeIn,
	justNow: i18n.ts._ago.justNow,
};

const actualNow = useLowresTime();
const now = computed(() => (props.origin ? props.origin.getTime() : actualNow.value));

const ago = computed(() => (now.value - _time.value) / 1000/*ms*/);
const displayMode = computed(() => props.mode === 'auto'
	? (Math.abs(ago.value) >= AUTO_TIME_DATE_THRESHOLD_SECONDS ? 'date' : 'relative')
	: props.mode);

const relative = computed(() => {
	if (displayMode.value !== 'relative' && displayMode.value !== 'detail') return '';
	if (invalid.value) return i18n.ts._ago.invalid;
	return formatRelativeTime(ago.value, relativeTimeLocale);
});
</script>

<style lang="scss" module>
.old1 {
	color: var(--MI_THEME-warn);
}

.old1.old2 {
	color: var(--MI_THEME-error);
}
</style>
