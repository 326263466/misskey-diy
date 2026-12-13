/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import { defineComponent, ref } from 'vue';
import type { entities } from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import MkMenu from '@/components/MkMenu.vue';
import { useNote } from '@/composables/use-note.js';
import { globalEvents } from '@/events.js';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	signedIn: true, moderator: false, nativeShare: false,
	popupMenu: vi.fn<(items: MenuItem[]) => Promise<void>>(),
	contextMenu: vi.fn<(items: MenuItem[]) => Promise<void>>(),
	reportWindow: vi.fn().mockResolvedValue({ dispose: vi.fn() }),
	shareWindow: vi.fn().mockReturnValue({ dispose: vi.fn() }),
	confirm: vi.fn(), apiWithDialog: vi.fn(), post: vi.fn(),
}));
vi.mock('@/i.js', () => ({ get $i() { return mocks.signedIn ? { id: 'me', isModerator: mocks.moderator, mutedWords: [], policies: {} } : null; } }));
vi.mock('@/os.js', () => ({
	popupMenu: mocks.popupMenu, contextMenu: mocks.contextMenu, popupAsyncWithDialog: mocks.reportWindow, popup: mocks.shareWindow,
	confirm: mocks.confirm, apiWithDialog: mocks.apiWithDialog, post: mocks.post,
}));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: vi.fn().mockResolvedValue({}) }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: () => Promise.resolve(mocks.signedIn) }));
vi.mock('@/utility/navigator.js', () => ({ isSupportShare: () => mocks.nativeShare }));
vi.mock('@/components/MkAbuseReportWindow.vue', () => ({ default: {} }));
vi.mock('@/plugin.js', () => ({ getPluginHandlers: () => [] }));
vi.mock('@/router.js', () => ({ useRouter: () => ({}) }));
vi.mock('@/instance.js', () => ({ instance: {} }));
vi.mock('@/store.js', () => ({ store: { s: {} } }));
vi.mock('@/composables/use-note-capture.js', () => ({
	useNoteCaptureVisibility: () => ref(false),
	useNoteCapture: ({ note }: { note: entities.Note }) => ({ $note: note }),
	getMyRenoteId: () => null,
}));

function makeNote(id: string, author: string, overrides: Partial<entities.Note> = {}): entities.Note {
	return {
		id, userId: author, user: { id: author, username: author, host: null },
		text: id, visibility: 'public', fileIds: [], files: [], reactions: {}, reactionEmojis: {}, myReactions: [],
		...overrides,
	} as entities.Note;
}

async function openMenu(note: entities.Note, entry: 'more' | 'context' | 'renote' | 'detail' = 'more') {
	const host = render(defineComponent({
		setup() {
			const anchor = ref<HTMLElement | null>(null);
			const elements = { menuButton: anchor, renoteButton: anchor, renoteTime: anchor };
			const { showMenu, showRenoteMenu, onContextmenu } = useNote({ note }, elements, { withShareFallback: entry === 'detail' });
			return { anchor, onContextmenu, open: () => entry === 'renote' ? showRenoteMenu() : showMenu() };
		},
		template: '<article @contextmenu="onContextmenu"><button ref="anchor" @click="open">Open menu</button></article>',
	}));
	if (entry === 'context') await fireEvent.contextMenu(host.getByRole('article'));
	else await fireEvent.click(host.getByRole('button', { name: 'Open menu' }));
	const [items] = (entry === 'context' ? mocks.contextMenu : mocks.popupMenu).mock.lastCall!;
	return render(MkMenu, {
		props: { items },
		global: { directives: { hotkey: () => {} }, stubs: { MkA: { props: ['to'], template: '<a :href="to"><slot/></a>' }, MkEllipsis: true, MkAvatar: true, MkUserName: true } },
	});
}

function labels(view: Awaited<ReturnType<typeof openMenu>>) {
	return view.getAllByRole('menuitem').map(item => item.textContent?.trim());
}

function expectNoCopyActions(view: Awaited<ReturnType<typeof openMenu>>) {
	const removed = [i18n.ts.copyContent, i18n.ts.copyLink, i18n.ts.copyRemoteLink, i18n.ts.copyLinkRenote];
	expect(labels(view).filter(label => label && removed.includes(label))).toEqual([]);
}

