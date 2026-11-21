/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { UserSearchService } from '@/core/UserSearchService.js';
import { RoleService } from '@/core/RoleService.js';
import { ApiError } from '@/server/api/error.js';
import { searchTimeoutError, searchProviderErrors } from '@/misc/search-query.js';

export const meta = {
	tags: ['users'],

	requireCredential: false,
	limit: { duration: 60 * 1000, max: 60 },

	description: 'Search for users.',

	errors: {
		...searchProviderErrors,
		searchTimeout: searchTimeoutError,
		permissionDenied: {
			message: 'You are not assigned to a required role.',
			code: 'ROLE_PERMISSION_DENIED',
			kind: 'permission',
			id: '8e8def46-653b-4cdb-81a5-d29597240528',
		},
	},

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'User',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		query: { type: 'string', minLength: 1, maxLength: 512 },
		origin: { type: 'string', enum: ['local', 'remote', 'combined'], default: 'combined' },
		detail: { type: 'boolean', default: true },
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
			if (!policies.canSearchUsers && !(me && await this.roleService.isAdministrator(me))) {
				throw new ApiError(meta.errors.permissionDenied);
			}
			const result = await this.userSearchService.search(ps.query.trim(), me?.id ?? null, {
				page: ps.page,
				pageSize: ps.pageSize,
				origin: ps.origin,
			});

			const items = await this.userEntityService.packMany(result.items, me, { schema: ps.detail ? 'UserDetailed' : 'UserLite' });
			return { ...result, items };
		});
	}
}
