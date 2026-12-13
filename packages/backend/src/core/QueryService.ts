/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Brackets, ObjectLiteral } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { MiUser } from '@/models/User.js';
import type { UserProfilesRepository, FollowingsRepository, BlockingsRepository, NoteThreadMutingsRepository, MutingsRepository, RenoteMutingsRepository, MiMeta } from '@/models/_.js';
import { bindThis } from '@/decorators.js';
import { IdService } from '@/core/IdService.js';
import { DELETED_REPLY_THREAD_PREFIX, HIDDEN_REPLY_THREAD_PREFIX } from '@/misc/is-reply.js';
import { readableChannelCondition } from '@/misc/channel-membership.js';
import type { SelectQueryBuilder } from 'typeorm';

@Injectable()
export class QueryService {
	constructor(
		@Inject(DI.userProfilesRepository)
		private userProfilesRepository: UserProfilesRepository,

		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,

		@Inject(DI.noteThreadMutingsRepository)
		private noteThreadMutingsRepository: NoteThreadMutingsRepository,

		@Inject(DI.mutingsRepository)
		private mutingsRepository: MutingsRepository,

		@Inject(DI.renoteMutingsRepository)
		private renoteMutingsRepository: RenoteMutingsRepository,

		@Inject(DI.meta)
		private meta: MiMeta,

		private idService: IdService,
	) {
	}

	public makePaginationQuery<T extends ObjectLiteral>(
		q: SelectQueryBuilder<T>,
		sinceId?: string | null,
		untilId?: string | null,
		sinceDate?: number | null,
		untilDate?: number | null,
		targetColumn = 'id',
	): SelectQueryBuilder<T> {
		if (sinceId && untilId) {
			q.andWhere(`${q.alias}.${targetColumn} > :sinceId`, { sinceId: sinceId });
			q.andWhere(`${q.alias}.${targetColumn} < :untilId`, { untilId: untilId });
			q.orderBy(`${q.alias}.${targetColumn}`, 'DESC');
		} else if (sinceId) {
			q.andWhere(`${q.alias}.${targetColumn} > :sinceId`, { sinceId: sinceId });
			q.orderBy(`${q.alias}.${targetColumn}`, 'ASC');
		} else if (untilId) {
			q.andWhere(`${q.alias}.${targetColumn} < :untilId`, { untilId: untilId });
			q.orderBy(`${q.alias}.${targetColumn}`, 'DESC');
		} else if (sinceDate && untilDate) {
			q.andWhere(`${q.alias}.${targetColumn} > :sinceId`, { sinceId: this.idService.gen(sinceDate) });
			q.andWhere(`${q.alias}.${targetColumn} < :untilId`, { untilId: this.idService.gen(untilDate) });
			q.orderBy(`${q.alias}.${targetColumn}`, 'DESC');
		} else if (sinceDate) {
			q.andWhere(`${q.alias}.${targetColumn} > :sinceId`, { sinceId: this.idService.gen(sinceDate) });
			q.orderBy(`${q.alias}.${targetColumn}`, 'ASC');
		} else if (untilDate) {
			q.andWhere(`${q.alias}.${targetColumn} < :untilId`, { untilId: this.idService.gen(untilDate) });
			q.orderBy(`${q.alias}.${targetColumn}`, 'DESC');
		} else {
			q.orderBy(`${q.alias}.${targetColumn}`, 'DESC');
		}
		return q;
	}

	/**
	 * ミュートやブロックのようにすべてのタイムラインで共通に使用するフィルターを定義します。
	 *
	 * 特別な事情がない限り、各タイムラインはこの関数を呼び出してフィルターを適用してください。
	 *
	 * Notes for future maintainers:
	 * 1) この関数で生成するクエリと同等の処理が FanoutTimelineEndpointService にあります。
	 *    この関数を変更した場合、FanoutTimelineEndpointService の方も変更する必要があります。
	 * 2) 以下のエンドポイントでは特別な事情があるため queryService のそれぞれの関数を呼び出しています。
	 *    この関数を変更した場合、以下のエンドポイントの方も変更する必要があることがあります。
	 *    - packages/backend/src/server/api/endpoints/clips/notes.ts
	 */
	@bindThis
	public generateBaseNoteFilteringQuery(
		query: SelectQueryBuilder<any>,
		me: { id: MiUser['id'] } | null,
		{
			excludeUserFromMute,
			excludeAuthor,
			includeDeletedReplies = false,
		}: {
			excludeUserFromMute?: MiUser['id'],
			excludeAuthor?: boolean,
			includeDeletedReplies?: boolean,
		} = {},
	): void {
		if (!includeDeletedReplies) this.generateDeletedReplyQuery(query);
		query.andWhere(readableChannelCondition('note.channelId', me != null), { circleViewer: me?.id });
		query.andWhere(readableChannelCondition('note.renoteChannelId', me != null), { circleViewer: me?.id });
		this.generateBlockedHostQueryForNote(query, excludeAuthor);
		this.generateSuspendedUserQueryForNote(query, excludeAuthor);
		if (me) {
			this.generateMutedUserQueryForNotes(query, me, { excludeUserFromMute });
			this.generateBlockedUserQueryForNotes(query, me);
			this.generateMutedUserQueryForNotes(query, me, { noteColumn: 'renote', excludeUserFromMute });
			this.generateBlockedUserQueryForNotes(query, me, { noteColumn: 'renote' });
		}
	}

