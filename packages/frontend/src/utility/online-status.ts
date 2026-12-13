/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, defineAsyncComponent } from 'vue';
import type * as Misskey from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import { updateCurrentAccount } from '@/accounts.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { popup, toast } from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import type { AutoReplyStatus } from '@/utility/status-auto-reply.js';

// 菜单和头像会立即显示新状态，成功时不再额外提示。
async function updateStatus(params: Misskey.entities.IUpdateRequest): Promise<void> {
	try {
		const user = await misskeyApi('i/update', params);
		updateCurrentAccount({
			hideOnlineStatus: user.hideOnlineStatus,
			onlineStatusOverride: user.onlineStatusOverride,
			onlineStatus: user.onlineStatus,
			onlineStatusAutoReplies: user.onlineStatusAutoReplies,
		});
	} catch (error) {
		if (!isAccountSessionErrorHandled(error)) toast(i18n.ts.somethingHappened, 'error');
		throw error;
	}
}

export function saveOnlineStatusWithAutoReply(status: AutoReplyStatus, reply: string | null): Promise<void> {
	return updateStatus({
		onlineStatusOverride: status,
		onlineStatusAutoReplies: { [status]: reply },
	});
}

export function configureAutoReply(status: AutoReplyStatus): void {
	const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkAutoReplyDialog.vue')), {
		status,
		initialReply: $i?.onlineStatusAutoReplies?.[status],
		save: (reply) => saveOnlineStatusWithAutoReply(status, reply),
	}, { closed: () => dispose() });
}

export type SelectableOnlineStatus = 'online' | 'away' | 'busy' | 'doNotDisturb' | 'invisible';

export function selectOnlineStatus(status: SelectableOnlineStatus): Promise<void> | void {
	if (status === 'away' || status === 'busy' || status === 'doNotDisturb') {
		configureAutoReply(status);
		return;
	}
	return updateStatus({ onlineStatusOverride: status });
}

export function getOnlineStatusMenu(): MenuItem {
	// 他人看到所选状态；隐身或客户端断开约 10 分钟后，他人看到离线。
	const choices = [
		{ value: 'online', text: i18n.ts._onlineStatus.online },
		{ value: 'away', text: i18n.ts._onlineStatus.away },
		{ value: 'busy', text: i18n.ts._onlineStatus.busy },
		{ value: 'doNotDisturb', text: i18n.ts._onlineStatus.doNotDisturb },
		{ value: 'invisible', text: i18n.ts._onlineStatus.invisible },
	] as const;
	const selected = computed(() => $i?.onlineStatusOverride ?? 'online');
	return {
		type: 'parent',
		text: i18n.ts.onlineStatus,
		truncateCaption: true,
		// 显示自己选择的状态。账户里的活跃状态只是加载时的快照，正在使用时也可能是“未知”或“最近活跃”。
		caption: computed(() => !$i ? undefined : choices.find(choice => choice.value === selected.value)?.text),
		icon: 'ti ti-user-circle',
		children: [{
			type: 'grid',
			text: i18n.ts.onlineStatus,
			columns: 3,
			items: choices.map(choice => ({
				text: choice.text,
				title: i18n.ts._onlineStatus._descriptions[choice.value],
				status: choice.value,
				active: computed(() => selected.value === choice.value),
				actionOnActive: choice.value === 'away' || choice.value === 'busy' || choice.value === 'doNotDisturb',
				action: () => choice.value === 'away' || choice.value === 'busy' || choice.value === 'doNotDisturb'
					? configureAutoReply(choice.value)
					: updateStatus({ onlineStatusOverride: choice.value }),
			})),
		}],
	};
}
