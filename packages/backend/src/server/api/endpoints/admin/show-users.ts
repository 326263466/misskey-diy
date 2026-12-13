/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { URL } from 'node:url';
import { Inject, Injectable } from '@nestjs/common';
import { Brackets } from 'typeorm';
import type { Config } from '@/config.js';
import type { UsersRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { DI } from '@/di-symbols.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import { RoleService } from '@/core/RoleService.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requireModerator: true,
	kind: 'read:admin:show-user',

	res: paginationResponse({
		type: 'array',
		nullable: false, optional: false,
		items: {
			type: 'object',
			nullable: false, optional: false,
			ref: 'UserDetailed',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		sort: { type: 'string', enum: ['+follower', '-follower', '+createdAt', '-createdAt', '+updatedAt', '-updatedAt', '+lastActiveDate', '-lastActiveDate'] },
		state: { type: 'string', enum: ['all', 'alive', 'available', 'admin', 'moderator', 'adminOrModerator', 'suspended'], default: 'all' },
		origin: { type: 'string', enum: ['combined', 'local', 'remote'], default: 'combined' },
		search: { type: 'string', nullable: true, maxLength: 200, default: null },
		hostname: {
			type: 'string',
			nullable: true,
			default: null,
			description: 'The local host is represented with `null`.',
		},
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		private userEntityService: UserEntityService,
		private roleService: RoleService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.usersRepository.createQueryBuilder('user');

			switch (ps.state) {
				case 'available': query.where('user.isSuspended = FALSE'); break;
				case 'alive': query.where('user.updatedAt > :date', { date: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5) }); break;
				case 'suspended': query.where('user.isSuspended = TRUE'); break;
				case 'admin': {
					const adminIds = await this.roleService.getAdministratorIds();
					if (adminIds.length === 0) return { total: 0, items: [], page: 1, pageSize: ps.pageSize };
					query.where('user.id IN (:...adminIds)', { adminIds: adminIds });
					break;
				}
				case 'moderator': {
					const moderatorIds = await this.roleService.getModeratorIds({ includeAdmins: false });
					if (moderatorIds.length === 0) return { total: 0, items: [], page: 1, pageSize: ps.pageSize };
					query.where('user.id IN (:...moderatorIds)', { moderatorIds: moderatorIds });
					break;
				}
				case 'adminOrModerator': {
					const adminOrModeratorIds = await this.roleService.getModeratorIds({ includeAdmins: true });
					if (adminOrModeratorIds.length === 0) return { total: 0, items: [], page: 1, pageSize: ps.pageSize };
					query.where('user.id IN (:...adminOrModeratorIds)', { adminOrModeratorIds: adminOrModeratorIds });
					break;
				}
			}

			switch (ps.origin) {
				case 'local': query.andWhere('user.host IS NULL'); break;
				case 'remote': query.andWhere('user.host IS NOT NULL'); break;
			}

			// 过滤系统账户（system_account 表记录以及本地保留的带点号系统账号），不计入普通用户列表。
			query.andWhere('NOT EXISTS (SELECT 1 FROM system_account sa WHERE sa."userId" = user.id)');
			query.andWhere('NOT (user.host IS NULL AND user."usernameLower" LIKE :systemDot)', { systemDot: '%.%' });

			if (ps.hostname) {
				query.andWhere('user.host = :hostname', { hostname: ps.hostname.toLowerCase() });
			}

			const search = ps.search?.trim();
			if (search) {
				const account = /^@?([^@\s]+)@([^@\s\/\\?#]+)$/.exec(search);
				if (account) {
					query.andWhere('user.usernameLower = :searchUsername', { searchUsername: account[1].toLowerCase() });
					let host: string;
					try {
						// 域名转为数据库中的 IDN 表示，显式端口不能随 URL 默认端口消失。
						host = new URL(`https://${account[2]}`).hostname + (account[2].match(/:\d+$/)?.[0] ?? '');
					} catch {
						return { total: 0, items: [], page: 1, pageSize: ps.pageSize };
					}
					if (host === this.config.host.toLowerCase()) {
						query.andWhere('user.host IS NULL');
					} else {
						query.andWhere('user.host = :searchHost', { searchHost: host });
					}
				} else {
					const keyword = search.startsWith('@') ? search.slice(1) : search;
					query.andWhere(new Brackets(qb => {
						qb.where('user.name ILIKE :searchName', { searchName: `%${sqlLikeEscape(keyword)}%` });
						qb.orWhere('user.usernameLower LIKE :searchUsername', { searchUsername: `%${sqlLikeEscape(keyword.toLowerCase())}%` });
						qb.orWhere('user.id = :searchId', { searchId: search });
					}));
				}
			}

			const total = await query.clone().getCount();
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));

			switch (ps.sort) {
				case '+follower': query.orderBy('user.followersCount', 'DESC'); break;
				case '-follower': query.orderBy('user.followersCount', 'ASC'); break;
				case '+createdAt': query.orderBy('user.id', 'DESC'); break;
				case '-createdAt': query.orderBy('user.id', 'ASC'); break;
				case '+updatedAt': query.orderBy('user.updatedAt', 'DESC', 'NULLS LAST'); break;
				case '-updatedAt': query.orderBy('user.updatedAt', 'ASC', 'NULLS FIRST'); break;
				case '+lastActiveDate': query.orderBy('user.lastActiveDate', 'DESC', 'NULLS LAST'); break;
				case '-lastActiveDate': query.orderBy('user.lastActiveDate', 'ASC', 'NULLS FIRST'); break;
				default: query.orderBy('user.id', 'ASC'); break;
			}
			if (ps.sort != null && !['+createdAt', '-createdAt'].includes(ps.sort)) query.addOrderBy('user.id', 'DESC');

			query.limit(ps.pageSize);
			query.offset((page - 1) * ps.pageSize);

			const users = await query.getMany();

			const items = await this.userEntityService.packMany(users, me, { schema: 'UserDetailed' });
			return { total, items, page, pageSize: ps.pageSize };
		});
	}
}
