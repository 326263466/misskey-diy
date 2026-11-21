/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { UserSearchService } from '@/core/UserSearchService.js';
import { RoleService } from '@/core/RoleService.js';
import { ApiError } from '@/server/api/error.js';
import { searchTimeoutError, searchProviderErrors } from '@/misc/search-query.js';

export const meta = {
	tags: ['users'],
	requireCredential: false,
	limit: { duration: 60 * 1000, max: 120 },
	description: 'Search lightweight user suggestions without calculating the total. Continue using nextOffset.',
	errors: {
		...searchProviderErrors,
		searchTimeout: searchTimeoutError,
		permissionDenied: {
			message: 'You are not assigned to a required role.',
			code: 'ROLE_PERMISSION_DENIED',
			kind: 'permission',
			id: '439d34cd-fa37-4f06-93eb-9479ae9a4e04',
		},
	},
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			items: { type: 'array', optional: false, nullable: false, items: { type: 'object', optional: false, nullable: false, ref: 'UserLite' } },
			hasMore: { type: 'boolean', optional: false, nullable: false },
			nextOffset: { type: 'integer', optional: false, nullable: true },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		query: { type: 'string', maxLength: 512 },
		host: { type: 'string', maxLength: 512 },
		limit: { type: 'integer', minimum: 1, maximum: 30, default: 10 },
		offset: { type: 'integer', minimum: 0, maximum: 1_000_000, default: 0 },
	},
	required: ['query'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private userEntityService: UserEntityService,
		private userSearchService: UserSearchService,
		private roleService: RoleService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const policies = await this.roleService.getUserPolicies(me?.id ?? null);
			if (!policies.canSearchUsers && !(me && await this.roleService.isAdministrator(me))) throw new ApiError(meta.errors.permissionDenied);
			const result = await this.userSearchService.searchSuggestions(ps.query, me?.id ?? null, { limit: ps.limit, offset: ps.offset, host: ps.host });
			return { ...result, items: await this.userEntityService.packMany(result.items, me, { schema: 'UserLite' }) };
		});
	}
}
