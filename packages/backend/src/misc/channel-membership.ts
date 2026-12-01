/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { In, type EntityManager } from 'typeorm';
import { MiChannelMembership } from '@/models/ChannelMembership.js';
import { MiChannel } from '@/models/Channel.js';

type ChannelAccess = Pick<MiChannel, 'id' | 'userId' | 'listingType'>;

export const channelMembershipRequired = {
	message: 'Membership in this channel is required.',
	code: 'CHANNEL_MEMBERSHIP_REQUIRED',
	id: '7e2da0bd-3dd7-4eba-8934-31362ff70145',
	kind: 'permission',
} as const;

export async function getParticipatingChannelIds(manager: EntityManager, channels: ChannelAccess[], userId?: string): Promise<Set<string>> {
	const allowed = new Set<string>();
	if (userId == null) return allowed;

	const restricted = new Map<string, MiChannel['listingType']>();
	for (const channel of channels) {
		if (channel.listingType === 'free' || channel.userId === userId) allowed.add(channel.id);
		else restricted.set(channel.id, channel.listingType);
	}
	if (restricted.size === 0) return allowed;

	const memberships = await manager.findBy(MiChannelMembership, { userId, channelId: In([...restricted.keys()]) });
	for (const membership of memberships) {
		if (membership.listingType === restricted.get(membership.channelId)) allowed.add(membership.channelId);
	}
	return allowed;
}

export async function readableChannels(manager: EntityManager, ids: string[], userId: string | null): Promise<Map<string, boolean>> {
	if (ids.length === 0) return new Map();
	const channels = await manager.find(MiChannel, { where: { id: In(ids) }, select: { id: true, userId: true, listingType: true } });
	const participating = await getParticipatingChannelIds(manager, channels, userId ?? undefined);
	return new Map(channels.map(channel => [channel.id, channel.listingType === 'free' || participating.has(channel.id)]));
}

/** Used before LIMIT in feeds and searches. Only code-owned note column expressions are accepted. */
export function readableChannelCondition(column: 'note.channelId' | 'note.renoteChannelId', signedIn: boolean): string {
	const member = signedIn ? ` OR c."userId" = :circleViewer OR EXISTS (
		SELECT 1 FROM channel_membership m WHERE m."channelId" = c.id AND m."userId" = :circleViewer AND m."listingType" = c."listingType")` : '';
	return `(${column} IS NULL OR EXISTS (SELECT 1 FROM channel c WHERE c.id = ${column} AND (c."listingType" = 'free'${member})))`;
}