	@bindThis
	public generateDeletedReplyQuery(query: SelectQueryBuilder<any>): void {
		query.andWhere('(note.threadId IS NULL OR note.threadId NOT LIKE :deletedReplyPrefix)', {
			deletedReplyPrefix: `${DELETED_REPLY_THREAD_PREFIX}%`,
		});
	}

	@bindThis
	public generateUgcVisibilityQueryForVisitor(q: SelectQueryBuilder<any>): void {
		if (this.meta.loginRequired) {
			q.andWhere('1=0');
		}
	}

	/** 公共统计统一按匿名访问范围筛选；需要连接 note、user、reply、renote 及关联作者。 */
	@bindThis
	public generatePublicNoteQueryForVisitor(q: SelectQueryBuilder<any>, now = Date.now()): void {
		this.generateBaseNoteFilteringQuery(q, null);
		this.generateUgcVisibilityQueryForVisitor(q);
		q.andWhere('note.visibility IN (\'public\', \'home\')')
			.andWhere('user.requireSigninToViewContents = FALSE')
			.andWhere('user.isDeleted = FALSE');

		const threshold = (column: string): string => `CASE WHEN ${column} <= 0 THEN :visitorNoteNow + (${column})::bigint * 1000 ELSE (${column})::bigint * 1000 END`;
		// 两种历史设置任一生效都不能公开；无时间限制的作者无需解析每条帖子 ID。
		q.andWhere(`CASE WHEN user.makeNotesHiddenBefore IS NULL AND user.makeNotesFollowersOnlyBefore IS NULL THEN TRUE ELSE
			${this.idService.getTimeFromIdSql('note.id')} > GREATEST(${threshold('user.makeNotesHiddenBefore')}, ${threshold('user.makeNotesFollowersOnlyBefore')}) END`, { visitorNoteNow: now });
	}

