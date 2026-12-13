/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { note, userLite } from '../../.storybook/fakes.js';
import { Nirax, getRouteViewKey } from '@/lib/nirax.js';
import { NotFoundPage, ROUTE_DEF } from '@/router.definition.js';
import { DI } from '@/di.js';
import MkArticleComments from '@/components/MkArticleComments.vue';
import MkNoteComments from '@/components/MkNoteComments.vue';
import MkTime from '@/components/global/MkTime.vue';
import { dateTimeFormat } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';
import type { CommentSettings } from '@/types/comments.js';
import { globalEvents } from '@/events.js';

const { api, session, toast } = vi.hoisted(() => ({ api: vi.fn(), session: { signedIn: false }, toast: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: api }));
vi.mock('@/router.js', async () => {
	const { inject } = await import('vue');
	const { DI: keys } = await import('@/di.js');
	return { useRouter: () => inject(keys.router) };
});
vi.mock('@/i.js', () => ({ get $i() { return session.signedIn ? { id: 'alice', mutedWords: [], hardMutedWords: [] } : null; }, iAmModerator: false }));
vi.mock('@/os.js', () => ({ toast }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: () => Promise.resolve(true) }));
vi.mock('@/instance.js', () => ({ instance: {} }));
vi.mock('@/pages/_error_.vue', () => ({ default: {} }));
vi.mock('@/components/MkCommentComposer.vue', () => ({ default: {
	props: ['modelValue'], emits: ['update:modelValue', 'submit'], data: () => ({ valid: true }), methods: { submitted() {}, focus() {} },
	template: '<form @submit.prevent="$emit(\'submit\')"><input aria-label="draft" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)"/><button>Post</button></form>',
} }));
vi.mock('@/components/MkPostForm.vue', () => ({ default: {
	props: ['reply'], emits: ['commentCreated'], template: '<button @click="$emit(\'commentCreated\', { id: \'mine\', userId: \'alice\', user: reply.user, replyId: reply.id, text: \'My new comment\', repliesCount: 0 })">Post</button>',
} }));
vi.mock('@/components/MkNoteSub.vue', () => ({ default: { props: ['note', 'replyDisabled'], methods: { getComment: () => null }, template: '<article>{{ note.text }}<button :disabled="replyDisabled">Reply to note</button></article>' } }));

const createdAt = '2026-03-17T22:14:39.000Z';
const user = userLite('alice', 'alice', null, 'Alice');
afterEach(() => { cleanup(); api.mockReset(); session.signedIn = false; toast.mockClear(); });

function show(kind: 'articles' | 'notes', path: string, access: Partial<CommentSettings> & { canComment?: boolean; commentRootId?: string; replyId?: string } = {}) {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	const global = {
		provide: { [DI.router]: router, [DI.mock]: true },
		components: { MkTime },
		stubs: { MkMediaList: true, MkUserNameGroup: true, MkA: true, MkUserName: true, MkAvatar: true, MkLoading: true, Mfm: { props: ['text'], template: '<span>{{ text }}</span>' } },
		directives: { tooltip: () => {} },
	};
	const view = kind === 'articles'
		? render(MkArticleComments, { props: { articleId: 'post', authorId: user.id, count: 25, access }, global })
		: render(MkNoteComments, { props: { note: { ...note('post'), createdAt, user, userId: user.id, repliesCount: 25, ...access }, detailPath: '/notes/post' }, global });
	return { router, view };
}

function serveComments() {
	const mine = { id: 'mine', user, userId: user.id, createdAt, text: 'My new comment', files: [], repliesCount: 0, likedCount: 0 };
	let replyTo: string | null = null;
	api.mockImplementation(async (endpoint, params) => {
		if (endpoint === 'articles/comments/create') {
			replyTo = params.replyId ?? null;
			return mine;
		}
		if (params.replyId || params.recursive) {
			const replies = params.replyId === replyTo && params.anchorId === mine.id ? [mine] : [];
			return { items: replies, total: replies.length, page: 1, pageSize: 3, commentsCount: replies.length };
		}
		const page = Math.min(3, params.page);
		const id = params.anchorId ?? `root${page}`;
		const items = [{ ...mine, id, text: `${params.sort} ${page}` }];
		if (params.sort === 'newest' && page === 1) items.unshift(mine);
		return { items, total: 25, page, pageSize: 10, commentsCount: 25, anchorRootId: id };
	});
}

