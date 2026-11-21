/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { nextTick } from 'vue';
import type * as Misskey from 'misskey-js';
import BubbleLobby from '@/pages/drop-and-fusion.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({ api: vi.fn() }));

// Keep the real lobby setup and interactions; rendering the game scene and
// shared controls is independent from ranking requests and entering a round.
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApiGet: mocks.api }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/pages/game-detail-shell.vue', () => ({ default: {
	template: '<main aria-label="Bubble lobby"><slot name="actions"/><slot/><slot name="secondary"/></main>',
} }));
vi.mock('@/pages/drop-and-fusion.game.vue', () => ({ default: {
	props: ['gameMode', 'mute'],
	emits: ['end'],
	template: '<section aria-label="Active round"><span data-testid="round-mode">{{ gameMode }}</span><span data-testid="round-mute">{{ mute }}</span><button @click="$emit(\'end\')">Finish round</button></section>',
} }));
vi.mock('@/components/MkButton.vue', () => ({ default: {
	emits: ['click'],
	template: '<button @click="$emit(\'click\', $event)"><slot/></button>',
} }));
vi.mock('@/components/MkSelect.vue', () => ({ default: {
	props: ['items', 'modelValue'],
	emits: ['update:modelValue'],
	template: '<label><slot name="label"/><select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :key="item.value" :value="item.value">{{ item.label }}</option></select></label>',
} }));
vi.mock('@/components/MkSwitch.vue', () => ({ default: {
	props: ['modelValue'],
	emits: ['update:modelValue'],
	template: '<label><input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)"/><slot name="label"/></label>',
} }));

type Ranking = Misskey.entities.BubbleGameRankingResponse;

function ranking(username: string, score: number): Ranking {
	return [{
		id: `${username}-record`,
		score,
		user: {
			id: username, username, name: null, host: null,
			avatarUrl: `/${username}.png`, avatarBlurhash: null,
			avatarDecorations: [], emojis: {}, onlineStatus: 'unknown',
		},
	}];
}

function renderLobby() {
	return render(BubbleLobby, {
		global: {
			stubs: {
				Transition: true,
				MkAvatar: { template: '<span/>' },
				MkUserName: { props: ['user'], template: '<span>{{ user.username }}</span>' },
				MkLoading: { template: '<p role="status">Loading ranking</p>' },
			},
		},
	});
}

beforeEach(() => {
	mocks.api.mockReset();
	mocks.api.mockResolvedValue([]);
});
afterEach(cleanup);

describe('bubble game detail lobby', () => {
	test('a previous mode resolving late cannot replace the current ranking or its units', async () => {
		const normal = Promise.withResolvers<Ranking>();
		const yen = Promise.withResolvers<Ranking>();
		mocks.api.mockReturnValueOnce(normal.promise).mockReturnValueOnce(yen.promise);
		const view = renderLobby();
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('bubble-game/ranking', { gameMode: 'normal' });
		expect(view.getByText('Loading ranking')).toBeTruthy();

		await fireEvent.update(view.getByRole('combobox', { name: i18n.ts._gameDetail.gameMode }), 'yen');
		expect(mocks.api).toHaveBeenLastCalledWith('bubble-game/ranking', { gameMode: 'yen' });
		yen.resolve(ranking('current-yen-player', 230));
		await view.findByText('current-yen-player');

		normal.resolve(ranking('stale-normal-player', 999));
		await normal.promise;
		await nextTick();
		const row = view.getByText('current-yen-player').closest('li')!;
		expect(row.textContent).toContain('230');
		expect(row.textContent).toContain('円');
		expect(view.queryByText('stale-normal-player')).toBeNull();
		expect(view.queryByText(i18n.ts._gameDetail.rankingFailed)).toBeNull();
	});

	test('a previous mode failing late cannot turn a loaded ranking into an error', async () => {
		const normal = Promise.withResolvers<Ranking>();
		mocks.api.mockReturnValueOnce(normal.promise).mockResolvedValueOnce(ranking('square-player', 120));
		const view = renderLobby();
		await fireEvent.update(view.getByRole('combobox', { name: i18n.ts._gameDetail.gameMode }), 'square');
		await view.findByText('square-player');

		normal.reject(new Error('Previous request failed'));
		await Promise.resolve();
		await nextTick();
		expect(view.getByText('square-player')).toBeTruthy();
		expect(view.queryByText(i18n.ts._gameDetail.rankingFailed)).toBeNull();
		expect(view.queryByRole('button', { name: i18n.ts.retry })).toBeNull();
	});

	test.each(['scores', 'empty'] as const)('a failed ranking can be retried and displays %s', async result => {
		const retried = Promise.withResolvers<Ranking>();
		mocks.api.mockRejectedValueOnce(new Error('Ranking unavailable')).mockReturnValueOnce(retried.promise);
		const view = renderLobby();
		await view.findByText(i18n.ts._gameDetail.rankingFailed);
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.retry }));
		expect(mocks.api).toHaveBeenCalledTimes(2);
		expect(mocks.api).toHaveBeenLastCalledWith('bubble-game/ranking', { gameMode: 'normal' });
		expect(view.getByText('Loading ranking')).toBeTruthy();
		expect(view.queryByText(i18n.ts._gameDetail.rankingFailed)).toBeNull();

		retried.resolve(result === 'scores' ? ranking('retry-player', 500) : []);
		if (result === 'scores') {
			await view.findByText('retry-player');
			expect(view.queryByText(i18n.ts._gameDetail.rankingEmpty)).toBeNull();
		} else {
			await view.findByText(i18n.ts._gameDetail.rankingEmpty);
			expect(view.queryByText('retry-player')).toBeNull();
		}
		expect(view.queryByText('Loading ranking')).toBeNull();
		expect(view.queryByRole('button', { name: i18n.ts.retry })).toBeNull();
	});

	test('starting passes the selected mode and mute setting to the game, then end returns to that setup', async () => {
		const view = renderLobby();
		await view.findByText(i18n.ts._gameDetail.rankingEmpty);
		expect(view.getAllByRole('option').map(option => option.textContent)).toEqual([
			i18n.ts._bubbleGame._modes.normal,
			i18n.ts._bubbleGame._modes.square,
			i18n.ts._bubbleGame._modes.yen,
			i18n.ts._bubbleGame._modes.sweets,
		]);
		await fireEvent.update(view.getByRole('combobox', { name: i18n.ts._gameDetail.gameMode }), 'sweets');
		await fireEvent.click(view.getByRole('checkbox', { name: i18n.ts._mediaControls.mute }));
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.start }));
		expect(view.queryByRole('main', { name: 'Bubble lobby' })).toBeNull();
		expect(view.getByTestId('round-mode').textContent).toBe('sweets');
		expect(view.getByTestId('round-mute').textContent).toBe('true');

		await fireEvent.click(view.getByRole('button', { name: 'Finish round' }));
		await waitFor(() => expect(view.getByRole('main', { name: 'Bubble lobby' })).toBeTruthy());
		expect(view.getByRole('combobox', { name: i18n.ts._gameDetail.gameMode })).toHaveProperty('value', 'sweets');
		expect(view.getByRole('checkbox', { name: i18n.ts._mediaControls.mute })).toHaveProperty('checked', true);
		expect(view.queryByRole('region', { name: 'Active round' })).toBeNull();
	});
});
