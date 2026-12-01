/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import type * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { isFollowingVisibleForMe, isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';

export function openUserFollowDialog(user: Misskey.entities.UserDetailed, type: 'following' | 'followers'): void {
	if (!(type === 'following' ? isFollowingVisibleForMe(user) : isFollowersVisibleForMe(user))) return;
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkUserFollowDialog.vue')), { user, type }, {
		closed: () => dispose(),
	});
}