async function checkReport(view: Awaited<ReturnType<typeof openMenu>>, label: string, note: entities.Note) {
	await fireEvent.click(view.getByRole('menuitem', { name: label }));
	expect(mocks.reportWindow).toHaveBeenCalledOnce();
	expect(mocks.reportWindow.mock.lastCall?.[1]).toMatchObject({
		user: { id: note.userId }, reportTarget: { reportType: 'note', targetId: note.id },
	});
}

beforeEach(() => {
	mocks.signedIn = true;
	mocks.moderator = false;
	mocks.nativeShare = false;
	vi.clearAllMocks();
	mocks.popupMenu.mockResolvedValue(undefined);
	mocks.contextMenu.mockResolvedValue(undefined);
});
afterEach(cleanup);

test.each(['more', 'context'] as const)('%s opens the same note actions, with report after the user submenu', async entry => {
	const note = makeNote('note', 'author');
	const view = await openMenu(note, entry);
	await view.findByRole('menuitem', { name: i18n.ts.muteThread });
	expect(view.queryByRole('menuitem', { name: i18n.ts.deleteAndEdit })).toBeNull();
	expect(labels(view)).toEqual([
		i18n.ts.details, i18n.ts.embed,
		i18n.ts.favorite, i18n.ts.clip, i18n.ts.muteThread, i18n.ts.user, i18n.ts.reportAbuse,
	]);
	await checkReport(view, i18n.ts.reportAbuse, note);
});

test.each([
	['me', 'author', false], ['author', 'me', false], ['author', 'renoter', false],
	['me', 'author', true], ['author', 'me', true],
] as const)('the main menu acts on displayed content: original=%s, renoter=%s, quote=%s', async (originalAuthor, renoter, quote) => {
	const original = makeNote('original', originalAuthor);
	const renote = makeNote('wrapper', renoter, { renote: original, renoteId: original.id, text: quote ? 'Comment' : null });
	const target = quote ? renote : original;
	const view = await openMenu(renote);
	expect(view.queryByRole('menuitem', { name: i18n.ts.reportAbuseRenote })).toBeNull();
	if (target.userId !== 'me') await checkReport(view, i18n.ts.reportAbuse, target);
	else {
		expect(view.queryByRole('menuitem', { name: i18n.ts.reportAbuse })).toBeNull();
		expect(labels(view).slice(-5)).toEqual([i18n.ts.pin, i18n.ts.user, i18n.ts._commentPolicy.title, i18n.ts.edit, i18n.ts.delete]);
	}
});

test('guests can open the original remote link without copy, share or report actions', async () => {
	mocks.signedIn = false;
	mocks.nativeShare = true;
	const view = await openMenu(makeNote('remote', 'author', { uri: 'https://example.test/notes/remote' }));
	expect(labels(view)).toEqual([i18n.ts.details, i18n.ts.showOnRemote]);
});

test.each([[true, false], [false, true]])('note details retain the share dialog: signed in=%s, native share=%s', async (signedIn, nativeShare) => {
	mocks.signedIn = signedIn;
	mocks.nativeShare = nativeShare;
	const view = await openMenu(makeNote('detail-note', 'author', { uri: 'https://example.test/notes/detail-note' }), 'detail');
	expectNoCopyActions(view);
	expect(view.getByRole('menuitem', { name: i18n.ts.showOnRemote })).toBeTruthy();
	await fireEvent.click(view.getByRole('menuitem', { name: i18n.ts.share }));
	expect(mocks.shareWindow).toHaveBeenCalledOnce();
	expect(mocks.shareWindow.mock.lastCall?.[1]).toMatchObject({ url: expect.stringMatching(/\/notes\/detail-note$/) });
});

test('a moderator with native sharing can report and delete another note, but cannot redraft it', async () => {
	mocks.moderator = true;
	mocks.nativeShare = true;
	const view = await openMenu(makeNote('note', 'author'));
	expect(labels(view)).toContain(i18n.ts.share);
	expect(labels(view).slice(-3)).toEqual([i18n.ts.user, i18n.ts.reportAbuse, i18n.ts.delete]);
	expect(view.queryByRole('menuitem', { name: i18n.ts.deleteAndEdit })).toBeNull();
});

