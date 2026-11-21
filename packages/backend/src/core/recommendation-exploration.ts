/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash } from 'node:crypto';

export function getExplorationWeight(seed: string, authorId: string): number {
	const value = createHash('sha256').update(JSON.stringify([seed, authorId])).digest().readUInt32BE(0);
	return 0.95 + value / 0xffffffff * 0.1;
}
