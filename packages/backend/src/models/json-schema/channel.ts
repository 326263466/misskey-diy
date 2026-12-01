/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export const channelListingTypes = ['free', 'exclusive', 'paid'] as const;

export const packedChannelSchema = {
	type: 'object',
	properties: {
		id: {
			type: 'string',
			optional: false, nullable: false,
			format: 'id',
			example: 'xxxxxxxxxx',
		},
		createdAt: {
			type: 'string',
			optional: false, nullable: false,
			format: 'date-time',
		},
		lastNotedAt: {
			type: 'string',
			nullable: true, optional: false,
			format: 'date-time',
		},
		name: {
			type: 'string',
			optional: false, nullable: false,
		},
		listingType: {
			type: 'string', enum: channelListingTypes,
			optional: false, nullable: false,
			description: 'The channel’s admission type.',
		},
		canPost: {
			type: 'boolean',
			optional: false, nullable: false,
			description: 'Whether the current viewer can post in this channel.',
		},
		canRead: {
			type: 'boolean', optional: false, nullable: false,
			description: 'Whether the current viewer can read posts in the channel.',
		},
		admissionPrice: {
			type: 'integer', optional: false, nullable: true,
			description: 'One-time admission price in points, when configured for a paid channel.',
		},
		description: {
			type: 'string',
			optional: false, nullable: true,
		},
		userId: {
			type: 'string',
			nullable: true, optional: false,
			format: 'id',
		},
		bannerUrl: {
			type: 'string',
			format: 'url',
			nullable: true, optional: false,
		},
		bannerId: {
			type: 'string',
			nullable: true, optional: false,
			format: 'id',
		},
		pinnedNoteIds: {
			type: 'array',
			nullable: false, optional: false,
			items: {
				type: 'string',
				format: 'id',
			},
		},
		color: {
			type: 'string',
			optional: false, nullable: false,
		},
		isArchived: {
			type: 'boolean',
			optional: false, nullable: false,
		},
		usersCount: {
			type: 'number',
			nullable: false, optional: false,
		},
		notesCount: {
			type: 'number',
			nullable: false, optional: false,
		},
		isSensitive: {
			type: 'boolean',
			optional: false, nullable: false,
		},
		allowRenoteToExternal: {
			type: 'boolean',
			optional: false, nullable: false,
		},
		isFollowing: {
			type: 'boolean',
			optional: true, nullable: false,
		},
		isFavorited: {
			type: 'boolean',
			optional: true, nullable: false,
		},
		isMuting: {
			type: 'boolean',
			optional: true, nullable: false,
		},
		pinnedNotes: {
			type: 'array',
			optional: true, nullable: false,
			items: {
				type: 'object',
				optional: false, nullable: false,
				ref: 'Note',
			},
		},
		participantsCount: {
			type: 'number',
			optional: true, nullable: false,
			description: 'Number of users who currently have posts in the channel. Only included in detailed responses.',
		},
	},
} as const;
