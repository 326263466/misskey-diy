/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { claimAchievement } from './achievements.js';
import type { Ref, ShallowRef } from 'vue';
import type { MenuButton, MenuItem } from '@/types/menu.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { instance } from '@/instance.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { store } from '@/store.js';
import { miLocalStorage } from '@/local-storage.js';
import { getUserMenu } from '@/utility/get-user-menu.js';
import { clipsCache, favoritedChannelsCache } from '@/cache.js';
import MkRippleEffect from '@/components/MkRippleEffect.vue';
import { isSupportShare } from '@/utility/navigator.js';
import { getAppearNote } from '@/utility/get-appear-note.js';
import { genEmbedCode } from '@/utility/get-embed-code.js';
import { prefer } from '@/preferences.js';
import { getPluginHandlers } from '@/plugin.js';
import { globalEvents } from '@/events.js';
import { noteEvents } from '@/composables/use-note-capture.js';
import { editNote } from '@/utility/edit-note.js';
import { chooseCommentPolicy } from '@/utility/comment-policy.js';
import { commentSettings } from '@/types/comments.js';
import { getNoteShareData, shareNote } from '@/utility/share-note.js';
import { shareWithSystem } from '@/utility/share.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { openAbuseReport } from '@/utility/abuse-report.js';

const isInBrowserTranslationAvailable = (
	'LanguageDetector' in window &&
	'Translator' in window
);

export async function getNoteClipMenu(props: {
	note: Misskey.entities.Note;
	currentClip?: Misskey.entities.Clip | null;
}) {
	function getClipName(clip: Misskey.entities.Clip) {
		if ($i && clip.userId === $i.id && clip.notesCount != null) {
			return `${clip.name} (${clip.notesCount}/${$i.policies.noteEachClipsLimit})`;
		} else {
			return clip.name;
		}
	}

	const appearNote = getAppearNote(props.note) ?? props.note;

	const clips = await clipsCache.fetch();

	function updateClipCount(clipId: string, delta: number) {
		clipsCache.set(clips.map(clip => clip.id === clipId ? {
			...clip,
			notesCount: Math.max(0, (clip.notesCount ?? 0) + delta),
		} : clip));
	}

	const menu: MenuItem[] = [...clips.map(clip => ({
		text: getClipName(clip),
		action: async () => {
			try {
				await misskeyApi('clips/add-note', { clipId: clip.id, noteId: appearNote.id });
				os.toast(i18n.ts.added, 'success');
				claimAchievement('noteClipped1');
				updateClipCount(clip.id, 1);
			} catch (error) {
				if (isAccountSessionErrorHandled(error)) return;
				const err = error as Misskey.api.APIError;
				if (err.id === '734806c4-542c-463a-9311-15c512803965') {
					const { canceled } = await os.confirm({
						type: 'warning',
						text: i18n.tsx.confirmToUnclipAlreadyClippedNote({ name: clip.name }),
					});
					if (canceled) return;
					try {
						await os.apiWithDialog('clips/remove-note', { clipId: clip.id, noteId: appearNote.id });
						os.toast(i18n.ts.removed, 'success');
						updateClipCount(clip.id, -1);
					} catch { /* API 错误已提示，不更新收藏夹计数。 */ }
				} else {
					os.toast(err.id === 'f0dba960-ff73-4615-8df4-d6ac5d9dc118' ? i18n.ts.clipNoteLimitExceeded : i18n.ts.somethingHappened, 'error');
				}
			}
		},
	})), ...(clips.length ? [{ type: 'divider' } as const] : []), {
		icon: 'ti ti-plus',
		text: i18n.ts.createNew,
		action: async () => {
			const { canceled, result } = await os.form(i18n.ts.createNewClip, {
				name: {
					type: 'string',
					default: null as string | null,
					label: i18n.ts.name,
					maxLength: Misskey.CONTENT_LIMITS.collectionName,
				},
				description: {
					type: 'string',
					required: false,
					default: null,
					multiline: true,
					label: i18n.ts.description,
					maxLength: Misskey.CONTENT_LIMITS.clipDescription,
				},
				isPublic: {
					type: 'boolean',
					label: i18n.ts.public,
					default: false,
				},
			});
			if (canceled) return;

			try {
				const clip = await os.apiWithDialog('clips/create', result);
				clipsCache.delete();
				await os.apiWithDialog('clips/add-note', { clipId: clip.id, noteId: appearNote.id });
				os.toast(i18n.ts.added, 'success');
				claimAchievement('noteClipped1');
			} catch { /* API 错误已提示，失败时不报告收藏成功。 */ }
		},
	}];

	return menu;
}

