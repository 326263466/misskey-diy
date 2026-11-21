/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Brackets, SelectQueryBuilder } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { type BlockingsRepository, type FollowingsRepository, MiUser, type UserProfilesRepository, type UsersRepository } from '@/models/_.js';
import { bindThis } from '@/decorators.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import { runSearchPage, runSearchQuery } from '@/misc/search-query.js';
import { SearchIndexService } from '@/core/SearchIndexService.js';
import type { Config } from '@/config.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { Packed } from '@/misc/json-schema.js';

function defaultActiveThreshold() {
	return new Date(Date.now() - 1000 * 60 * 60 * 24 * 30);
}

@Injectable()
export class UserSearchService {
	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.userProfilesRepository)
		private userProfilesRepository: UserProfilesRepository,

		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,

		private userEntityService: UserEntityService,
		private searchIndexService: SearchIndexService,
	) {
	}

	/**
	 * ユーザ名とホスト名によるユーザ検索を行う.
	 *
	 * - 検索結果には優先順位がつけられており、以下の順序で検索が行われる.
	 *   1. フォローしているユーザのうち、一定期間以内（※）に更新されたユーザ
	 *   2. フォローしているユーザのうち、一定期間以内に更新されていないユーザ
	 *   3. フォローしていないユーザのうち、一定期間以内に更新されたユーザ
	 *   4. フォローしていないユーザのうち、一定期間以内に更新されていないユーザ
	 * - ログインしていない場合は、以下の順序で検索が行われる.
	 *   1. 一定期間以内に更新されたユーザ
	 *   2. 一定期間以内に更新されていないユーザ
	 * - それぞれの検索結果はユーザ名の昇順でソートされる.
	 * - 動作的には先に登場した検索結果の登場位置が優先される(条件的にユーザIDが重複することはないが).
	 *   （1で既にヒットしていた場合、2, 3, 4でヒットしても無視される）
	 * - ユーザ名とホスト名の検索条件はそれぞれ前方一致で検索される.
	 * - ユーザ名の検索は大文字小文字を区別しない.
	 * - ホスト名の検索は大文字小文字を区別しない.
	 * - 検索結果は最大で {@link opts.limit} 件までとなる.
	 *
	 * ※一定期間とは {@link params.activeThreshold} で指定された日時から現在までの期間を指す.
	 *
	 * @param params 検索条件.
	 * @param opts 関数の動作を制御するオプション.
	 * @param me 検索を実行するユーザの情報. 未ログインの場合は指定しない.
	 * @see {@link UserSearchService#buildSearchUserQueries}
	 * @see {@link UserSearchService#buildSearchUserNoLoginQueries}
	 */
	@bindThis
	public async searchByUsernameAndHost(
		params: {
			username?: string | null,
			host?: string | null,
			activeThreshold?: Date,
		},
		opts?: {
			limit?: number,
			offset?: number,
			detail?: boolean,
		},
		me?: MiUser | null,
	): Promise<Packed<'User'>[]> {
		if (opts?.offset != null) {
			const activeThreshold = params.activeThreshold ?? defaultActiveThreshold();
			const query = this.generateUserQueryBuilder(params, me).select('user.id').setParameter('activeThreshold', activeThreshold);
			if (me) {
				const following = this.followingsRepository.createQueryBuilder('following').select('following.followeeId').where('following.followerId = :viewerId', { viewerId: me.id });
				query.addSelect(`CASE WHEN user.id IN (${following.getQuery()}) THEN CASE WHEN user.updatedAt > :activeThreshold THEN 0 ELSE 1 END ELSE CASE WHEN user.updatedAt > :activeThreshold THEN 2 ELSE 3 END END`, 'priority')
					.setParameters(following.getParameters());
			} else {
				query.addSelect('CASE WHEN user.updatedAt IS NULL OR user.updatedAt > :activeThreshold THEN 0 ELSE 1 END', 'priority');
			}
			const rows = await runSearchQuery<{ user_id: string }>(query.orderBy('priority', 'ASC').addOrderBy('user.usernameLower', 'ASC').addOrderBy('user.id', 'ASC')
				.offset(opts.offset).limit(opts.limit ?? 10), { raw: true });
			return this.userEntityService.packMany<'UserLite' | 'UserDetailed'>(rows.map(row => row.user_id), me, { schema: opts.detail ? 'UserDetailed' : 'UserLite' });
		}
		const queries = me ? this.buildSearchUserQueries(me, params) : this.buildSearchUserNoLoginQueries(params);

		let resultSet = new Set<MiUser['id']>();
		const limit = opts?.limit ?? 10;
		for (const query of queries) {
			const ids = await query
				.select('user.id')
				.limit(limit - resultSet.size)
				.orderBy('user.usernameLower', 'ASC')
				.getRawMany<{ user_id: MiUser['id'] }>()
				.then(res => res.map(x => x.user_id));

			resultSet = new Set([...resultSet, ...ids]);
			if (resultSet.size >= limit) {
				break;
			}
		}

		return this.userEntityService.packMany<'UserLite' | 'UserDetailed'>(
			[...resultSet].slice(0, limit),
			me,
			{ schema: opts?.detail ? 'UserDetailed' : 'UserLite' },
		);
	}

	/**
	 * ログイン済みユーザによる検索実行時のクエリ一覧を構築する.
	 * @param me
	 * @param params
	 * @private
	 */
	@bindThis
	private buildSearchUserQueries(
		me: MiUser,
		params: {
			username?: string | null,
			host?: string | null,
			activeThreshold?: Date,
		},
	) {
		// デフォルト30日以内に更新されたユーザーをアクティブユーザーとする
		const activeThreshold = params.activeThreshold ?? defaultActiveThreshold();

		const followingUserQuery = this.followingsRepository.createQueryBuilder('following')
			.select('following.followeeId')
			.where('following.followerId = :followerId', { followerId: me.id });

		const activeFollowingUsersQuery = this.generateUserQueryBuilder(params, me)
			.andWhere(`user.id IN (${followingUserQuery.getQuery()})`)
			.andWhere('user.updatedAt > :activeThreshold', { activeThreshold });
		activeFollowingUsersQuery.setParameters(followingUserQuery.getParameters());

		const inactiveFollowingUsersQuery = this.generateUserQueryBuilder(params, me)
			.andWhere(`user.id IN (${followingUserQuery.getQuery()})`)
			.andWhere(new Brackets(qb => {
				qb
					.where('user.updatedAt IS NULL')
					.orWhere('user.updatedAt <= :activeThreshold', { activeThreshold });
			}));
		inactiveFollowingUsersQuery.setParameters(followingUserQuery.getParameters());

		// 自分自身がヒットするとしたらここ
		const activeUserQuery = this.generateUserQueryBuilder(params, me)
			.andWhere(`user.id NOT IN (${followingUserQuery.getQuery()})`)
			.andWhere('user.updatedAt > :activeThreshold', { activeThreshold });
		activeUserQuery.setParameters(followingUserQuery.getParameters());

		const inactiveUserQuery = this.generateUserQueryBuilder(params, me)
			.andWhere(`user.id NOT IN (${followingUserQuery.getQuery()})`)
			.andWhere(new Brackets(qb => {
				qb
					.where('user.updatedAt IS NULL')
					.orWhere('user.updatedAt <= :activeThreshold', { activeThreshold });
			}));
		inactiveUserQuery.setParameters(followingUserQuery.getParameters());

		return [activeFollowingUsersQuery, inactiveFollowingUsersQuery, activeUserQuery, inactiveUserQuery];
	}

	/**
	 * ログインしていないユーザによる検索実行時のクエリ一覧を構築する.
	 * @param params
	 * @private
	 */
	@bindThis
	private buildSearchUserNoLoginQueries(params: {
		username?: string | null,
		host?: string | null,
		activeThreshold?: Date,
	}) {
		// デフォルト30日以内に更新されたユーザーをアクティブユーザーとする
		const activeThreshold = params.activeThreshold ?? defaultActiveThreshold();

		const activeUserQuery = this.generateUserQueryBuilder(params)
			.andWhere(new Brackets(qb => {
				qb
					.where('user.updatedAt IS NULL')
					.orWhere('user.updatedAt > :activeThreshold', { activeThreshold });
			}));

		const inactiveUserQuery = this.generateUserQueryBuilder(params)
			.andWhere('user.updatedAt <= :activeThreshold', { activeThreshold });

		return [activeUserQuery, inactiveUserQuery];
	}

	/**
	 * ユーザ検索クエリで共通する抽出条件をあらかじめ設定したクエリビルダを生成する.
	 * @param params
	 * @private
	 */
	@bindThis
	private generateUserQueryBuilder(params: {
		username?: string | null,
		host?: string | null,
	}, me?: MiUser | null): SelectQueryBuilder<MiUser> {
		const userQuery = this.usersRepository.createQueryBuilder('user');

		if (params.username) {
			userQuery.andWhere('user.usernameLower LIKE :username', { username: sqlLikeEscape(params.username.toLowerCase()) + '%' });
		}

		if (params.host) {
			if (params.host === this.config.hostname || params.host === '.') {
				userQuery.andWhere('user.host IS NULL');
			} else {
				userQuery.andWhere('user.host LIKE :host', {
					host: sqlLikeEscape(params.host.toLowerCase()) + '%',
				});
			}
		}

		userQuery.andWhere('user.isSuspended = FALSE');
		if (me) {
			this.generateBlockQueryForUsers(userQuery, me);
		}

		return userQuery;
	}

	@bindThis
	public async searchSuggestions(query: string, meId: MiUser['id'] | null, options: { limit: number; offset: number; host?: string }) {
		query = query.trim();
		const host = options.host?.trim().toLowerCase();
		if (!query && !host) return { items: [], hasMore: false, nextOffset: null };
		const username = query.toLowerCase();
		const qualified = host != null;
		const local = host === '.' || host === this.config.hostname;
		const activeThreshold = defaultActiveThreshold();
		const userQuery = this.usersRepository.createQueryBuilder('user')
			.setParameters({
				searchText: query,
				exactUsername: username,
				prefix: `${sqlLikeEscape(username)}%`,
				contains: `%${sqlLikeEscape(username)}%`,
			})
			.andWhere('user.isSuspended = FALSE')
			.andWhere('user.isDeleted = FALSE');
		if (meId != null) {
			this.generateBlockQueryForUsers(userQuery, { id: meId });
		}
		if (qualified) {
			if (query) userQuery.andWhere('user.usernameLower LIKE :prefix');
			if (local) userQuery.andWhere('user.host IS NULL');
			else if (host) userQuery.andWhere('user.host LIKE :host', { host: `${sqlLikeEscape(host)}%` });
		} else {
			userQuery.andWhere(new Brackets(qb => qb.where('user.updatedAt IS NULL').orWhere('user.updatedAt > :activeThreshold', { activeThreshold })));
		}
		const priority = `CASE WHEN user.usernameLower = :exactUsername THEN 0 WHEN lower(user.name) = :exactUsername THEN 1 WHEN user.usernameLower LIKE :prefix THEN 2 WHEN user.name ILIKE :prefix THEN 3 ELSE 4 END`;
		const rankedQuery = userQuery.clone().addSelect(priority, 'suggestionPriority')
			.orderBy('"suggestionPriority"', 'ASC').addOrderBy('user.updatedAt', 'DESC', 'NULLS LAST').addOrderBy('user.id', 'DESC');
		if (qualified) {
			// Username/host lookup is a structured prefix query, independent of the fulltext provider.
			const rows = await runSearchQuery(rankedQuery.offset(options.offset).limit(options.limit + 1));
			const hasMore = rows.length > options.limit;
			return { items: rows.slice(0, options.limit), hasMore, nextOffset: hasMore ? options.offset + options.limit : null };
		}
		let exactItems: MiUser[] = [];
		const meili = this.searchIndexService.provider === 'meilisearch';
		let offset = options.offset;
		if (meili) {
			await this.searchIndexService.ensureSuggestionsAvailable();
			// Even continuations page exact matches; odd continuations page the remaining index hits.
			// This keeps exact usernames/names first across page boundaries, not just within a batch.
			const indexPhase = options.offset % 2 === 1;
			if (!indexPhase) {
				exactItems = await runSearchQuery(rankedQuery
					.andWhere('(user.usernameLower = :exactUsername OR lower(user.name) = :exactUsername)')
					.offset(options.offset / 2).limit(options.limit + 1));
				if (exactItems.length > options.limit) {
					return { items: exactItems.slice(0, options.limit), hasMore: true, nextOffset: options.offset + options.limit * 2 };
				}
			}
			offset = indexPhase ? (options.offset - 1) / 2 : 0;
			userQuery.andWhere('user.usernameLower <> :exactUsername AND coalesce(lower(user.name), \'\') <> :exactUsername');
		}
		const requestLimit = options.limit - exactItems.length;
		const result = await this.searchIndexService.searchSuggestions('users', query, userQuery, {
			filter: [`(updatedAt = 0 OR updatedAt > ${activeThreshold.getTime()})`],
			sort: ['updatedAt:desc', 'id:desc'],
			attributesToSearchOn: ['name', 'username'],
			limit: requestLimit,
			offset,
		}, provider => {
			const matchedQuery = userQuery.clone();
			if (!qualified) {
				matchedQuery.andWhere(provider === 'sqlPgroonga'
					? `(coalesce(user.name, '') || ' ' || user.usernameLower) &@~ :searchText`
					: '(user.name ILIKE :contains OR user.usernameLower LIKE :contains)');
			}
			return runSearchQuery(matchedQuery
				.addSelect(priority, 'suggestionPriority')
				.orderBy('"suggestionPriority"', 'ASC')
				.addOrderBy('user.updatedAt', 'DESC', 'NULLS LAST')
				.addOrderBy('user.id', 'DESC')
				.offset(offset).limit(requestLimit + 1));
		});
		return { items: [...exactItems, ...result.items], hasMore: result.hasMore, nextOffset: result.nextOffset == null ? null : meili ? result.nextOffset * 2 + 1 : result.nextOffset };
	}

	@bindThis
	public async search(query: string, meId: MiUser['id'] | null, options: Partial<{
		page: number;
		pageSize: number;
		origin: 'local' | 'remote' | 'combined';
	}> = {}) {
		query = query.trim();
		const requestedPage = options.page ?? 1;
		const pageSize = options.pageSize ?? 20;
		if (!query) return { items: [], total: 0, page: 1, pageSize };
		const activeThreshold = new Date(Date.now() - (1000 * 60 * 60 * 24 * 30)); // 30日

		const isUsername = query.startsWith('@') && !query.includes(' ') && query.indexOf('@', 1) === -1;

		const username = (isUsername ? query.slice(1) : query).toLowerCase();
		const includeUsername = isUsername || this.userEntityService.validateLocalUsername(query);
		const exactNameMatch = `user.name ILIKE :query${includeUsername ? ' OR user.usernameLower LIKE :username' : ''}`;
		// 合并候选后统一分页，避免昵称和简介两次扫描、重复返回以及翻页漏项。
		const userQuery = this.usersRepository.createQueryBuilder('user')
			.setParameters({
				searchText: query,
				usernameSearch: username,
				query: `%${sqlLikeEscape(query)}%`,
				username: `${isUsername ? '' : '%'}${sqlLikeEscape(username)}%`,
			})
			.andWhere(new Brackets(qb => {
				qb
					.where('user.updatedAt IS NULL')
					.orWhere('user.updatedAt > :activeThreshold', { activeThreshold: activeThreshold });
			}))
			.andWhere('user.isSuspended = FALSE')
			.andWhere('user.isDeleted = FALSE');

		if (meId != null) this.generateBlockQueryForUsers(userQuery, { id: meId });

		if (options.origin === 'local') {
			userQuery.andWhere('user.host IS NULL');
		} else if (options.origin === 'remote') {
			userQuery.andWhere('user.host IS NOT NULL');
		}

		return this.searchIndexService.searchPage('users', isUsername ? username : query, userQuery, {
			filter: [`(updatedAt = 0 OR updatedAt > ${activeThreshold.getTime()})`, ...(options.origin === 'local' ? ['host IS NULL'] : options.origin === 'remote' ? ['host IS NOT NULL'] : [])],
			sort: ['updatedAt:desc', 'id:desc'],
			attributesToSearchOn: isUsername ? ['username'] : undefined,
			page: requestedPage,
			pageSize,
		}, provider => {
			const nameIds = this.usersRepository.createQueryBuilder('user').select('user.id')
				.where(provider === 'sqlPgroonga'
					? `(coalesce(user.name, '') || ' ' || user.usernameLower) &@~ :${isUsername ? 'usernameSearch' : 'searchText'}`
					: `(${exactNameMatch})`);
			const profileIds = this.userProfilesRepository.createQueryBuilder('prof').select('prof.userId')
				.where(provider === 'sqlPgroonga' ? 'prof.description::text &@~ :searchText' : 'prof.description ILIKE :query');
			return runSearchPage(userQuery.clone()
				.andWhere(`user.id IN (${nameIds.getQuery()} UNION ${profileIds.getQuery()})`)
				.addSelect(`CASE WHEN (${exactNameMatch}) THEN 0 ELSE 1 END`, 'searchPriority')
				.orderBy('"searchPriority"', 'ASC')
				.addOrderBy('user.updatedAt', 'DESC', 'NULLS LAST')
				.addOrderBy('user.id', 'DESC'), requestedPage, pageSize);
		});
	}

	private generateBlockQueryForUsers(q: SelectQueryBuilder<any>, me: { id: MiUser['id'] }): void {
		const blockedQuery = this.blockingsRepository.createQueryBuilder('blocking')
			.select('CASE WHEN blocking.blockerId = :blockingMeId THEN blocking.blockeeId ELSE blocking.blockerId END')
			.where('blocking.blockerId = :blockingMeId OR blocking.blockeeId = :blockingMeId', { blockingMeId: me.id });

		q.andWhere(new Brackets(qb => {
			qb.where('user.id IS NULL')
				.orWhere(`user.id NOT IN (${blockedQuery.getQuery()})`);
		}));
		q.setParameters(blockedQuery.getParameters());
	}
}
