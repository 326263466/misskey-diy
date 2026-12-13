/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import ChannelsUpdate from '@/server/api/endpoints/channels/update.js';
import { MiChannel } from '@/models/Channel.js';
import type { ChannelsRepository } from '@/models/_.js';
import type { MiLocalUser } from '@/models/User.js';
import type { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import type { RoleService } from '@/core/RoleService.js';

describe('channels/update pinned notes', () => {
	const channelId = 'channel1';
	const owner = mock<MiLocalUser>({ id: 'owner1' });
	const pinIds = Array.from({ length: 50 }, (_, i) => `note${i}`);

	const transaction = { findOne: vi.fn(), update: vi.fn() };
	let endpoint: ChannelsUpdate;

	beforeEach(() => {
		transaction.findOne.mockResolvedValue(mock<MiChannel>({ id: channelId, userId: owner.id, listingType: 'free' }));
		transaction.update.mockClear();
		const channels = { manager: { transaction: async (action: (manager: typeof transaction) => Promise<void>) => action(transaction) } } as unknown as ChannelsRepository;
		const roles = mock<RoleService>();
		roles.isModerator.mockResolvedValue(false);
		endpoint = new ChannelsUpdate(channels, mock<ChannelEntityService>(), roles);
	});

	test('accepts a list at the limit without changing its order', async () => {
		await endpoint.exec({ channelId, pinnedNoteIds: pinIds }, owner, null);

		expect(transaction.update).toHaveBeenCalledWith(MiChannel, channelId, expect.objectContaining({ pinnedNoteIds: pinIds }));
	});

	test('rejects a list above the limit before saving it', async () => {
		await expect(endpoint.exec({ channelId, pinnedNoteIds: [...pinIds, 'extra'] }, owner, null))
			.rejects.toMatchObject({ code: 'INVALID_PARAM' });
		expect(transaction.update).not.toHaveBeenCalled();
	});

	test('rejects duplicate pins before saving them', async () => {
		await expect(endpoint.exec({ channelId, pinnedNoteIds: ['note1', 'note1'] }, owner, null))
			.rejects.toMatchObject({ code: 'INVALID_PARAM' });
		expect(transaction.update).not.toHaveBeenCalled();
	});

	test('allows the owner to clear all pins', async () => {
		await endpoint.exec({ channelId, pinnedNoteIds: [] }, owner, null);

		expect(transaction.update).toHaveBeenCalledWith(MiChannel, channelId, expect.objectContaining({ pinnedNoteIds: [] }));
	});
});