export function getAbuseNoteMenu(note: Misskey.entities.Note, text: string): MenuItem {
	return {
		icon: 'ti ti-exclamation-circle',
		text,
		action: () => openAbuseReport({ type: 'note', note }),
	};
}

function getNoteEmbedCodeMenu(note: Misskey.entities.Note, text: string): MenuItem | undefined {
	if (note.url != null || note.uri != null) return undefined;
	if (['specified', 'followers'].includes(note.visibility)) return undefined;

	return {
		icon: 'ti ti-code',
		text,
		action: (): void => {
			genEmbedCode('notes', note.id);
		},
	};
}

export function getNoteMenu(props: {
	note: Misskey.entities.Note;
	translation: Ref<Misskey.entities.NotesTranslateResponse | null>;
	translating: Ref<boolean>;
	currentClip?: Misskey.entities.Clip | null;
	currentAntenna?: Misskey.entities.Antenna | null;
	withShareFallback?: boolean;
}) {
	const appearNote = getAppearNote(props.note) ?? props.note;
	const link = appearNote.url ?? appearNote.uri;

	const cleanups = [] as (() => void)[];

	async function deleteNote(): Promise<void> {
		const currentUser = $i;
		if (currentUser == null) return;

		const { canceled } = await os.confirm({
			type: 'warning',
			text: i18n.ts.noteDeleteConfirm,
		});
		if (canceled) return;
		try {
			await os.apiWithDialog('notes/delete', { noteId: appearNote.id });
		} catch {
			return;
		}
		const renoteId = appearNote.renoteId != null && appearNote.renote?.userId !== appearNote.userId
			? appearNote.renoteId
			: null;
		globalEvents.emit('noteDeleted', appearNote.id, appearNote.replyId, renoteId, appearNote.userId === currentUser.id ? 'author' : 'community');
		if (Date.now() - new Date(appearNote.createdAt).getTime() < 1000 * 60 && appearNote.userId === currentUser.id) claimAchievement('noteDeletedWithin1min');
	}

	// 菜单关闭后看不到状态变化，需要成功提示；失败提示由 apiWithDialog 处理
	function toggleThreadMute(mute: boolean): void {
		os.apiWithDialog(mute ? 'notes/thread-muting/create' : 'notes/thread-muting/delete', {
			noteId: appearNote.id,
		}).then(() => {
			os.toast(mute ? i18n.ts.threadMuted : i18n.ts.threadUnmuted, 'success');
		}, () => {});
	}

	async function toggleFavorite(favorite: boolean): Promise<void> {
		await os.apiWithDialog(favorite ? 'notes/favorites/create' : 'notes/favorites/delete', {
			noteId: appearNote.id,
		});
		os.toast(favorite ? i18n.ts.favorited : i18n.ts.unfavorited, 'success');
		noteEvents.emit(`statsUpdated:${appearNote.id}`);
		if (favorite) claimAchievement('noteFavorited1');
	}

	function togglePin(pin: boolean): void {
		os.apiWithDialog(pin ? 'i/pin' : 'i/unpin', {
			noteId: appearNote.id,
		}, undefined, {
			'72dab508-c64d-498f-8740-a8eec1ba385a': {
				text: i18n.ts.pinLimitExceeded,
			},
		}).then(() => {
			os.toast(pin ? i18n.ts.notePinned : i18n.ts.noteUnpinned, 'success');
		}, () => {});
	}

	async function unclip(): Promise<void> {
		if (!props.currentClip) return;
		os.apiWithDialog('clips/remove-note', { clipId: props.currentClip.id, noteId: appearNote.id }).then(() => {
			os.toast(i18n.ts.removed, 'success');
		}, () => {});
	}

	async function removeFromAntenna(): Promise<void> {
		if (!props.currentAntenna) return;

		const { canceled } = await os.confirm({
			type: 'warning',
			text: i18n.tsx.removeNoteFromAntennaConfirm({ name: props.currentAntenna.name }),
		});
		if (canceled) return;

		await os.apiWithDialog('antennas/remove-note', { antennaId: props.currentAntenna.id, noteId: appearNote.id });
		os.toast(i18n.ts.removed, 'success');
		globalEvents.emit('noteRemovedFromAntenna', props.currentAntenna.id, appearNote.id);
	}

	async function _promote(): Promise<void> {
		const { canceled, result: days } = await os.inputNumber({
			title: i18n.ts.numberOfDays,
		});

		if (canceled || days == null) return;

		os.apiWithDialog('admin/promo/create', {
			noteId: appearNote.id,
			expiresAt: Date.now() + (86400000 * days),
		});
	}

	async function translate(): Promise<void> {
		if (props.translation.value != null || props.translating.value) return;

		const text = appearNote.text ?? '';

		if (prefer.s['experimental.enableWebTranslatorApi'] && isInBrowserTranslationAvailable && text.trim() !== '') {
			props.translating.value = true;
			try {
				// @ts-expect-error 実験的なAPIなので型定義がない
				const detector = await LanguageDetector.create();
				const langResult = await detector.detect(text);
				let localStorageLang = miLocalStorage.getItem('lang');
				if (localStorageLang != null) {
					localStorageLang = localStorageLang.split('-')[0];
				}

				// 翻訳元と翻訳先の言語が同じ場合はTranslatorがthrowするのでそのまま返す
				if (langResult[0]?.detectedLanguage === localStorageLang || langResult[0]?.detectedLanguage === navigator.language) {
					props.translation.value = {
						sourceLang: langResult[0]?.detectedLanguage ?? 'unknown',
						text: text,
					};
					return;
				}

				// @ts-expect-error 実験的なAPIなので型定義がない
				const translator = await Translator.create({
					sourceLanguage: langResult[0]?.detectedLanguage,
					targetLanguage: localStorageLang ?? navigator.language,
				});
				const translated = await translator.translate(text);
				props.translation.value = {
					sourceLang: langResult[0]?.detectedLanguage ?? 'unknown',
					text: translated,
				};
			} catch (error) {
				if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
			} finally {
				props.translating.value = false;
			}
		} else if ($i?.policies.canUseTranslator && instance.translatorAvailable) {
			props.translating.value = true;
			try {
				props.translation.value = await os.apiWithDialog('notes/translate', {
					noteId: appearNote.id,
					targetLang: miLocalStorage.getItem('lang') ?? navigator.language,
				});
			} catch {
				// API 错误已提示，结束加载以便重试。
			} finally {
				props.translating.value = false;
			}
		}
	}

	const menuItems: MenuItem[] = [];

	if ($i && props.currentClip?.userId === $i.id) {
		menuItems.push({
			icon: 'ti ti-backspace',
			text: i18n.ts.unclip,
			danger: true,
			action: unclip,
		}, { type: 'divider' });
	}

	menuItems.push({
		icon: 'ti ti-info-circle',
		text: i18n.ts.details,
		action: () => os.pageWindow(`/notes/${appearNote.id}`),
	});

	if (link) {
		menuItems.push({
			icon: 'ti ti-external-link',
			text: i18n.ts.showOnRemote,
			action: () => { window.open(link, '_blank', 'noopener'); },
		});
	} else {
		const embedMenu = getNoteEmbedCodeMenu(appearNote, i18n.ts.embed);
		if (embedMenu != null) menuItems.push(embedMenu);
	}

	if (props.withShareFallback || ($i && isSupportShare())) {
		menuItems.push({
			icon: navigationIcons.share,
			text: i18n.ts.share,
			action: async () => {
				if (props.withShareFallback) return shareNote(appearNote);
				if (await shareWithSystem(getNoteShareData(appearNote)) === 'failed') os.toast(i18n.ts._share.shareFailed, 'error');
			},
		});
	}

	if ($i) {
		const statePromise = misskeyApi('notes/state', { noteId: appearNote.id });
		const stateItem = (key: 'isFavorited' | 'isMutedThread', active: MenuButton, inactive: MenuButton): MenuItem => ({
			type: 'async',
			sizingLabels: [active.text, inactive.text],
			result: statePromise.then(state => state[key] ? active : inactive),
		});

		if ((prefer.s['experimental.enableWebTranslatorApi'] && isInBrowserTranslationAvailable) || ($i.policies.canUseTranslator && instance.translatorAvailable)) {
			menuItems.push({
				icon: 'ti ti-language-hiragana',
				text: i18n.ts.translate,
				action: translate,
			});
		}

		menuItems.push({ type: 'divider' });

		menuItems.push(stateItem('isFavorited', {
			icon: 'ti ti-star-off',
			text: i18n.ts.unfavorite,
			action: () => toggleFavorite(false),
		}, {
			icon: 'ti ti-star',
			text: i18n.ts.favorite,
			action: () => toggleFavorite(true),
		}));

		if (appearNote.user.host == null && appearNote.user.enableTipping && appearNote.userId !== $i.id && !appearNote.isHidden) {
			menuItems.push({
				icon: 'ti ti-heart-handshake',
				text: i18n.ts._tip.title,
				action: async () => {
					const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkTipDialog.vue').then(module => module.default), {
						recipient: appearNote.user,
						target: { type: 'note', id: appearNote.id },
					}, { closed: () => dispose() });
				},
			});
		}

		menuItems.push({
			type: 'parent',
			icon: 'ti ti-paperclip',
			text: i18n.ts.clip,
			children: () => getNoteClipMenu(props),
		});

		menuItems.push(stateItem('isMutedThread', {
			icon: 'ti ti-message-off',
			text: i18n.ts.unmuteThread,
			action: () => toggleThreadMute(false),
		}, {
			icon: 'ti ti-message-off',
			text: i18n.ts.muteThread,
			action: () => toggleThreadMute(true),
		}));

		if (appearNote.userId === $i.id) {
			if (($i.pinnedNoteIds ?? []).includes(appearNote.id)) {
				menuItems.push({
					icon: 'ti ti-pinned-off',
					text: i18n.ts.unpin,
					action: () => togglePin(false),
				});
			} else {
				menuItems.push({
					icon: 'ti ti-pin',
					text: i18n.ts.pin,
					action: () => togglePin(true),
				});
			}
		}

		menuItems.push({
			type: 'parent',
			icon: 'ti ti-user',
			text: i18n.ts.user,
			children: async () => {
				const user = appearNote.userId === $i?.id ? $i : await misskeyApi('users/show', { userId: appearNote.userId });
				const { menu, cleanup } = getUserMenu(user);
				cleanups.push(cleanup);
				return menu;
			},
		});

		if (appearNote.userId !== $i.id) {
			menuItems.push({ type: 'divider' });
			menuItems.push(getAbuseNoteMenu(appearNote, i18n.ts.reportAbuse));
		}

		if (appearNote.channel && (appearNote.channel.userId === $i.id || $i.isModerator || $i.isAdmin)) {
			menuItems.push({ type: 'divider' });
			menuItems.push({
				type: 'parent',
				icon: 'ti ti-device-tv',
				text: i18n.ts.channel,
				children: async () => {
					const channelChildMenu = [] as MenuItem[];

					const channel = await misskeyApi('channels/show', { channelId: appearNote.channel!.id });
					if (!channel.canRead) return [];

					if (channel.pinnedNoteIds.includes(appearNote.id)) {
						channelChildMenu.push({
							icon: 'ti ti-pinned-off',
							text: i18n.ts.unpin,
							action: () => os.apiWithDialog('channels/update', {
								channelId: appearNote.channel!.id,
								pinnedNoteIds: channel.pinnedNoteIds.filter(id => id !== appearNote.id),
							}).then(() => {
								os.toast(i18n.ts.noteUnpinned, 'success');
							}, () => {}),
						});
					} else {
						channelChildMenu.push({
							icon: 'ti ti-pin',
							text: i18n.ts.pin,
							action: () => os.apiWithDialog('channels/update', {
								channelId: appearNote.channel!.id,
								pinnedNoteIds: [...channel.pinnedNoteIds, appearNote.id],
							}).then(() => {
								os.toast(i18n.ts.notePinned, 'success');
							}, () => {}),
						});
					}
					return channelChildMenu;
				},
			});
		}

		if (appearNote.userId === $i.id || $i.isModerator || $i.isAdmin) {
			menuItems.push({ type: 'divider' });
			if (appearNote.userId === $i.id && appearNote.user.host == null && !Misskey.note.isPureRenote(appearNote)) {
				if (appearNote.replyId == null) menuItems.push({
					icon: 'ti ti-message-circle',
					text: i18n.ts._commentPolicy.title,
					action: async () => {
						try {
							const latest = await os.apiWithDialog('notes/show', { noteId: appearNote.id });
							const choice = await chooseCommentPolicy(commentSettings(latest));
							if (!choice || (choice.commentPolicy === latest.commentPolicy && choice.commentMinFollowDays === latest.commentMinFollowDays)) return;
							const updated = await os.apiWithDialog('notes/update', { noteId: latest.id, ...choice });
							globalEvents.emit('noteEdited', updated.id, { text: updated.text, ...commentSettings(updated) });
						} catch { /* The API dialog displays the error. */ }
					},
				});
				menuItems.push({
					icon: 'ti ti-edit',
					text: i18n.ts.edit,
					action: () => editNote(appearNote),
				});
			}
			if (props.currentAntenna != null) {
				menuItems.push({
					icon: 'ti ti-trash',
					text: i18n.ts.removeFromAntenna,
					danger: true,
					action: removeFromAntenna,
				});
			}
			menuItems.push({
				icon: 'ti ti-trash',
				text: i18n.ts.delete,
				danger: true,
				action: deleteNote,
			});
		} else if (props.currentAntenna != null) {
			menuItems.push({ type: 'divider' });
			menuItems.push({
				icon: 'ti ti-trash',
				text: i18n.ts.removeFromAntenna,
				danger: true,
				action: removeFromAntenna,
			});
		}
	}

	const noteActions = getPluginHandlers('note_action');
	if (noteActions.length > 0) {
		menuItems.push({ type: 'divider' });

		menuItems.push(...noteActions.map(action => ({
			icon: 'ti ti-plug',
			text: action.title,
			action: () => {
				action.handler(appearNote);
			},
		})));
	}

	if (prefer.s.devMode) {
		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-hash',
			text: i18n.ts.copyNoteId,
			action: () => {
				copyToClipboard(appearNote.id);
			},
		});
	}

	const cleanup = () => {
		if (_DEV_) console.log('note menu cleanup', cleanups);
		for (const cl of cleanups) {
			cl();
		}
	};

	return {
		menu: menuItems,
		cleanup,
	};
}

