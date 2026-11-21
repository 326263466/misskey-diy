/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { toUnicode } from 'punycode.js';
import { computed, defineAsyncComponent, ref, unref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import type { Ref } from 'vue';
import { host, url } from '@@/js/config.js';
import type { Router } from '@/router.js';
import type { MenuItem, MenuSwitch } from '@/types/menu.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { $i, iAmAdmin, iAmModerator } from '@/i.js';
import { antennasCache, userListsCache } from '@/cache.js';
import { mainRouter } from '@/router.js';
import { genEmbedCode } from '@/utility/get-embed-code.js';
import { prefer } from '@/preferences.js';
import { getPluginHandlers } from '@/plugin.js';
import { openShareDialog } from '@/utility/share-dialog.js';
import { globalEvents } from '@/events.js';
import { getUserBlockingState, updateUserBlocking } from '@/utility/user-blocking.js';
import { getAbuseReportMenu } from '@/utility/abuse-report.js';
import { editUserMemo } from '@/utility/user-memo.js';
import { captureUserRemarkAccount, isUserRemarkAccountCurrent } from '@/composables/use-user-remark.js';

type UserMenuOptions = {
	profileRemark?: {
		name: string | null;
		busy: boolean;
		failed: boolean;
		edit: () => void | Promise<void>;
		retry: () => void | Promise<void>;
	};
};

export function getUserMenu(user: Misskey.entities.UserDetailed, router: Router = mainRouter, options: UserMenuOptions = {}) {
	const meId = $i ? $i.id : null;
	user.isBlocking = getUserBlockingState(user.id) ?? user.isBlocking;

	const cleanups = [] as (() => void)[];
	const token = $i?.token ?? null;
	const privateAccount = captureUserRemarkAccount();
	let closed = false;
	let switchRevision = 0;
	let moderationNoteDraft: string | null = null;
	type SwitchState = { item: MenuSwitch; sync: (value: boolean, revision: number) => void; confirmed: () => boolean };
	const listSwitches = new Map<string, SwitchState>();
	const roleSwitches = new Map<string, SwitchState & { editable: Ref<boolean> }>();

	// 同一菜单重新展开子菜单时复用状态，避免在途请求被另一个开关绕过。
	function createSwitch(text: string, initial: boolean, update: (value: boolean) => Promise<boolean>, editable = ref(true)): SwitchState {
		const checked = ref(initial);
		const pending = ref(false);
		let confirmed = initial;
		let requested = initial;
		let lastWrite = 0;
		let restoring = false;
		const restore = (value: boolean) => {
			restoring = true;
			checked.value = value;
			restoring = false;
		};
		cleanups.push(watch(checked, async value => {
			if (restoring) return;
			if (closed || !editable.value || pending.value) {
				restore(pending.value ? requested : confirmed);
				return;
			}
			if (value === confirmed) return;
			requested = value;
			lastWrite = ++switchRevision;
			pending.value = true;
			try {
				if (await update(value)) confirmed = value;
			} catch {
				// 请求入口已提示错误，按服务端确认值恢复。
			} finally {
				lastWrite = ++switchRevision;
				restore(confirmed);
				pending.value = false;
			}
		}, { flush: 'sync' }));
		return {
			item: { type: 'switch', text, ref: checked, disabled: computed(() => pending.value || !editable.value) },
			confirmed: () => confirmed,
			sync: (value, revision) => {
				if (pending.value || lastWrite > revision) return;
				confirmed = value;
				restore(value);
			},
		};
	}

	// 菜单关闭后看不到状态变化，需要成功提示；失败提示由 apiWithDialog 处理
	async function toggleMute() {
		if (user.isMuted) {
			os.apiWithDialog('mute/delete', {
				userId: user.id,
			}).then(() => {
				user.isMuted = false;
				os.toast(i18n.ts.unmuted, 'success');
			}, () => {});
		} else {
			const { canceled, result: period } = await os.select({
				title: i18n.ts.mutePeriod,
				items: [{
					value: 'indefinitely', label: i18n.ts.indefinitely,
				}, {
					value: 'tenMinutes', label: i18n.ts.tenMinutes,
				}, {
					value: 'oneHour', label: i18n.ts.oneHour,
				}, {
					value: 'oneDay', label: i18n.ts.oneDay,
				}, {
					value: 'oneWeek', label: i18n.ts.oneWeek,
				}],
				default: 'indefinitely',
			});
			if (canceled) return;

			const expiresAt = period === 'indefinitely' ? null
				: period === 'tenMinutes' ? Date.now() + (1000 * 60 * 10)
				: period === 'oneHour' ? Date.now() + (1000 * 60 * 60)
				: period === 'oneDay' ? Date.now() + (1000 * 60 * 60 * 24)
				: period === 'oneWeek' ? Date.now() + (1000 * 60 * 60 * 24 * 7)
				: null;

			os.apiWithDialog('mute/create', {
				userId: user.id,
				expiresAt,
			}).then(() => {
				user.isMuted = true;
				os.toast(i18n.ts.muted, 'success');
			}, () => {});
		}
	}

	async function toggleRenoteMute() {
		os.apiWithDialog(user.isRenoteMuted ? 'renote-mute/delete' : 'renote-mute/create', {
			userId: user.id,
		}).then(() => {
			user.isRenoteMuted = !user.isRenoteMuted;
			os.toast(user.isRenoteMuted ? i18n.ts.renoteMuted : i18n.ts.renoteUnmuted, 'success');
		}, () => {});
	}

	let changingBlock = false;

	async function toggleBlock() {
		if (changingBlock) return;
		changingBlock = true;
		try {
			const blocking = !(getUserBlockingState(user.id) ?? user.isBlocking);
			if (!await getConfirmed(blocking ? i18n.ts.blockConfirm : i18n.ts.unblockConfirm)) return;
			await os.apiWithDialog(blocking ? 'blocking/create' : 'blocking/delete', { userId: user.id });
			user.isBlocking = blocking;
			updateUserBlocking(user.id, blocking);
			os.toast(blocking ? i18n.ts.youBlockedThisUser : i18n.ts.unblocked, 'success');
		} catch {
			// 接口已提示错误，失败时保留拉黑状态。
		} finally {
			changingBlock = false;
		}
	}

	async function toggleNotify() {
		os.apiWithDialog('following/update', {
			userId: user.id,
			notify: user.notify === 'normal' ? 'none' : 'normal',
		}).then(() => {
			user.notify = user.notify === 'normal' ? 'none' : 'normal';
			os.toast(user.notify === 'normal' ? i18n.ts.notifyNotesEnabled : i18n.ts.notifyNotesDisabled, 'success');
		}, () => {});
	}

	async function getConfirmed(text: string): Promise<boolean> {
		const confirm = await os.confirm({
			type: 'warning',
			title: i18n.ts.areYouSure,
			text,
		});

		return !confirm.canceled;
	}

	async function userInfoUpdate() {
		os.apiWithDialog('federation/update-remote-user', {
			userId: user.id,
		}).then(() => {
			os.toast(i18n.ts.updated, 'success');
		}, () => {});
	}

	async function invalidateFollow() {
		if (!await getConfirmed(i18n.ts.breakFollowConfirm)) return;

		os.apiWithDialog('following/invalidate', {
			userId: user.id,
		}).then(() => {
			user.isFollowed = !user.isFollowed;
			os.toast(i18n.ts.followerRemoved, 'success');
		}, () => {});
	}

	async function editMemo(): Promise<void> {
		if (!isUserRemarkAccountCurrent(privateAccount)) return;
		let userDetailed: Misskey.entities.UserDetailed;
		try {
			userDetailed = await misskeyApi('users/show', {
				userId: user.id,
			}, privateAccount.token);
		} catch (error) {
			if (isUserRemarkAccountCurrent(privateAccount) && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
			return;
		}

		if (!isUserRemarkAccountCurrent(privateAccount)) return;
		await editUserMemo(user.id, userDetailed.memo, privateAccount);
	}

	const menuItems: MenuItem[] = [];

	if (iAmModerator) {
		menuItems.push({
			icon: 'ti ti-user-exclamation',
			text: i18n.ts.moderation,
			action: () => {
				router.push('/admin/user/:userId', {
					params: {
						userId: user.id,
					},
				});
			},
		}, {
			icon: 'ti ti-note',
			text: user.moderationNote ? i18n.ts.moderationNote : i18n.ts.addModerationNote,
			action: async () => {
				const { canceled, result } = await os.form(i18n.ts.moderationNote, {
					text: {
						type: 'string',
						multiline: true,
						label: i18n.ts.moderationNote,
						description: i18n.ts.moderationNoteDescription,
						default: moderationNoteDraft ?? user.moderationNote ?? '',
					},
				});
				if (canceled) {
					moderationNoteDraft = null;
					return;
				}
				const text = result.text ?? '';
				if (text === (user.moderationNote ?? '')) {
					moderationNoteDraft = null;
					return;
				}
				moderationNoteDraft = text;
				try {
					await os.apiWithDialog('admin/update-user-note', { userId: user.id, text }, token);
					user.moderationNote = text;
					moderationNoteDraft = null;
				} catch {
					// apiWithDialog 已提示错误，保留草稿供下次编辑。
				}
			},
		}, { type: 'divider' });
	}

	menuItems.push({
		icon: 'ti ti-at',
		text: i18n.ts.copyUsername,
		action: () => {
			copyToClipboard(`@${user.username}@${user.host ?? host}`);
		},
	});

	menuItems.push({
		icon: 'ti ti-link',
		text: i18n.ts.copyProfileUrl,
		action: () => {
			const canonical = user.host === null ? `@${user.username}` : `@${user.username}@${toUnicode(user.host)}`;
			copyToClipboard(`${url}/${canonical}`);
		},
	});
	menuItems.push({
		icon: 'ti ti-share',
		text: i18n.ts.share,
		action: () => {
			const canonical = user.host === null ? `@${user.username}` : `@${user.username}@${toUnicode(user.host)}`;
			openShareDialog({ title: user.name ?? user.username, url: `${url}/${canonical}` });
		},
	});

	menuItems.push({
		icon: 'ti ti-rss',
		text: i18n.ts.copyRSS,
		action: () => {
			copyToClipboard(`${user.host ?? host}/@${user.username}.atom`);
		},
	});

	menuItems.push({
		icon: 'ti ti-qrcode',
		text: i18n.ts._qr.showUser,
		action: () => {
			const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkUserQrDialog.vue')), { user }, {
				closed: () => dispose(),
			});
		},
	});

	if (user.host != null && user.url != null) {
		menuItems.push({
			icon: 'ti ti-external-link',
			text: i18n.ts.showOnRemote,
			action: () => {
				if (user.url == null) return;
				window.open(user.url, '_blank', 'noopener');
			},
		});
	} else {
		menuItems.push({
			icon: 'ti ti-code',
			text: i18n.ts.embed,
			type: 'parent',
			children: [{
				text: i18n.ts.noteOfThisUser,
				action: () => {
					genEmbedCode('user-timeline', user.id);
				},
			}], // TODO: ユーザーカードの埋め込みなど
		});
	}

	if ($i && meId === user.id) {
		menuItems.push({
			icon: 'ti ti-qrcode',
			text: i18n.ts.qr,
			action: () => {
				router.push('/qr');
			},
		});
	}

	if ($i) {
		menuItems.push({ type: 'divider' });
		const remark = options.profileRemark;
		if (remark && isUserRemarkAccountCurrent(privateAccount)) {
			const text = remark.failed ? i18n.ts._userIdentity.retryRemarkName
				: remark.name ? i18n.ts._userIdentity.editRemarkName : i18n.ts._userIdentity.addRemarkName;
			menuItems.push(remark.busy ? { type: 'label', text } : {
				icon: remark.failed ? 'ti ti-refresh' : 'ti ti-user-edit',
				text,
				action: () => {
					if (closed || !isUserRemarkAccountCurrent(privateAccount)) return;
					return remark.failed ? remark.retry() : remark.edit();
				},
			});
		}
		menuItems.push({
			icon: 'ti ti-pencil',
			text: i18n.ts.editMemo,
			action: editMemo,
		}, {
			type: 'parent',
			icon: 'ti ti-users-group',
			text: i18n.ts.addToList,
			children: async () => {
				const revision = switchRevision;
				const lists = await userListsCache.fetch();
				if (closed) return [];
				return lists.map(list => {
					const existing = listSwitches.get(list.id);
					if (existing) {
						existing.item.text = list.name;
						existing.sync(list.userIds?.includes(user.id) ?? false, revision);
						// 旧缓存请求迟到时，按确认结果修正成员集合。
						if (!unref(existing.item.disabled)) {
							const index = list.userIds?.indexOf(user.id) ?? -1;
							if (existing.confirmed()) {
								if (index === -1) list.userIds?.push(user.id);
							} else if (index !== -1) {
								list.userIds?.splice(index, 1);
							}
						}
						return existing.item;
					}
					const state = createSwitch(list.name, list.userIds?.includes(user.id) ?? false, async listed => {
						await os.apiWithDialog(listed ? 'users/lists/push' : 'users/lists/pull', { listId: list.id, userId: user.id }, token);
						if (listed) {
							if (!list.userIds?.includes(user.id)) list.userIds?.push(user.id);
						} else {
							const index = list.userIds?.indexOf(user.id) ?? -1;
							if (index !== -1) list.userIds?.splice(index, 1);
						}
						userListsCache.delete();
						return true;
					});
					listSwitches.set(list.id, state);
					return state.item;
				});
			},
		}, {
			type: 'parent',
			icon: 'ti ti-rss',
			text: i18n.ts.addToAntenna,
			children: async () => {
				const antennas = await antennasCache.fetch();
				const canonical = user.host === null ? `@${user.username}` : `@${user.username}@${toUnicode(user.host)}`;
				return antennas.filter((a) => a.src === 'users').map(antenna => ({
					text: antenna.name,
					action: async () => {
						await os.apiWithDialog('antennas/update', {
							antennaId: antenna.id,
							name: antenna.name,
							keywords: antenna.keywords,
							excludeKeywords: antenna.excludeKeywords,
							src: antenna.src,
							userListId: antenna.userListId,
							users: [...antenna.users, canonical],
							caseSensitive: antenna.caseSensitive,
							withReplies: antenna.withReplies,
							withFile: antenna.withFile,
						});
						os.toast(i18n.ts.added, 'success');
						antennasCache.delete();
					},
				}));
			},
		});
	}

	if ($i && meId !== user.id) {
		if (iAmModerator) {
			menuItems.push({
				type: 'parent',
				icon: 'ti ti-badges',
				text: i18n.ts.roles,
				children: async () => {
					// 每次展开都读取最新的角色和对方当前的分配，结果因查看者和对象而异。
					const revision = switchRevision;
					const [roles, target] = await Promise.all([
						misskeyApi('admin/roles/list', { limit: 100 }, token),
						misskeyApi('admin/show-user', { userId: user.id }, token),
					]);
					if (closed) return [];
					const assignedRoleIds = new Set(target.roles.map(role => role.id));

					return roles.filter(r => r.target === 'manual').map(r => {
						const editable = ref(Boolean(iAmAdmin || r.canEditMembersByModerator));
						const existing = roleSwitches.get(r.id);
						if (existing) {
							existing.editable.value = editable.value;
							existing.item.text = r.name;
							existing.item.caption = editable.value ? undefined : i18n.ts._role.adminOnlyMembers;
							existing.sync(assignedRoleIds.has(r.id), revision);
							return existing.item;
						}
						const state = createSwitch(r.name, assignedRoleIds.has(r.id), async value => {
							if (!value) {
								await os.apiWithDialog('admin/roles/unassign', { roleId: r.id, userId: user.id }, token);
								globalEvents.emit('userRolesUpdated', user.id);
								return true;
							}
							const { canceled, result: period } = await os.select({
								title: i18n.ts.period + ': ' + r.name,
								items: [{
									value: 'indefinitely', label: i18n.ts.indefinitely,
								}, {
									value: 'oneHour', label: i18n.ts.oneHour,
								}, {
									value: 'oneDay', label: i18n.ts.oneDay,
								}, {
									value: 'oneWeek', label: i18n.ts.oneWeek,
								}, {
									value: 'oneMonth', label: i18n.ts.oneMonth,
								}],
								default: 'indefinitely',
							});
							if (canceled || closed || !editable.value) return false;

							const expiresAt = period === 'indefinitely' ? null
								: period === 'oneHour' ? Date.now() + (1000 * 60 * 60)
								: period === 'oneDay' ? Date.now() + (1000 * 60 * 60 * 24)
								: period === 'oneWeek' ? Date.now() + (1000 * 60 * 60 * 24 * 7)
								: period === 'oneMonth' ? Date.now() + (1000 * 60 * 60 * 24 * 30)
								: null;

							await os.apiWithDialog('admin/roles/assign', { roleId: r.id, userId: user.id, expiresAt }, token);
							globalEvents.emit('userRolesUpdated', user.id);
							return true;
						}, editable);
						state.item.caption = editable.value ? undefined : i18n.ts._role.adminOnlyMembers;
						roleSwitches.set(r.id, { ...state, editable });
						return state.item;
					});
				},
			});
		}

		// フォローしたとしても user.isFollowing はリアルタイム更新されないので不便なため
		//if (user.isFollowing) {
		const withReplies = createSwitch(i18n.ts.showRepliesToOthersInTimeline, user.withReplies ?? false, async value => {
			try {
				await misskeyApi('following/update', { userId: user.id, withReplies: value }, token);
				user.withReplies = value;
				return true;
			} catch (error) {
				if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
				throw error;
			}
		});
		withReplies.item.icon = 'ti ti-messages';

		menuItems.push(withReplies.item, {
			icon: user.notify === 'none' ? 'ti ti-bell' : 'ti ti-bell-off',
			text: user.notify === 'none' ? i18n.ts.notifyNotes : i18n.ts.unnotifyNotes,
			action: toggleNotify,
		});

		//}

		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-pencil-heart',
			text: i18n.ts.createUserSpecifiedNote,
			action: () => {
				const canonical = user.host === null ? `@${user.username}` : `@${user.username}@${user.host}`;
				os.post({ specified: user, initialText: `${canonical} ` });
			},
		});

		if ($i.policies.chatAvailability === 'available' && user.canChat && user.host == null) {
			menuItems.push({
				type: 'link',
				icon: navigationIcons.chat,
				text: i18n.ts._chat.chatWithThisUser,
				to: `/chat/user/${user.id}`,
			});
		}

		menuItems.push({ type: 'divider' }, {
			icon: user.isMuted ? 'ti ti-eye' : 'ti ti-eye-off',
			text: user.isMuted ? i18n.ts.unmute : i18n.ts.mute,
			action: toggleMute,
		}, {
			icon: user.isRenoteMuted ? 'ti ti-repeat' : 'ti ti-repeat-off',
			text: user.isRenoteMuted ? i18n.ts.renoteUnmute : i18n.ts.renoteMute,
			action: toggleRenoteMute,
		}, {
			icon: 'ti ti-ban',
			text: user.isBlocking ? i18n.ts.unblock : i18n.ts.block,
			action: toggleBlock,
		});

		if (user.isFollowed) {
			menuItems.push({
				icon: 'ti ti-link-off',
				text: i18n.ts.breakFollow,
				action: invalidateFollow,
			});
		}

		menuItems.push({ type: 'divider' }, getAbuseReportMenu({ type: 'user', user }));
	}

	if ($i != null && user.host !== null) {
		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-refresh',
			text: i18n.ts.updateRemoteUser,
			action: userInfoUpdate,
		});
	}

	if (prefer.s.devMode) {
		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-hash',
			text: i18n.ts.copyUserId,
			action: () => {
				copyToClipboard(user.id);
			},
		});
	}

	if ($i && meId === user.id) {
		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-pencil',
			text: i18n.ts.editProfile,
			action: () => {
				router.push('/settings/profile');
			},
		});
	}

	const userActions = getPluginHandlers('user_action');
	if (userActions.length > 0) {
		menuItems.push({ type: 'divider' }, ...userActions.map(action => ({
			icon: 'ti ti-plug',
			text: action.title,
			action: () => {
				action.handler(user);
			},
		})));
	}

	return {
		menu: menuItems,
		cleanup: () => {
			closed = true;
			if (_DEV_) console.log('user menu cleanup', cleanups);
			for (const cl of cleanups) {
				cl();
			}
		},
	};
}
