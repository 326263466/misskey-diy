/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { UserProfilesRepository, NoteReactionsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { QueryService } from '@/core/QueryService.js';
import { NoteReactionEntityService } from '@/core/entities/NoteReactionEntityService.js';
import { DI } from '@/di-symbols.js';
import { CacheService } from '@/core/CacheService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { RoleService } from '@/core/RoleService.js';
import { ApiError } from '../../error.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams, applyPaginationControls, paginateQuery } from '@/server/api/pagination-query.js';
import { IdService } from '@/core/IdService.js';

export const meta = {
	tags: ['users', 'reactions'],

	requireCredential: false,

	description: 'Show all reactions this user made.',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'NoteReactionWithNote',
		},
	}),

	errors: {
		reactionsNotPublic: {
			message: 'Reactions of the user is not public.',
			code: 'REACTIONS_NOT_PUBLIC',
			id: '673a7dd2-6924-1093-e0c0-e68456ceae5c',
		},
		isRemoteUser: {
			message: 'Currently unavailable to display reactions of remote users. See https://github.com/misskey-dev/misskey/issues/12964',
			code: 'IS_REMOTE_USER',
			id: '6b95fa98-8cf9-2350-e284-f0ffdb54a805',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		userId: { type: 'string', format: 'misskey:id' },
		...paginationParams,
		...paginationControlParams,
	},
	required: ['userId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.userProfilesRepository)
		private userProfilesRepository: UserProfilesRepository,

		@Inject(DI.noteReactionsRepository)
		private noteReactionsRepository: NoteReactionsRepository,

		private cacheService: CacheService,
		private userEntityService: UserEntityService,
		private noteReactionEntityService: NoteReactionEntityService,
		private queryService: QueryService,
		private roleService: RoleService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const blockedUserIds = me ? await this.cacheService.getBlockedUserIds(me.id) : new Set<string>();
			if (blockedUserIds.has(ps.userId)) return { items: [], total: 0, page: 1, pageSize: ps.pageSize };
			const iAmModerator = me ? await this.roleService.isModerator(me) : false; // Moderators can see reactions of all users
			if (!iAmModerator) {
				const user = await this.cacheService.findUserById(ps.userId);
				if (this.userEntityService.isRemoteUser(user)) {
					throw new ApiError(meta.errors.isRemoteUser);
				}

				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: ps.userId });
				if ((me == null || me.id !== ps.userId) && !profile.publicReactions) {
					throw new ApiError(meta.errors.reactionsNotPublic);
				}
			}

			const userIdsWhoMeMuting = me ? await this.cacheService.userMutingsCache.fetch(me.id) : new Set<string>();

			const query = this.noteReactionsRepository.createQueryBuilder('reaction')
				.andWhere('reaction.userId = :userId', { userId: ps.userId })
				.leftJoinAndSelect('reaction.note', 'note')
				.leftJoinAndSelect('note.user', 'user')
				.leftJoinAndSelect('note.reply', 'reply')
				.leftJoinAndSelect('note.renote', 'renote')
				.leftJoinAndSelect('reply.user', 'replyUser')
				.leftJoinAndSelect('renote.user', 'renoteUser');

			this.queryService.generateVisibilityQuery(query, me);
			this.queryService.generateContentVisibilityQuery(query, me);
			this.queryService.generateDeletedReplyQuery(query);
			query.andWhere('note.deletedBy IS NULL');
			this.queryService.generateBlockedHostQueryForNote(query);
			this.queryService.generateSuspendedUserQueryForNote(query);
			if (me) {
				this.queryService.generateBlockedUserQueryForNotes(query, me);
				this.queryService.generateBlockedUserQueryForNotes(query, me, { noteColumn: 'renote' });
			}

			if (userIdsWhoMeMuting.size > 0) {
				// 自己作品上的表情仍可见，其他作品在计数前排除与屏蔽用户的关联。
				query.andWhere(`(note.userId = :reactionOwner OR (
					note.userId NOT IN (:...mutedIds)
					AND (note.replyUserId IS NULL OR note.replyUserId = note.userId OR note.replyUserId NOT IN (:...mutedIds))
					AND (note.renoteUserId IS NULL OR note.renoteUserId = note.userId OR note.renoteUserId NOT IN (:...mutedIds))
				))`, { reactionOwner: ps.userId, mutedIds: [...userIdsWhoMeMuting] });
			}
			applyPaginationControls(query, ps, this.idService);
			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.noteReactionEntityService.packManyWithNote(result.items, me) };
		});
	}
}