test.each(['articles', 'notes'] as const)('%s restores the selected page and sort on a fresh mount', async kind => {
	serveComments();
	const base = `/${kind}/post?from=list`;
	const { router, view } = show(kind, base);
	await view.findByText('hot 1');
	const viewKey = () => getRouteViewKey(router.current, router.navigationRef.value.entryId);
	const originalKey = viewKey();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._comment.latest }));
	await view.findByText('newest 1');
	await waitFor(() => expect(view.getByRole('button', { name: '3' }).getAttribute('aria-disabled')).toBe('false'));
	const scroll = vi.spyOn(window, 'scrollTo');
	await fireEvent.click(view.getByRole('button', { name: '3' }));
	await view.findByText('newest 3');
	await waitFor(() => expect(document.activeElement).toBe(view.container.querySelector('section')));
	expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: expect.any(Number) }));
	scroll.mockRestore();
	expect(viewKey()).toBe(originalKey);
	expect(router.historyRef.value).toHaveLength(1);
	const address = router.getCurrentFullPath();
	expect(new URL(address, 'https://example.test').searchParams.get('commentPage')).toBe('3');
	view.unmount();
	api.mockClear();
	const refreshed = show(kind, address);
	await refreshed.view.findByText('newest 3');
	expect(api.mock.calls[0][1]).toMatchObject({ page: 3, sort: 'newest' });
	expect(refreshed.view.getByRole('button', { name: '3' }).getAttribute('aria-current')).toBe('page');
	if (kind === 'articles') expect(refreshed.view.container.querySelector('time')?.textContent).toBe(dateTimeFormat.format(new Date(createdAt)));
	await fireEvent.click(refreshed.view.getByRole('button', { name: i18n.ts._comment.hot }));
	await refreshed.view.findByText('hot 1');
	expect(refreshed.router.getCurrentFullPath()).toBe(base);
});

test.each([['999', 3], ['-2', 1], ['2.5', 1]] as const)('canonicalizes page %s after loading', async (raw, page) => {
	serveComments();
	const { router, view } = show('articles', `/articles/post?commentPage=${raw}`);
	await view.findByText(`hot ${page}`);
	await waitFor(() => expect(router.getCurrentFullPath()).toBe(`/articles/post${page === 1 ? '' : `?commentPage=${page}`}`));
});

test('a comment link takes priority until the reader changes pages', async () => {
	serveComments();
	const { router, view } = show('articles', '/articles/post?from=list&commentPage=3#comment-root1');
	await view.findByText('hot 1');
	expect(api.mock.calls[0][1]).toMatchObject({ anchorId: 'root1' });
	expect(router.getCurrentFullPath()).toContain('#comment-root1');
	await waitFor(() => expect(view.getByRole('button', { name: '2' }).getAttribute('aria-disabled')).toBe('false'));
	await fireEvent.click(view.getByRole('button', { name: '2' }));
	await waitFor(() => expect(router.getCurrentFullPath()).toBe('/articles/post?from=list&commentPage=2'));
	await view.findByText('hot 2');
});

for (const kind of ['articles', 'notes'] as const) {
	test.each(['hot', 'newest'])('%s publish shows the confirmed comment first on the appropriate page of ' + kind, async sort => {
		session.signedIn = true;
		serveComments();
		const { router, view } = show(kind, `/${kind}/post?commentPage=2&commentSort=${sort}`);
		await view.findByText(`${sort} 2`);
		if (kind === 'articles') await fireEvent.update(view.getByRole('textbox'), 'My new comment');
		await fireEvent.click(view.getByRole('button', { name: 'Post' }));
		await view.findByText('My new comment');
		const page = sort === 'hot' ? 2 : 1;
		await waitFor(() => expect(view.getByRole('button', { name: `${page}` }).getAttribute('aria-current')).toBe('page'));
		expect(view.container.querySelector('article')?.textContent).toContain('My new comment');
		expect(view.getAllByText('My new comment')).toHaveLength(1);
		expect(toast).not.toHaveBeenCalled();
		await waitFor(() => expect(view.getByRole('button', { name: '3' }).getAttribute('aria-disabled')).toBe('false'));
		expect(new URL(router.getCurrentFullPath(), 'https://example.test').searchParams.get('commentPage')).toBe(page === 1 ? null : '2');
		await fireEvent.click(view.getByRole('button', { name: '3' }));
		await view.findByText(`${sort} 3`);
		expect(view.queryByText('My new comment')).toBeNull();
	});
}

