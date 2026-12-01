/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import { nextTick, ref } from 'vue';
import MkTime from '@/components/global/MkTime.vue';
import EmTime from '../../../frontend-embed/src/components/EmTime.vue';
import { dateOnlyFormat, dateTimeFormat, dateTimeMinuteFormat, timeOnlyMinuteFormat } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';

const clockNow = ref(0);
vi.mock('chromatic/isChromatic', () => ({ default: () => false }));
vi.mock('@@/js/use-lowres-time.js', () => ({ useLowresTime: () => clockNow }));

afterEach(cleanup);

describe('chat timestamps', () => {
	const origin = new Date(2026, 11, 1, 23, 59);

	test('shows only local hours and minutes for a message from earlier today', () => {
		const messageTime = new Date(2026, 11, 1, 0, 1, 25);
		const view = render(MkTime, { props: { time: messageTime.toISOString(), origin, mode: 'absolute', precision: 'minute', omitDateIfToday: true } });
		const element = view.container.querySelector('time')!;
		expect(element.textContent).toBe(timeOnlyMinuteFormat.format(messageTime));
		expect(element.title).toBe(dateTimeFormat.format(messageTime));
		expect(element.dateTime).toBe(messageTime.toISOString());
	});

	test.each([
		['previous day', new Date(2026, 11, 1, 0, 1), new Date(2026, 10, 30, 23, 59)],
		['previous year', new Date(2026, 0, 1, 0, 1), new Date(2025, 11, 31, 23, 59)],
		['same day of another month', origin, new Date(2026, 10, 1, 12, 30)],
		['next day', origin, new Date(2026, 11, 2, 0, 1)],
	])('includes year, month, day and time for the %s', (_, today, messageTime) => {
		const view = render(MkTime, { props: { time: messageTime.toISOString(), origin: today, mode: 'absolute', precision: 'minute', omitDateIfToday: true } });
		expect(view.container.textContent).toBe(dateTimeMinuteFormat.format(messageTime));
	});

	test('adds the date when an open conversation crosses local midnight', async () => {
		const messageTime = new Date(2026, 11, 1, 23, 59);
		clockNow.value = messageTime.getTime();
		const view = render(MkTime, { props: { time: messageTime, mode: 'absolute', precision: 'minute', omitDateIfToday: true } });
		expect(view.container.textContent).toBe(timeOnlyMinuteFormat.format(messageTime));
		clockNow.value = new Date(2026, 11, 2, 0, 0).getTime();
		await nextTick();
		expect(view.container.textContent).toBe(dateTimeMinuteFormat.format(messageTime));
	});

	test('updates when an existing message view receives another timestamp', async () => {
		const view = render(MkTime, { props: { time: origin, origin, mode: 'absolute', precision: 'minute', omitDateIfToday: true } });
		const previousDay = new Date(2026, 10, 30, 23, 59);
		await view.rerender({ time: previousDay });
		expect(view.container.textContent).toBe(dateTimeMinuteFormat.format(previousDay));
	});

	test('keeps a full date in other absolute timestamps, including today', () => {
		const view = render(MkTime, { props: { time: origin, origin, mode: 'absolute', precision: 'minute' } });
		expect(view.container.textContent).toBe(dateTimeMinuteFormat.format(origin));
	});

	test('keeps explicit date-only displays and their full timestamp tooltip', () => {
		const view = render(MkTime, { props: { time: origin, mode: 'date' } });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(origin));
		expect(view.container.querySelector('time')!.title).toBe(dateTimeFormat.format(origin));
	});
});

describe.each([
	['web', MkTime],
	['embed', EmTime],
] as const)('%s relative timestamps', (_, component) => {
	const origin = new Date(2026, 11, 1, 12, 0);

	test.each([
		[604800, () => i18n.tsx._ago.weeksAgo({ n: 1 })],
		[2592000, () => i18n.tsx._ago.monthsAgo({ n: 1 })],
		[31536000, () => i18n.tsx._ago.yearsAgo({ n: 1 })],
		[-8 * 86400, () => i18n.tsx._timeIn.weeks({ n: 1 })],
		[-366 * 86400, () => i18n.tsx._timeIn.years({ n: 1 })],
		[1.9 * 3600, () => i18n.tsx._ago.hoursAgo({ n: 1 })],
		[-60, () => i18n.tsx._timeIn.minutes({ n: 1 })],
		[-3600, () => i18n.tsx._timeIn.hours({ n: 1 })],
	])('preserves elapsed/remaining time for an offset of %s seconds', (seconds, expected) => {
		const view = render(component, { props: { time: origin.getTime() - seconds * 1000, origin } });
		expect(view.container.textContent).toBe(expected());
	});

	test('keeps both absolute and relative time in old record details', () => {
		const messageTime = origin.getTime() - 31536000000;
		const view = render(component, { props: { time: messageTime, origin, mode: 'detail' } });
		expect(view.container.textContent).toBe(`${dateTimeFormat.format(messageTime)} (${i18n.tsx._ago.yearsAgo({ n: 1 })})`);
	});

	test.each([null, 'invalid', new Date(NaN)])('handles invalid timestamps without formatting or throwing: %s', (messageTime) => {
		const view = render(component, { props: { time: messageTime, origin, mode: 'absolute', precision: 'minute' } });
		const element = view.container.querySelector('time')!;
		expect(element.textContent).toBe(i18n.ts._ago.invalid);
		expect(element.hasAttribute('datetime')).toBe(false);
		expect(element.hasAttribute('title')).toBe(false);
	});
});
