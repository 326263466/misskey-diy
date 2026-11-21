/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Schema } from '@/misc/json-schema.js';

export const paginationParams = {
	page: { type: 'integer', minimum: 1, default: 1 },
	pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
} as const;

export function paginationResponse<const T extends Schema & { type: 'array' }>(items: T) {
	return {
		type: 'object',
		optional: false,
		nullable: false,
		properties: {
			items: { ...items, optional: false, nullable: false },
			total: { type: 'integer', minimum: 0, optional: false, nullable: false },
			page: { type: 'integer', minimum: 1, optional: false, nullable: false },
			pageSize: { type: 'integer', minimum: 1, maximum: 100, optional: false, nullable: false },
		},
	} as const;
}
