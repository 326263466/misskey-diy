/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import type * as Misskey from 'misskey-js';
import BubbleGame from '@/pages/drop-and-fusion.game.vue';
import ReversiBoard from '@/pages/reversi/game.board.vue';
import ReversiSettings from '@/pages/reversi/game.setting.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	confirm: vi.fn(), surrender: vi.fn(), api: vi.fn(), write: vi.fn(), send: vi.fn(), push: vi.fn(),
}));

// The game engines and canvas assets are independent from the exit actions.
// Keep the real component setup, buttons, confirmation awaiting and teardown.
vi.mock('vue', async importOriginal => ({ ...await importOriginal<typeof import('vue')>(), onMounted: vi.fn() }));
vi.mock('@@/js/use-interval.js', () => ({ useInterval: vi.fn() }));
vi.mock('@/pages/games/confirm-round.js', () => ({ confirmRound: mocks.confirm }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/os.js', () => ({ apiWithDialog: mocks.write, post: vi.fn(), alert: vi.fn() }));
vi.mock('@/router.js', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/i.js', () => ({ $i: { id: 'self' } }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/store.js', () => ({ store: { s: { darkMode: false } } }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { 'game.dropAndFusion': { bgmVolume: 0, sfxVolume: 0 } } } }));
vi.mock('@/utility/sound.js', () => ({ playUrl: vi.fn() }));
vi.mock('@/utility/achievements.js', () => ({ claimAchievement: vi.fn() }));
vi.mock('@/utility/confetti.js', () => ({ confetti: vi.fn() }));
vi.mock('@/components/MkRippleEffect.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkPlusOneEffect.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkNumber.vue', () => ({ default: { props: ['value'], template: '<span>{{ value }}</span>' } }));
vi.mock('@/components/MkRange.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkButton.vue', () => ({ default: { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot/></button>' } }));
vi.mock('@/components/MkSwitch.vue', () => ({ default: { template: '<span><slot/><slot name="label"/></span>' } }));
vi.mock('@/components/MkFolder.vue', () => ({ default: { template: '<div><slot/></div>' } }));
vi.mock('misskey-bubble-game', async () => {
	const { EventEmitter } = await import('eventemitter3');
	return { DropAndFusionGame: class extends EventEmitter {
		monoDefinitions = [];
		GAME_WIDTH = 450;
		GAME_HEIGHT = 550;
		surrender = mocks.surrender;
		dispose = vi.fn();
	} };
});

const globalOptions = {
	stubs: {
		MkAvatar: { template: '<span/>' },
		MkUserName: { props: ['user'], template: '<span>{{ user.username }}</span>' },
		MkA: { template: '<a><slot/></a>' },
		MkStickyContainer: { template: '<div><slot/><slot name="footer"/></div>' },
		MkEllipsis: { template: '<span/>' },
		Mfm: { props: ['text'], template: '<span>{{ text }}</span>' },
		I18n: { template: '<span><slot name="name"/></span>' },
	},
	directives: { tooltip: () => {} },
};

function game(): Misskey.entities.ReversiGameDetailed {
	const user = (id: string): Misskey.entities.UserLite => ({
		id, username: id, name: null, host: null, avatarUrl: `/${id}.png`,
		avatarBlurhash: null, avatarDecorations: [], emojis: {}, onlineStatus: 'unknown',
	});
	return {
		id: 'match', user1Id: 'self', user2Id: 'other',
		createdAt: '2026-11-21T00:00:00Z', startedAt: null, endedAt: null,
		user1: user('self'), user2: user('other'),
		map: ['----', '-wb-', '-bw-', '----'], logs: [], black: 1,
		isStarted: false, isEnded: false, noIrregularRules: true,
		user1Ready: false, user2Ready: false, timeLimitForEachTurn: 90,
		isLlotheo: false, loopedBoard: false, canPutEverywhere: false,
		form1: null, form2: null, winnerId: null, winner: null,
		surrenderedUserId: null, timeoutUserId: null, bw: 'random',
	};
}

const connection = { send: mocks.send, on: vi.fn(), off: vi.fn() } as unknown as Misskey.IChannelConnection<Misskey.Channels['reversiGame']>;

beforeEach(() => {
	vi.clearAllMocks();
	mocks.confirm.mockReset();
	mocks.confirm.mockResolvedValue(false);
	mocks.api.mockResolvedValue(undefined);
	mocks.write.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('default game exit actions', () => {
	test.each([false, true])('bubble round ends only when confirmation is %s', async confirmed => {
		mocks.confirm.mockResolvedValueOnce(confirmed);
		const view = render(BubbleGame, { props: { gameMode: 'normal', mute: true }, global: globalOptions });
		// Canvas loading is skipped, so the game's v-show subtree stays hidden.
		await fireEvent.click(view.getByText(i18n.ts._gameExit.endRound).closest('button')!);
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
		expect(mocks.surrender).toHaveBeenCalledTimes(confirmed ? 1 : 0);
		expect(mocks.api).not.toHaveBeenCalled();
	});

	test.each([false, true])('reversi surrender is sent only when confirmation is %s', async confirmed => {
		mocks.confirm.mockResolvedValueOnce(confirmed);
		const view = render(ReversiBoard, { props: { game: { ...game(), isStarted: true }, connection }, global: globalOptions });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._reversi.surrender }));
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
		if (confirmed) expect(mocks.write).toHaveBeenCalledExactlyOnceWith('reversi/surrender', { gameId: 'match' });
		else expect(mocks.write).not.toHaveBeenCalled();
	});

	test.each([false, true])('an unstarted match is canceled only when confirmation is %s', async confirmed => {
		mocks.confirm.mockResolvedValueOnce(confirmed);
		const view = render(ReversiSettings, { props: { game: game(), connection }, global: globalOptions });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.cancel }));
		await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
		expect(mocks.send).toHaveBeenCalledTimes(confirmed ? 1 : 0);
		expect(mocks.push).toHaveBeenCalledTimes(confirmed ? 1 : 0);
		if (confirmed) expect(mocks.send).toHaveBeenCalledExactlyOnceWith('cancel', {});
	});

	test.each(['bubble', 'reversi', 'settings'])('%s ignores late confirmation after leaving the page', async page => {
		const confirmation = Promise.withResolvers<boolean>();
		mocks.confirm.mockReturnValueOnce(confirmation.promise);
		const view = page === 'bubble'
			? render(BubbleGame, { props: { gameMode: 'normal', mute: true }, global: globalOptions })
			: page === 'reversi'
				? render(ReversiBoard, { props: { game: { ...game(), isStarted: true }, connection }, global: globalOptions })
				: render(ReversiSettings, { props: { game: game(), connection }, global: globalOptions });
		const label = page === 'bubble' ? i18n.ts._gameExit.endRound : page === 'reversi' ? i18n.ts._reversi.surrender : i18n.ts.cancel;
		await fireEvent.click(view.getByText(label).closest('button')!);
		const signal = mocks.confirm.mock.calls[0][0].signal as AbortSignal;
		view.unmount();
		expect(signal.aborted).toBe(true);
		confirmation.resolve(true);
		await confirmation.promise;
		expect(mocks.surrender).not.toHaveBeenCalled();
		expect(mocks.write).not.toHaveBeenCalled();
		expect(mocks.send).not.toHaveBeenCalled();
		expect(mocks.push).not.toHaveBeenCalled();
	});
});
