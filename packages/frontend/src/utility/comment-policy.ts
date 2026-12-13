/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { commentPolicies, commentSettings } from '@/types/comments.js';
import type { CommentSettings } from '@/types/comments.js';

export function commentPolicyLabel(settings: CommentSettings): string {
	return settings.commentPolicy === 'followers' && settings.commentMinFollowDays > 0
		? i18n.tsx._commentPolicy.followersForDays({ days: settings.commentMinFollowDays })
		: i18n.ts._commentPolicy[settings.commentPolicy];
}

export function commentRestriction(settings: Partial<CommentSettings> & { canComment?: boolean }, signedIn: boolean): string | null {
	if (settings.commentPolicy === 'closed') return i18n.ts._commentPolicy.closedNotice;
	if (settings.canComment === true) return null;
	if (settings.commentPolicy === 'mutuals') return i18n.ts._commentPolicy.mutualsNotice;
	if (settings.commentPolicy === 'followers') return settings.commentMinFollowDays
		? i18n.tsx._commentPolicy.followersDaysNotice({ days: settings.commentMinFollowDays })
		: i18n.ts._commentPolicy.followersNotice;
	return signedIn && settings.canComment === false ? i18n.ts._commentPolicy.unavailable : null;
}

export async function chooseCommentPolicy(current: CommentSettings): Promise<CommentSettings | null> {
	const days = [0, 30, 90, 180, 365];
	if (!days.includes(current.commentMinFollowDays)) days.push(current.commentMinFollowDays);
	const choice = await os.form(i18n.ts._commentPolicy.title, {
		commentPolicy: {
			type: 'enum', label: i18n.ts._commentPolicy.who, default: current.commentPolicy,
			enum: commentPolicies.map(value => ({ value, label: i18n.ts._commentPolicy[value] })),
		},
		commentMinFollowDays: {
			type: 'enum', label: i18n.ts._commentPolicy.minDays, default: current.commentMinFollowDays,
			hidden: values => values.commentPolicy !== 'followers',
			enum: days.sort((a, b) => a - b).map(value => ({ value, label: value === 0 ? i18n.ts._commentPolicy.anyDuration : i18n.tsx._commentPolicy.days({ days: value }) })),
		},
	});
	return choice.canceled ? null : commentSettings(choice.result);
}
