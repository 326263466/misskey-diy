/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EntityManager } from 'typeorm';

/** Acquire after note/author locks, before changing any channel membership. */
export async function lockNoteChannels(transaction: EntityManager, channelIds: (string | null)[]): Promise<string[]> {
	const ids = [...new Set(channelIds.filter((id): id is string => id != null))].sort();
	if (ids.length > 0) await transaction.query('SELECT id FROM channel WHERE id = ANY($1::varchar[]) ORDER BY id FOR UPDATE', [ids]);
	return ids;
}

/** Recompute while holding the same locks used by creation, deletion and moves. */
export async function refreshNoteChannelStats(transaction: EntityManager, channelIds: string[]): Promise<void> {
	if (channelIds.length === 0) return;
	await transaction.query(`
		UPDATE channel c SET
			"notesCount" = (SELECT COUNT(*) FROM note n WHERE n."channelId" = c.id),
			"usersCount" = (SELECT COUNT(DISTINCT n."userId") FROM note n WHERE n."channelId" = c.id),
			"pinnedNoteIds" = ARRAY(SELECT id FROM unnest(c."pinnedNoteIds") WITH ORDINALITY AS pin(id, position)
				WHERE EXISTS (SELECT 1 FROM note n WHERE n.id = pin.id AND n."channelId" = c.id) ORDER BY position)
		WHERE c.id = ANY($1::varchar[])
	`, [channelIds]);
}
