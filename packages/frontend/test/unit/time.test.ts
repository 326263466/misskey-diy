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
		const view = render(component, { props: { time: origin.getTime() - seconds * 1000, origin, mode: 'relative' } });
		expect(view.container.textContent).toBe(expected());
	});

	describe.each([undefined, 'auto'] as const)('%s display mode', (mode) => {
		test.each([
			[604800000 - 1, () => i18n.tsx._ago.daysAgo({ n: 6 })],
			[-604800000 + 1, () => i18n.tsx._timeIn.days({ n: 7 })],
			[3600000, () => i18n.tsx._ago.hoursAgo({ n: 1 })],
			[-3600000, () => i18n.tsx._timeIn.hours({ n: 1 })],
		])('uses relative time below seven days for an offset of %s milliseconds', (milliseconds, expected) => {
			const view = render(component, { props: { time: origin.getTime() - milliseconds, origin, mode } });
			expect(view.container.textContent).toBe(expected());
		});

		test.each([
			604800000,
			604800000 + 1,
			-604800000,
			-604800000 - 1,
			2592000000,
			31536000000,
			-366 * 86400000,
		])('shows a date from seven days away for an offset of %s milliseconds', (milliseconds) => {
			const time = origin.getTime() - milliseconds;
			const view = render(component, { props: { time, origin, mode } });
			const element = view.container.querySelector('time')!;
			expect(element.textContent).toBe(dateOnlyFormat.format(time));
			expect(element.title).toBe(dateTimeFormat.format(time));
			expect(element.dateTime).toBe(new Date(time).toISOString());
		});
	});

	test('switches an open view to a date when the shared clock reaches seven days', async () => {
		clockNow.value = origin.getTime() + 604800000 - 1;
		const view = render(component, { props: { time: origin } });
		expect(view.container.textContent).toBe(i18n.tsx._ago.daysAgo({ n: 6 }));
		clockNow.value += 1;
		await nextTick();
		expect(view.container.textContent).toBe(dateOnlyFormat.format(origin));
	});

	test('switches a future date to relative time when it becomes less than seven days away', async () => {
		const time = origin.getTime() + 604800000;
		clockNow.value = origin.getTime();
		const view = render(component, { props: { time, mode: 'auto' } });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(time));
		clockNow.value += 1;
		await nextTick();
		expect(view.container.textContent).toBe(i18n.tsx._timeIn.days({ n: 7 }));
	});

	test('updates the automatic display when an existing view receives another timestamp', async () => {
		const oldTime = origin.getTime() - 31536000000;
		const view = render(component, { props: { time: oldTime, origin } });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(oldTime));
		await view.rerender({ time: origin.getTime() - 3600000 });
		expect(view.container.textContent).toBe(i18n.tsx._ago.hoursAgo({ n: 1 }));
		await view.rerender({ time: oldTime });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(oldTime));
	});

	test('honors explicit modes when switching an old timestamp between displays', async () => {
		const time = origin.getTime() - 31536000000;
		const view = render(component, { props: { time, origin } });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(time));
		await view.rerender({ mode: 'relative' });
		expect(view.container.textContent).toBe(i18n.tsx._ago.yearsAgo({ n: 1 }));
		await view.rerender({ mode: 'absolute' });
		expect(view.container.textContent).toBe(dateTimeFormat.format(time));
		await view.rerender({ mode: 'detail' });
		expect(view.container.textContent).toBe(`${dateTimeFormat.format(time)} (${i18n.tsx._ago.yearsAgo({ n: 1 })})`);
		await view.rerender({ mode: 'auto' });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(time));
	});

	test('keeps both absolute and relative time in old record details', () => {
		const messageTime = origin.getTime() - 31536000000;
		const view = render(component, { props: { time: messageTime, origin, mode: 'detail' } });
		expect(view.container.textContent).toBe(`${dateTimeFormat.format(messageTime)} (${i18n.tsx._ago.yearsAgo({ n: 1 })})`);
	});

	test.each(['absolute', 'detail'] as const)('preserves minute precision and a full timestamp tooltip in %s mode', (mode) => {
		const time = origin.getTime() - 31536000000;
		const view = render(component, { props: { time, origin, mode, precision: 'minute' } });
		const relative = mode === 'detail' ? ` (${i18n.tsx._ago.yearsAgo({ n: 1 })})` : '';
		expect(view.container.textContent).toBe(`${dateTimeMinuteFormat.format(time)}${relative}`);
		expect(view.container.querySelector('time')!.title).toBe(dateTimeFormat.format(time));
	});

	test('keeps explicit date-only displays and their full timestamp tooltip', () => {
		const view = render(component, { props: { time: origin, origin, mode: 'date' } });
		expect(view.container.textContent).toBe(dateOnlyFormat.format(origin));
		expect(view.container.querySelector('time')!.title).toBe(dateTimeFormat.format(origin));
	});

	test.each([null, 'invalid', new Date(NaN)])('handles invalid timestamps in the default mode: %s', (time) => {
		const view = render(component, { props: { time, origin } });
		const element = view.container.querySelector('time')!;
		expect(element.textContent).toBe(i18n.ts._ago.invalid);
		expect(element.hasAttribute('datetime')).toBe(false);
		expect(element.hasAttribute('title')).toBe(false);
	});

	test.each([null, 'invalid', new Date(NaN)])('handles invalid timestamps without formatting or throwing: %s', (messageTime) => {
		const view = render(component, { props: { time: messageTime, origin, mode: 'absolute', precision: 'minute' } });
		const element = view.container.querySelector('time')!;
		expect(element.textContent).toBe(i18n.ts._ago.invalid);
		expect(element.hasAttribute('datetime')).toBe(false);
		expect(element.hasAttribute('title')).toBe(false);
	});
});
