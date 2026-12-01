/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DI } from '@/di-symbols.js';
import type { ReversiGamesRepository } from '@/models/_.js';
import { awaitAll } from '@/misc/prelude/await-all.js';
import type { Packed } from '@/misc/json-schema.js';
import type { MiReversiGame } from '@/models/ReversiGame.js';
import { bindThis } from '@/decorators.js';
import { IdService } from '@/core/IdService.js';
import { UserEntityService } from './UserEntityService.js';

type PackedUserHint = {
	packedUser1?: Packed<'UserLite'>;
	packedUser2?: Packed<'UserLite'>;
};

function assertBw(bw: string): bw is Packed<'ReversiGameDetailed'>['bw'] {
	return ['random', '1', '2'].includes(bw);
}

@Injectable()
export class ReversiGameEntityService {
	constructor(
		@Inject(DI.reversiGamesRepository)
		private reversiGamesRepository: ReversiGamesRepository,

		private userEntityService: UserEntityService,
		private idService: IdService,
	) {
	}

	private async loadGame(src: MiReversiGame['id'] | MiReversiGame, hint?: PackedUserHint) {
		const game = typeof src === 'object' ? src : await this.reversiGamesRepository.findOneByOrFail({ id: src });
		const user1 = hint?.packedUser1 ?? await this.userEntityService.pack(game.user1 ?? game.user1Id);
		const user2 = hint?.packedUser2 ?? await this.userEntityService.pack(game.user2 ?? game.user2Id);

		return {
			game,
			status: {
				id: game.id,
				createdAt: this.idService.parse(game.id).date.toISOString(),
				startedAt: game.startedAt && game.startedAt.toISOString(),
				endedAt: game.endedAt && game.endedAt.toISOString(),
				isStarted: game.isStarted,
				isEnded: game.isEnded,
			},
			playersAndRules: {
				user1Id: game.user1Id,
				user2Id: game.user2Id,
				user1,
				user2,
				winnerId: game.winnerId,
				winner: game.winnerId ? [user1, user2].find(u => u.id === game.winnerId)! : null,
				surrenderedUserId: game.surrenderedUserId,
				timeoutUserId: game.timeoutUserId,
				black: game.black,
				bw: assertBw(game.bw) ? game.bw : 'random',
				isLlotheo: game.isLlotheo,
				canPutEverywhere: game.canPutEverywhere,
				loopedBoard: game.loopedBoard,
				timeLimitForEachTurn: game.timeLimitForEachTurn,
				noIrregularRules: game.noIrregularRules,
			} as const,
		};
	}

	@bindThis
	public async packDetail(
		src: MiReversiGame['id'] | MiReversiGame,
		hint?: PackedUserHint,
	): Promise<Packed<'ReversiGameDetailed'>> {
		const { game, status, playersAndRules } = await this.loadGame(src, hint);
		return awaitAll({
			...status,
			form1: game.form1,
			form2: game.form2,
			user1Ready: game.user1Ready,
			user2Ready: game.user2Ready,
			...playersAndRules,
			logs: game.logs,
			map: game.map,
		});
	}

	@bindThis
	public async packLite(
		src: MiReversiGame['id'] | MiReversiGame,
		hint?: PackedUserHint,
	): Promise<Packed<'ReversiGameLite'>> {
		const { status, playersAndRules } = await this.loadGame(src, hint);
		return awaitAll({ ...status, ...playersAndRules });
	}

	private async packMany<T>(games: MiReversiGame[], pack: (game: MiReversiGame, hint: PackedUserHint) => Promise<T>): Promise<T[]> {
		const users = await this.userEntityService.packMany([
			...games.map(game => game.user1 ?? game.user1Id),
			...games.map(game => game.user2 ?? game.user2Id),
		]);
		const usersById = new Map(users.map(user => [user.id, user]));
		return Promise.all(games.map(game => pack(game, {
			packedUser1: usersById.get(game.user1Id),
			packedUser2: usersById.get(game.user2Id),
		})));
	}

	@bindThis
	public packDetailMany(games: MiReversiGame[]) {
		return this.packMany(games, this.packDetail);
	}

	@bindThis
	public packLiteMany(games: MiReversiGame[]) {
		return this.packMany(games, this.packLite);
	}
}

