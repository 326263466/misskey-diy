/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

type MutedIds = Set<string> & { nextExpiry?: number | null };

export function collectMutedIds<T extends { expiresAt: Date | null }>(mutings: T[], getId: (muting: T) => string): MutedIds {
	const ids = new Set<string>();
	let nextExpiry: number | null = null;
	for (const muting of mutings) {
		ids.add(getId(muting));
		if (muting.expiresAt == null) continue;
		const expiresAt = muting.expiresAt.getTime();
		if (nextExpiry == null || expiresAt < nextExpiry) nextExpiry = expiresAt;
	}
	return Object.assign(ids, { nextExpiry });
}

export const mutingCacheOptions = {
	lifetime: 30 * 60_000,
	memoryCacheLifetime: 60_000,
	validator: (value: MutedIds): boolean => value.nextExpiry !== undefined && (value.nextExpiry === null || value.nextExpiry > Date.now()),
	toRedisConverter: (value: MutedIds): string => JSON.stringify({ ids: [...value], nextExpiry: value.nextExpiry ?? null }),
	fromRedisConverter: (value: string): MutedIds | undefined => {
		const parsed = JSON.parse(value) as string[] | { ids?: string[]; nextExpiry?: number | null };
		// Older array entries carry no expiry information and must be fetched again.
		if (Array.isArray(parsed) || !Array.isArray(parsed.ids)) return undefined;
		return Object.assign(new Set(parsed.ids), { nextExpiry: parsed.nextExpiry ?? null });
	},
};