	@bindThis
	public generateBlockedUserQuery(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }, userIdColumn: string): void {
		const blockedQuery = this.blockingsRepository.createQueryBuilder('blocking')
			.select('CASE WHEN blocking.blockerId = :blockingMeId THEN blocking.blockeeId ELSE blocking.blockerId END')
			.where('blocking.blockerId = :blockingMeId OR blocking.blockeeId = :blockingMeId', { blockingMeId: me.id });

		q.andWhere(new Brackets(qb => {
			qb.where(`${userIdColumn} IS NULL`)
				.orWhere(`${userIdColumn} NOT IN (${blockedQuery.getQuery()})`);
		}));
		q.setParameters(blockedQuery.getParameters());
	}

	@bindThis
	public generateBlockedUserQueryForNotes(
		q: SelectQueryBuilder<any>,
		me: { id: MiUser['id'] },
		{
			noteColumn = 'note',
		}: {
			noteColumn?: string,
		} = {},
	): void {
		for (const column of ['userId', 'replyUserId', 'renoteUserId']) {
			this.generateBlockedUserQuery(q, me, `${noteColumn}.${column}`);
		}
	}

	@bindThis
	public generateBlockQueryForUsers(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }): void {
		this.generateBlockedUserQuery(q, me, 'user.id');
	}

	@bindThis
	public generateMutedUserQuery(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }, userIdColumn: string): void {
		const mutingQuery = this.mutingsRepository.createQueryBuilder('muting')
			.select('muting.muteeId')
			.where('muting.muterId = :muterId', { muterId: me.id })
			.andWhere('(muting.expiresAt IS NULL OR muting.expiresAt > :mutingNow)', { mutingNow: new Date() });
		q.andWhere(new Brackets(qb => {
			qb.where(`${userIdColumn} IS NULL`).orWhere(`${userIdColumn} NOT IN (${mutingQuery.getQuery()})`);
		})).setParameters(mutingQuery.getParameters());
	}

	@bindThis
	public generateMutedNoteThreadQuery(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }): void {
		const mutedQuery = this.noteThreadMutingsRepository.createQueryBuilder('threadMuted')
			.select('threadMuted.threadId')
			.where('threadMuted.userId = :userId', { userId: me.id });

		q.andWhere(`note.id NOT IN (${ mutedQuery.getQuery() })`);
		q.andWhere(new Brackets(qb => {
			qb
				.where('note.threadId IS NULL')
				.orWhere(`regexp_replace(note.threadId, :hiddenReplyThreadPrefix, '') NOT IN (${ mutedQuery.getQuery() })`, { hiddenReplyThreadPrefix: `^${HIDDEN_REPLY_THREAD_PREFIX}(deleted:)?` });
		}));

		q.setParameters(mutedQuery.getParameters());
	}

	@bindThis
	public generateMutedUserQueryForNotes(
		q: SelectQueryBuilder<any>,
		me: { id: MiUser['id'] },
		{
			excludeUserFromMute,
			noteColumn = 'note',
		}: {
			excludeUserFromMute?: MiUser['id'],
			noteColumn?: string,
		} = {},
	): void {
		const mutingQuery = this.mutingsRepository.createQueryBuilder('muting')
			.select('muting.muteeId')
			.where('muting.muterId = :muterId', { muterId: me.id })
			.andWhere('(muting.expiresAt IS NULL OR muting.expiresAt > :mutingNow)', { mutingNow: new Date() });

		if (excludeUserFromMute) {
			mutingQuery.andWhere('muting.muteeId != :excludeId', { excludeId: excludeUserFromMute });
		}

		const mutingInstanceQuery = this.userProfilesRepository.createQueryBuilder('user_profile')
			.select('user_profile.mutedInstances')
			.where('user_profile.userId = :muterId', { muterId: me.id });

		// 投稿の作者をミュートしていない かつ
		// 投稿の返信先の作者をミュートしていない かつ
		// 投稿の引用元の作者をミュートしていない
		q
			.andWhere(new Brackets(qb => {
				qb
					.where(`${noteColumn}.userId IS NULL`)
					.orWhere(`${noteColumn}.userId NOT IN (${ mutingQuery.getQuery() })`);
			}))
			.andWhere(new Brackets(qb => {
				qb
					.where(`${noteColumn}.replyUserId IS NULL`)
					.orWhere(`${noteColumn}.replyUserId NOT IN (${ mutingQuery.getQuery() })`);
			}))
			.andWhere(new Brackets(qb => {
				qb
					.where(`${noteColumn}.renoteUserId IS NULL`)
					.orWhere(`${noteColumn}.renoteUserId NOT IN (${ mutingQuery.getQuery() })`);
			}))
			// mute instances
			.andWhere(new Brackets(qb => {
				qb
					.andWhere(`${noteColumn}.userHost IS NULL`)
					.orWhere(`NOT ((${ mutingInstanceQuery.getQuery() })::jsonb ? ${noteColumn}.userHost)`);
			}))
			.andWhere(new Brackets(qb => {
				qb
					.where(`${noteColumn}.replyUserHost IS NULL`)
					.orWhere(`NOT ((${ mutingInstanceQuery.getQuery() })::jsonb ? ${noteColumn}.replyUserHost)`);
			}))
			.andWhere(new Brackets(qb => {
				qb
					.where(`${noteColumn}.renoteUserHost IS NULL`)
					.orWhere(`NOT ((${ mutingInstanceQuery.getQuery() })::jsonb ? ${noteColumn}.renoteUserHost)`);
			}));

		q.setParameters(mutingQuery.getParameters());
		q.setParameters(mutingInstanceQuery.getParameters());
	}

	@bindThis
	public generateMutedUserQueryForUsers(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }): void {
		const mutingQuery = this.mutingsRepository.createQueryBuilder('muting')
			.select('muting.muteeId')
			.where('muting.muterId = :muterId', { muterId: me.id })
			.andWhere('(muting.expiresAt IS NULL OR muting.expiresAt > :mutingNow)', { mutingNow: new Date() });

		q.andWhere(`user.id NOT IN (${ mutingQuery.getQuery() })`);

		q.setParameters(mutingQuery.getParameters());
	}

	@bindThis
	public generateVisibilityQuery(q: SelectQueryBuilder<any>, me?: { id: MiUser['id'] } | null): void {
		// This code must always be synchronized with the checks in NoteEntityService.isVisibleForMe and Stream abstract class Channel.isNoteVisibleForMe.
		if (me == null) {
			if (this.meta.loginRequired) q.andWhere('1=0');

			q.andWhere(new Brackets(qb => {
				qb
					.where('note.visibility = \'public\'')
					.orWhere('note.visibility = \'home\'');
			}));
		} else {
			const followingQuery = this.followingsRepository.createQueryBuilder('following')
				.select('following.followeeId')
				.where('following.followerId = :meId');

			q.andWhere(new Brackets(qb => {
				qb
				// 公開投稿である
					.where(new Brackets(qb => {
						qb
							.where('note.visibility = \'public\'')
							.orWhere('note.visibility = \'home\'');
					}))
				// または 自分自身
					.orWhere('note.userId = :meId')
				// または 自分宛て
					.orWhere(':meIdAsList <@ note.visibleUserIds')
					.orWhere(new Brackets(qb => {
						qb
						// または フォロワー宛ての投稿であり、
							.where('note.visibility = \'followers\'')
							.andWhere(new Brackets(qb => {
								qb
								// 自分がフォロワーである
									.where(`note.userId IN (${ followingQuery.getQuery() })`)
								// または 自分の投稿へのリプライ
									.orWhere('note.replyUserId = :meId')
								// または 自分へのメンション (specified の場合はメンションされていても visibleUserIds に含まれていなければ見れない)
									.orWhere(':meIdAsList <@ note.mentions');
							}));
					}));
			}));

			q.setParameters({ meId: me.id, meIdAsList: [me.id] });
		}
	}

	/** 与笔记打包的登录、历史时间和有效公开范围保持一致；需连接 note、user 和 reply。 */
	@bindThis
	public generateContentVisibilityQuery(q: SelectQueryBuilder<any>, me?: { id: MiUser['id'] } | null, now = Date.now()): void {
		if (me == null) {
			if (this.meta.loginRequired) q.andWhere('1=0');
			q.andWhere('user.requireSigninToViewContents = FALSE');
		}

		const createdAt = this.idService.getTimeFromIdSql('note.id');
		const threshold = (column: string): string => `CASE WHEN ${column} <= 0 THEN :noteContentNow + (${column})::bigint * 1000 ELSE (${column})::bigint * 1000 END`;
		q.andWhere(new Brackets(qb => {
			qb.where(`CASE WHEN user.makeNotesHiddenBefore IS NULL THEN TRUE ELSE ${createdAt} > ${threshold('user.makeNotesHiddenBefore')} END`);
			if (me) qb.orWhere('note.userId = :noteContentViewerId');
		}));
		q.andWhere(new Brackets(qb => {
			qb.where(`(note.visibility IN ('public', 'home') AND (user.makeNotesFollowersOnlyBefore IS NULL OR ${createdAt} > ${threshold('user.makeNotesFollowersOnlyBefore')}))`);
			if (me) {
				const followingQuery = this.followingsRepository.createQueryBuilder('contentFollowing')
					.select('contentFollowing.followeeId')
					.where('contentFollowing.followerId = :noteContentViewerId');
				qb.orWhere('note.userId = :noteContentViewerId')
					.orWhere(new Brackets(specified => {
						specified.where('note.visibility = \'specified\'').andWhere(':noteContentViewerIds <@ note.visibleUserIds');
					}))
					.orWhere(new Brackets(followers => {
						followers.where('note.visibility IN (\'public\', \'home\', \'followers\')')
							.andWhere(new Brackets(allowed => {
								allowed.where('reply.userId = :noteContentViewerId')
									.orWhere(':noteContentViewerIds <@ note.mentions')
									.orWhere(`note.userId IN (${followingQuery.getQuery()})`);
							}));
					}));
			}
		}));
		q.setParameters({ noteContentNow: now, noteContentViewerId: me?.id ?? null, noteContentViewerIds: me ? [me.id] : [] });
	}

	@bindThis
	public generateMutedUserRenotesQueryForNotes(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }): void {
		const mutingQuery = this.renoteMutingsRepository.createQueryBuilder('renote_muting')
			.select('renote_muting.muteeId')
			.where('renote_muting.muterId = :muterId', { muterId: me.id });

		q.andWhere(new Brackets(qb => {
			qb
				.where(new Brackets(qb => {
					qb.where('note.renoteId IS NOT NULL');
					qb.andWhere('note.text IS NULL');
					qb.andWhere(`note.userId NOT IN (${ mutingQuery.getQuery() })`);
				}))
				.orWhere('note.renoteId IS NULL')
				.orWhere('note.text IS NOT NULL');
		}));

		q.setParameters(mutingQuery.getParameters());
	}

	@bindThis
	public generateBlockedHostQueryForNote(q: SelectQueryBuilder<any>, excludeAuthor?: boolean): void {
		let nonBlockedHostQuery: (part: string) => string;
		if (this.meta.blockedHosts.length === 0) {
			nonBlockedHostQuery = () => '1=1';
		} else {
			nonBlockedHostQuery = (match: string) => `${match} NOT ILIKE ALL(ARRAY[:...blocked])`;
			q.setParameters({ blocked: this.meta.blockedHosts.flatMap(x => [x, `%.${x}`]) });
		}

		if (excludeAuthor) {
			const instanceSuspension = (user: string) => new Brackets(qb => qb
				.where(`note.${user}Id IS NULL`) // no corresponding user
				.orWhere(`note.userId = note.${user}Id`)
				.orWhere(`note.${user}Host IS NULL`) // local
				.orWhere(nonBlockedHostQuery(`note.${user}Host`)));

			q
				.andWhere(instanceSuspension('replyUser'))
				.andWhere(instanceSuspension('renoteUser'));
		} else {
			const instanceSuspension = (user: string) => new Brackets(qb => qb
				.where(`note.${user}Id IS NULL`) // no corresponding user
				.orWhere(`note.${user}Host IS NULL`) // local
				.orWhere(nonBlockedHostQuery(`note.${user}Host`)));

			q
				.andWhere(instanceSuspension('user'))
				.andWhere(instanceSuspension('replyUser'))
				.andWhere(instanceSuspension('renoteUser'));
		}
	}

	// Requirements: user replyUser renoteUser must be joined
	@bindThis
	public generateSuspendedUserQueryForNote(q: SelectQueryBuilder<any>, excludeAuthor?: boolean): void {
		if (excludeAuthor) {
			const brakets = (user: string) => new Brackets(qb => qb
				.where(`${user}.id IS NULL`) // そもそもreplyやrenoteではない、もしくはleftjoinなどでuserが存在しなかった場合を考慮
				.orWhere(`user.id = ${user}.id`)
				.orWhere(`${user}.isSuspended = FALSE`));
			q
				.andWhere(brakets('replyUser'))
				.andWhere(brakets('renoteUser'));
		} else {
			const brakets = (user: string) => new Brackets(qb => qb
				.where(`${user}.id IS NULL`) // そもそもreplyやrenoteではない、もしくはleftjoinなどでuserが存在しなかった場合を考慮
				.orWhere(`${user}.isSuspended = FALSE`));
			q
				.andWhere('user.isSuspended = FALSE')
				.andWhere(brakets('replyUser'))
				.andWhere(brakets('renoteUser'));
		}
	}

	/**
	 * フォロー関係 (following テーブルの行) を、一覧の持ち主の公開範囲設定に従って閲覧者に開示してよいものだけに絞り込む。
	 * - `followers`: フォロイーのフォロワー一覧として扱い、フォロイーの followersVisibility で判定する (users/followers と同一基準)
	 * - `following`: フォロワーのフォロー一覧として扱い、フォロワーの followingVisibility で判定する (users/following と同一基準)
	 * モデレーターによる例外は呼び出し元で扱う。
	 */
	@bindThis
	public generateFollowingRelationVisibilityQuery(q: SelectQueryBuilder<any>, list: 'followers' | 'following', me?: { id: MiUser['id'] } | null): void {
		const alias = q.alias;
		const ownerColumn = list === 'followers' ? `${alias}.followeeId` : `${alias}.followerId`;
		const visibilityColumn = list === 'followers' ? 'ownerProfile.followersVisibility' : 'ownerProfile.followingVisibility';

		q.innerJoin(this.userProfilesRepository.metadata.targetName, 'ownerProfile', `ownerProfile.userId = ${ownerColumn}`);

		if (me == null) {
			q.andWhere(`${visibilityColumn} = 'public'`);
			return;
		}

		const meFollowingQuery = this.followingsRepository.createQueryBuilder('meFollowing')
			.select('meFollowing.followeeId')
			.where('meFollowing.followerId = :meId');

		q.andWhere(new Brackets(qb => {
			qb
				// 公開されている
				.where(`${visibilityColumn} = 'public'`)
				// または 自分自身の一覧
				.orWhere(`${ownerColumn} = :meId`)
				// または フォロワー限定で、自分が持ち主をフォローしている
				.orWhere(new Brackets(qb => {
					qb
						.where(`${visibilityColumn} = 'followers'`)
						.andWhere(`${ownerColumn} IN (${ meFollowingQuery.getQuery() })`);
				}));
		}));

		q.setParameters({ meId: me.id });
	}
}