type Visibility = (typeof Misskey.noteVisibilities)[number];

function smallerVisibility(a: Visibility, b: Visibility): Visibility {
	if (a === 'specified' || b === 'specified') return 'specified';
	if (a === 'followers' || b === 'followers') return 'followers';
	if (a === 'home' || b === 'home') return 'home';
	// if (a === 'public' || b === 'public')
	return 'public';
}

export function getRenoteMenu(props: {
	note: Misskey.entities.Note;
	renoteButton: ShallowRef<HTMLElement | null | undefined>;
	mock?: boolean;
}) {
	const appearNote = getAppearNote(props.note) ?? props.note;

	const channelRenoteItems: MenuItem[] = [];
	const normalRenoteItems: MenuItem[] = [];
	const normalExternalChannelRenoteItems: MenuItem[] = [];

	if (appearNote.channel) {
		channelRenoteItems.push(...[{
			text: i18n.ts.inChannelRenote,
			icon: 'ti ti-repeat',
			action: () => {
				const el = props.renoteButton.value;
				if (el && prefer.s.animation) {
					const rect = el.getBoundingClientRect();
					const x = rect.left + (el.offsetWidth / 2);
					const y = rect.top + (el.offsetHeight / 2);
					const { dispose } = os.popup(MkRippleEffect, { x, y }, {
						end: () => dispose(),
					});
				}

				if (!props.mock) {
					return os.apiWithDialog('notes/create', {
						renoteId: appearNote.id,
						channelId: appearNote.channelId,
					}).then((res) => {
						os.success(i18n.ts.renoted);
						globalEvents.emit('notePosted', res.createdNote);
					}).catch(() => {});
				}
				return undefined;
			},
		},
		// 频道允许向外部引用时统一走下方“引用”，表单不再携带频道；仅频道禁止外转时才必须留在频道内
		...(appearNote.channel.allowRenoteToExternal ? [] : [{
			text: i18n.ts.inChannelQuote,
			icon: 'ti ti-quote',
			action: () => {
				if (!props.mock) {
					os.post({
						renote: appearNote,
						channel: appearNote.channel,
					});
				}
			},
		}])]);
	}

	if (!appearNote.channel || appearNote.channel.allowRenoteToExternal) {
		normalRenoteItems.push(...[{
			text: i18n.ts.renote,
			icon: 'ti ti-repeat',
			action: () => {
				const el = props.renoteButton.value;
				if (el && prefer.s.animation) {
					const rect = el.getBoundingClientRect();
					const x = rect.left + (el.offsetWidth / 2);
					const y = rect.top + (el.offsetHeight / 2);
					const { dispose } = os.popup(MkRippleEffect, { x, y }, {
						end: () => dispose(),
					});
				}

				const configuredVisibility = prefer.s.rememberNoteVisibility ? store.s.visibility : prefer.s.defaultNoteVisibility;
				const localOnly = prefer.s.rememberNoteVisibility ? store.s.localOnly : prefer.s.defaultNoteLocalOnly;

				let visibility = appearNote.visibility;
				visibility = smallerVisibility(visibility, configuredVisibility);
				if (appearNote.channel?.isSensitive) {
					visibility = smallerVisibility(visibility, 'home');
				}

				if (!props.mock) {
					return os.apiWithDialog('notes/create', {
						localOnly,
						visibility,
						renoteId: appearNote.id,
					}).then((res) => {
						os.success(i18n.ts.renoted);
						globalEvents.emit('notePosted', res.createdNote);
					}).catch(() => {});
				}
				return undefined;
			},
		}, ...(props.mock ? [] : [{
			text: i18n.ts.quote,
			icon: 'ti ti-quote',
			action: () => {
				os.post({
					renote: appearNote,
				});
			},
		}])]);

		normalExternalChannelRenoteItems.push({
			type: 'parent',
			icon: 'ti ti-repeat',
			text: appearNote.channel ? i18n.ts.renoteToOtherChannel : i18n.ts.renoteToChannel,
			children: async () => {
				const channels = await favoritedChannelsCache.fetch();
				return channels.filter((channel) => {
					if (!channel.canPost) return false;
					if (!appearNote.channelId) return true;
					return channel.id !== appearNote.channelId;
				}).map((channel) => ({
					text: channel.name,
					caption: channel.listingType === 'free' ? undefined : i18n.ts._homeCircles[channel.listingType],
					action: () => {
						const el = props.renoteButton.value;
						if (el && prefer.s.animation) {
							const rect = el.getBoundingClientRect();
							const x = rect.left + (el.offsetWidth / 2);
							const y = rect.top + (el.offsetHeight / 2);
							const { dispose } = os.popup(MkRippleEffect, { x, y }, {
								end: () => dispose(),
							});
						}

						if (!props.mock) {
							return os.apiWithDialog('notes/create', {
								renoteId: appearNote.id,
								channelId: channel.id,
							}).then((res) => {
								os.success(i18n.tsx.renotedToX({ name: channel.name }));
								globalEvents.emit('notePosted', res.createdNote);
							}).catch(() => {});
						}
						return undefined;
					},
				}));
			},
		});
	}

	const renoteItems = [
		...normalRenoteItems,
		...(channelRenoteItems.length > 0 && normalRenoteItems.length > 0) ? [{ type: 'divider' }] as MenuItem[] : [],
		...channelRenoteItems,
		...(normalExternalChannelRenoteItems.length > 0 && (normalRenoteItems.length > 0 || channelRenoteItems.length > 0)) ? [{ type: 'divider' }] as MenuItem[] : [],
		...normalExternalChannelRenoteItems,
	];

	return {
		menu: renoteItems,
	};
}