test.each([['me', false], ['renoter', false], ['renoter', true]] as const)('the dedicated renote menu uses the wrapper: renoter=%s, moderator=%s', async (renoter, moderator) => {
	mocks.moderator = moderator;
	const original = makeNote('original', 'author');
	const renote = makeNote('wrapper', renoter, { text: null, renoteId: original.id, renote: original });
	const view = await openMenu(renote, 'renote');
	expect(labels(view)).toEqual([
		i18n.ts.renoteDetails,
		...(renoter === 'me' ? [] : [i18n.ts.reportAbuseRenote]),
		...(renoter === 'me' || moderator ? [i18n.ts.unrenote] : []),
	]);
	expect(view.getByRole('menuitem', { name: i18n.ts.renoteDetails }).getAttribute('href')).toBe('/notes/wrapper');
	if (renoter !== 'me') await checkReport(view, i18n.ts.reportAbuseRenote, renote);
});

test.each(['more', 'context'] as const)('%s lets the owner edit in place or delete, never delete and edit', async entry => {
	const note = makeNote('my-note', 'me');
	mocks.apiWithDialog.mockResolvedValueOnce(note);
	const view = await openMenu(note, entry);
	expect(view.queryByRole('menuitem', { name: i18n.ts.deleteAndEdit })).toBeNull();
	expect(view.getByRole('menuitem', { name: i18n.ts.delete })).toBeTruthy();
	await fireEvent.click(view.getByRole('menuitem', { name: i18n.ts.edit }));
	expect(mocks.apiWithDialog).toHaveBeenCalledExactlyOnceWith('notes/show', { noteId: note.id });
	expect(mocks.post).toHaveBeenCalledWith({ editingNote: note });
	expect(mocks.confirm).not.toHaveBeenCalled();
});

test.each([
	['author', null, true, false, true], ['me', null, true, false, false],
	['author', 'example.test', true, false, false], ['author', null, false, false, false], ['author', null, true, true, false],
] as const)('tipping eligibility: author=%s host=%s enabled=%s hidden=%s', async (author, host, enabled, hidden, eligible) => {
	const note = makeNote('note', author, { isHidden: hidden });
	note.user.host = host;
	note.user.enableTipping = enabled;
	const view = await openMenu(note);
	expect(view.queryByRole('menuitem', { name: i18n.ts._tip.title }) !== null).toBe(eligible);
});

test.each(['canceled', 'failed', 'deleted'])('deleting a note waits for confirmation and handles %s', async outcome => {
	const note = makeNote('my-note', 'me');
	const onDeleted = vi.fn();
	globalEvents.on('noteDeleted', onDeleted);
	onTestFinished(() => { globalEvents.off('noteDeleted', onDeleted); });
	const confirmation = Promise.withResolvers<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirmation.promise);
	if (outcome === 'failed') mocks.apiWithDialog.mockRejectedValueOnce(new Error('Deletion failed'));
	const view = await openMenu(note);
	await fireEvent.click(view.getByRole('menuitem', { name: i18n.ts.delete }));
	expect(mocks.confirm).toHaveBeenCalledWith({ type: 'warning', text: i18n.ts.noteDeleteConfirm });
	expect(mocks.apiWithDialog).not.toHaveBeenCalled();
	expect(onDeleted).not.toHaveBeenCalled();
	confirmation.resolve({ canceled: outcome === 'canceled' });
	await new Promise<void>(resolve => window.setTimeout(resolve, 0));
	if (outcome === 'canceled') expect(mocks.apiWithDialog).not.toHaveBeenCalled();
	else expect(mocks.apiWithDialog).toHaveBeenCalledExactlyOnceWith('notes/delete', { noteId: note.id });
	if (outcome === 'deleted') expect(onDeleted).toHaveBeenCalledExactlyOnceWith(note.id, note.replyId, null, 'author');
	else expect(onDeleted).not.toHaveBeenCalled();
	expect(mocks.post).not.toHaveBeenCalled();
});
