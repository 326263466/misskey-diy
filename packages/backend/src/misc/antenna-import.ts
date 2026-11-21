/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import _Ajv from 'ajv';
import { CONTENT_LIMITS } from 'misskey-js';
import type { Schema, SchemaType } from '@/misc/json-schema.js';

const Ajv = _Ajv.default;

const exportedAntennaSchema = {
	type: 'object',
	properties: {
		name: { type: 'string', minLength: 1, maxLength: CONTENT_LIMITS.collectionName },
		src: { type: 'string', enum: ['home', 'all', 'users', 'list', 'users_blacklist'] },
		userListAccts: {
			type: 'array',
			items: { type: 'string' },
			nullable: true,
		},
		keywords: { type: 'array', items: {
			type: 'array', items: { type: 'string' },
		} },
		excludeKeywords: { type: 'array', items: {
			type: 'array', items: { type: 'string' },
		} },
		users: { type: 'array', items: { type: 'string' } },
		caseSensitive: { type: 'boolean' },
		localOnly: { type: 'boolean' },
		excludeBots: { type: 'boolean' },
		withReplies: { type: 'boolean' },
		withFile: { type: 'boolean' },
		excludeNotesInSensitiveChannel: { type: 'boolean' },
	},
	required: ['name', 'src', 'keywords', 'excludeKeywords', 'users', 'caseSensitive', 'withReplies', 'withFile'],
} as const satisfies Schema;

export type ExportedAntenna = SchemaType<typeof exportedAntennaSchema>;

// 接口与队列共用格式；旧备份中的可选字段仍可省略。
const validate = new Ajv().compile<ExportedAntenna>(exportedAntennaSchema);

export function validateExportedAntenna(value: unknown): value is ExportedAntenna {
	if (!validate(value)) return false;
	// 列表 ID 无法跨实例恢复，列表源必须有账号快照才能转换成用户源。
	return value.src !== 'list' || value.userListAccts != null;
}
