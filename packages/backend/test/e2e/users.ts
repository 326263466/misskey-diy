/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'node:assert/strict';
import { CONTENT_LIMITS } from 'misskey-js';
import { beforeAll, describe, test } from 'vitest';
import { failedApiCall, signup, successfulApiCall } from '../utils.js';
import type * as Misskey from 'misskey-js';

describe('Profile fields', () => {
	let user: Misskey.entities.SignupResponse;
	beforeAll(async () => {
		user = await signup();
	});

	test('accepts names and values at the configured character limits', async () => {
		const field = { name: 'n'.repeat(CONTENT_LIMITS.profileFieldName), value: 'v'.repeat(CONTENT_LIMITS.profileFieldValue) };
		const profile = await successfulApiCall({ endpoint: 'i/update', parameters: { fields: [field] }, user });
		assert.strictEqual(profile.fields[0].name, field.name);
		assert.strictEqual(profile.fields[0].value, field.value);
	});

	test.each([
		{ name: 'n'.repeat(CONTENT_LIMITS.profileFieldName + 1), value: 'v' },
		{ name: 'n', value: 'v'.repeat(CONTENT_LIMITS.profileFieldValue + 1) },
	])('keeps the branch limits for new profile fields ($#)', async field => {
		await failedApiCall({ endpoint: 'i/update', parameters: { fields: [field] }, user }, {
			status: 400,
			code: 'CONTENT_TOO_LONG',
			id: '7a10688d-14c1-4bbf-bd3d-40314aedf6d8',
		});
	});

	test.each([
		{ name: 'n'.repeat(257), value: 'v' },
		{ name: 'n', value: 'v'.repeat(1501) },
	])('rejects a field exceeding its character limit ($#)', async field => {
		await failedApiCall({ endpoint: 'i/update', parameters: { fields: [field] }, user }, {
			status: 400,
			code: 'INVALID_PARAM',
			id: '3d81ceae-475f-4600-b2a8-2bc116157532',
		});
	});
});