test('a nested article reply appears inside its thread and keeps the root page', async () => {
	session.signedIn = true;
	serveComments();
	const { router, view } = show('articles', '/articles/post?commentPage=2');
	await view.findByText('hot 2');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reply }));
	const draft = (await view.findAllByRole('textbox')).at(-1)!;
	await fireEvent.update(draft, 'My new comment');
	await fireEvent.submit(draft.closest('form')!);
	const reply = await view.findByText('My new comment');
	expect(reply.closest('article')?.id).toBe('comment-mine');
	expect(view.container.querySelector('article')?.id).toBe('comment-root2');
	expect(api.mock.calls.some(([, params]) => params.anchorId === 'mine' && params.replyId === 'root2')).toBe(true);
	expect(router.getCurrentFullPath()).toBe('/articles/post?commentPage=2');
	expect(toast).not.toHaveBeenCalled();
});

test.each(['articles', 'notes'] as const)('%s keeps earlier comments readable while locking all reply inputs', async kind => {
	session.signedIn = true;
	serveComments();
	const { view } = show(kind, `/${kind}/post`, { commentPolicy: 'followers', commentMinFollowDays: 90, canComment: false });
	await view.findByText('hot 1');
	expect(view.getByRole('status').textContent).toContain(i18n.tsx._commentPolicy.followersDaysNotice({ days: 90 }));
	expect(view.queryByRole('button', { name: 'Post' })).toBeNull();
	expect(view.getByRole('button', { name: kind === 'articles' ? i18n.ts.reply : 'Reply to note' })).toHaveProperty('disabled', true);
	if (kind === 'articles') expect(view.getByRole('button', { name: i18n.ts.like })).toHaveProperty('disabled', false);
});

test('a direct reply uses its root and checks this reader again when the root author changes the policy', async () => {
	session.signedIn = true;
	serveComments();
	const { view } = show('notes', '/notes/post', { replyId: 'parent', commentRootId: 'root', commentPolicy: 'everyone', canComment: true });
	await view.findByText('hot 1');
	await view.findByRole('button', { name: 'Post' });
	api.mockResolvedValueOnce({ commentRootId: 'root', commentPolicy: 'mutuals', canComment: false });
	globalEvents.emit('noteEdited', 'root', { text: 'Root text', commentPolicy: 'mutuals', commentMinFollowDays: 0 });
	await view.findByText(i18n.ts._commentPolicy.mutualsNotice);
	expect(api).toHaveBeenCalledWith('notes/show', { noteId: 'post' });
	expect(view.queryByRole('button', { name: 'Post' })).toBeNull();
});

test('following the author unlocks a followers-only note after confirmation for this viewer', async () => {
	session.signedIn = true;
	serveComments();
	const { view } = show('notes', '/notes/post', { commentRootId: 'post', commentPolicy: 'followers', canComment: false });
	await view.findByText('hot 1');
	expect(view.queryByRole('button', { name: 'Post' })).toBeNull();
	api.mockResolvedValueOnce({ commentRootId: 'post', commentPolicy: 'followers', canComment: true });
	globalEvents.emit('userRelationshipChanged', user.id);
	await view.findByRole('button', { name: 'Post' });
	expect(api).toHaveBeenCalledWith('notes/show', { noteId: 'post' });
});

test('an article draft survives a temporary change in comment access', async () => {
	session.signedIn = true;
	serveComments();
	const { view } = show('articles', '/articles/post', { commentPolicy: 'everyone', canComment: true });
	await view.findByText('hot 1');
	await fireEvent.update(view.getByRole('textbox'), 'Unsent draft');
	await view.rerender({ access: { commentPolicy: 'closed', canComment: false } });
	expect(view.queryByRole('textbox')).toBeNull();
	await view.rerender({ access: { commentPolicy: 'everyone', canComment: true } });
	expect(view.getByRole('textbox')).toHaveProperty('value', 'Unsent draft');
});
