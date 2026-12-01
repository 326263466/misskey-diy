/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, test, assert, afterEach, beforeEach, expect, vi } from 'vitest';
import { render, cleanup, fireEvent, waitFor, type RenderResult } from '@testing-library/vue';
import { defineComponent, KeepAlive, nextTick, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { components } from '@/components/index.js';
import { directives } from '@/directives/index.js';
import MkMediaImage from '@/components/MkMediaImage.vue';
import MkNote from '@/components/MkNote.vue';
import MkNoteDetailed from '@/components/MkNoteDetailed.vue';
import NotePage from '@/pages/note.vue';
import { getMyRenoteId, unregisterMyRenote } from '@/composables/use-note-capture.js';
import { DI } from '@/di.js';
import { globalEvents } from '@/events.js';
import { i18n } from '@/i18n.js';
import { markAccountSessionErrorHandled } from '@/utility/account-session-error.js';

const noteMocks = vi.hoisted(() => ({
	popup: vi.fn(), navigate: vi.fn(), api: vi.fn(), toast: vi.fn(),
	alert: vi.fn(), confirm: vi.fn(), apiWithDialog: vi.fn(),
	account: null as { id: string; mutedWords: string[]; hardMutedWords: string[] } | null,
	serverContext: {} as { notFound?: { noteId: string } },
}));
vi.mock('@/os.js', () => ({
	popupAsyncWithDialog: noteMocks.popup,
	popup: vi.fn(), alert: noteMocks.alert, confirm: noteMocks.confirm,
	apiWithDialog: noteMocks.apiWithDialog, toast: noteMocks.toast,
}));
vi.mock('@/i.js', async importOriginal => ({
	...await importOriginal<typeof import('@/i.js')>(),
	get $i() { return noteMocks.account; },
}));
vi.mock('@/router.js', () => ({ useRouter: () => ({ useListener: vi.fn(), pushByPath: noteMocks.navigate }) }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: noteMocks.api }));
vi.mock('@/server-context.js', async importOriginal => ({
	...await importOriginal<typeof import('@/server-context.js')>(),
	serverContext: noteMocks.serverContext,
}));
vi.mock('@/utility/url-preview.js', async importOriginal => ({
	...await importOriginal<typeof import('@/utility/url-preview.js')>(),
	isEnabledUrlPreview: false,
}));
vi.mock('@/composables/use-note.js', async () => {
	const { ref } = await import('vue');
	return {
		useNote: ({ note }: { note: Misskey.entities.Note }) => ({
			note, appearNote: note, $appearNote: note, reactionNote: note, $reactionNote: note,
			hideByPlugin: false, blocked: false, hardMuted: false, isRenote: false,
			isDeleted: ref(false), deletedBy: ref(null),
			translating: ref(false), translation: ref(null), muted: ref(false),
			isMyRenote: false, isRenotedByMe: ref(false), isRenoteTargetDeleted: ref(false),
			renoteTargetDeletedBy: ref(null), displayedRenoteCount: ref(0), renoteCollapsed: ref(false),
			parsed: ref(null), urls: ref([]), showTicker: false, canRenote: false, liking: ref(false),
			renote: vi.fn(), toggleRenote: vi.fn(), deleteRenote: vi.fn(), reply: vi.fn(),
			react: vi.fn(), reactViaMfmEmoji: vi.fn(), toggleReact: vi.fn(), onContextmenu: vi.fn(),
			showMenu: vi.fn(), clip: vi.fn(), share: vi.fn(), toggleLike: vi.fn(), blur: vi.fn(),
		}),
	};
});

describe('MkMediaImage', () => {
	const renderMediaImage = (image: Partial<Misskey.entities.DriveFile>): RenderResult => {
		return render(MkMediaImage, {
			props: {
				image: {
					id: 'xxxxxxxx',
					createdAt: (new Date()).toJSON(),
					isSensitive: false,
					name: 'example.png',
					thumbnailUrl: null,
					url: '',
					type: 'application/octet-stream',
					size: 1,
					md5: '15eca7fba0480996e2245f5185bf39f2',
					blurhash: null,
					comment: null,
					properties: {},
					...image,
				} as Misskey.entities.DriveFile,
			},
			global: { directives, components },
		});
	};

	afterEach(() => {
		cleanup();
	});

	test('Attaching JPG should show no indicator', async () => {
		const mkMediaImage = renderMediaImage({
			type: 'image/jpeg',
		});
		const [gif, alt] = await Promise.all([
			mkMediaImage.queryByText('GIF'),
			mkMediaImage.queryByText('ALT'),
		]);
		assert.ok(!gif);
		assert.ok(!alt);
	});

	test('Attaching GIF should show a GIF indicator', async () => {
		const mkMediaImage = renderMediaImage({
			type: 'image/gif',
		});
		const [gif, alt] = await Promise.all([
			mkMediaImage.queryByText('GIF'),
			mkMediaImage.queryByText('ALT'),
		]);
		assert.ok(gif);
		assert.ok(!alt);
	});

	test('Attaching APNG should show a GIF indicator', async () => {
		const mkMediaImage = renderMediaImage({
			type: 'image/apng',
		});
		const [gif, alt] = await Promise.all([
			mkMediaImage.queryByText('GIF'),
			mkMediaImage.queryByText('ALT'),
		]);
		assert.ok(gif);
		assert.ok(!alt);
	});

	test('Attaching image with an alt message should show an ALT indicator', async () => {
		const mkMediaImage = renderMediaImage({
			type: 'image/png',
			comment: 'Misskeyのロゴです',
		});
		const [gif, alt] = await Promise.all([
			mkMediaImage.queryByText('GIF'),
			mkMediaImage.queryByText('ALT'),
		]);
		assert.ok(!gif);
		assert.ok(alt);
	});

	test('Attaching GIF image with an alt message should show a GIF and an ALT indicator', async () => {
		const mkMediaImage = renderMediaImage({
			type: 'image/gif',
			comment: 'Misskeyのロゴです',
		});
		const [gif, alt] = await Promise.all([
			mkMediaImage.queryByText('GIF'),
			mkMediaImage.queryByText('ALT'),
		]);
		assert.ok(gif);
		assert.ok(alt);
	});
});

function makeLifecycleNote(id: string, overrides: Partial<Misskey.entities.Note> = {}): Misskey.entities.Note {
	return {
		id, createdAt: '2026-11-04T00:00:00.000Z', text: id,
		userId: 'author', user: { id: 'author', username: 'author', host: null } as Misskey.entities.UserLite,
		visibility: 'public', localOnly: false, replyId: null, reply: null, renoteId: null, renote: null,
		files: [], fileIds: [], tags: [], emojis: {}, reactions: {}, reactionEmojis: {}, myReactions: [],
		reactionCount: 0, reactionAcceptance: null, repliesCount: 0, renoteCount: 0,
		viewsCount: 0, favoritesCount: 0, likeCount: 0, isLiked: false, likeUsers: [],
		...overrides,
	} as Misskey.entities.Note;
}

const lifecycleStubs = {
	MkAvatar: true, MkA: true, MkUserName: true, MkNoteHeader: true, MkNoteSimple: true,
	MkReactionsViewer: true, MkMediaList: true, MkPoll: true, MkRedPacket: true,
	MkUrlPreview: true, MkInstanceTicker: true, MkRollingNumber: true, MkLikeSummary: true, MkNoteTags: true,
	MkUserCardMini: true, MkPagination: true, MkReactionIcon: true, MkComments: true, MkInfo: true,
	MkTipSection: { template: '<div><slot/></div>' },
	Mfm: { props: ['text'], template: '<span>{{ text }}</span>' },
};

describe('帖子异步操作生命周期', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		noteMocks.api.mockResolvedValue([]);
	});
	afterEach(cleanup);

	function renderTimelineNote() {
		const pageActive = ref(true);
		const shown = ref(true);
		const note = makeLifecycleNote('current-note');
		const view = render(defineComponent({
			components: { MkNote, KeepAlive },
			setup: () => ({ note, shown }),
			template: '<KeepAlive><MkNote v-if="shown" :note="note"/></KeepAlive>',
		}), {
			global: { provide: { [DI.pageActive as symbol]: pageActive }, stubs: lifecycleStubs, directives: { tooltip: () => {}, hotkey: () => {} } },
		});
		return { view, pageActive, shown };
	}

	test('评论入口跳转到详情页的回复输入框', async () => {
		const { view } = renderTimelineNote();
		const button = view.getByRole('button', { name: i18n.ts.reply });
		await fireEvent.click(button);
		expect(noteMocks.navigate).toHaveBeenCalledExactlyOnceWith('/notes/current-note#reply', 'forcePage');
		expect(noteMocks.popup).not.toHaveBeenCalled();
	});

	test('后台时间线不触发评论跳转', async () => {
		const { view, pageActive } = renderTimelineNote();
		pageActive.value = false;
		await nextTick();
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.reply }));
		expect(noteMocks.navigate).not.toHaveBeenCalled();
	});

	function renderReplyDetail(note: Misskey.entities.Note) {
		return render(MkNoteDetailed, {
			props: { note },
			global: {
				directives: { tooltip: () => {}, hotkey: () => {} },
				stubs: {
					...lifecycleStubs,
					MkNote: { props: ['note'], template: '<div data-testid="thread-note" :data-note-id="note.id" :data-deleted="note.isDeleted === true">{{ note.text }}</div>' },
				},
			},
		});
	}

	test('祖先删除后返回的会话只把祖先变为占位，仍显示当前回复', async () => {
		const ancestor = makeLifecycleNote('deleted-ancestor');
		const parent = makeLifecycleNote('parent', { replyId: ancestor.id });
		const child = makeLifecycleNote('visible-child', { replyId: parent.id, reply: parent });
		let finish!: (notes: Misskey.entities.Note[]) => void;
		noteMocks.api.mockImplementation((endpoint: string) => endpoint === 'notes/conversation'
			? new Promise<Misskey.entities.Note[]>(resolve => { finish = resolve; })
			: Promise.resolve([]));
		const view = renderReplyDetail(child);
		globalEvents.emit('noteDeleted', ancestor.id, null, null, 'author');
		finish([ancestor]);
		await waitFor(() => expect(view.getAllByTestId('thread-note')).toHaveLength(2));
		const tombstone = view.getAllByTestId('thread-note').find(el => el.getAttribute('data-note-id') === ancestor.id)!;
		expect(tombstone.getAttribute('data-deleted')).toBe('true');
		expect(tombstone.textContent).toBe('');
		expect(view.queryByText(i18n.ts.deletedNote)).toBeNull();
		expect(view.getByText(child.text!)).toBeTruthy();
		expect(ancestor.isDeleted).not.toBe(true);
	});

	test('当前回复删除时取消上文读取，迟到响应不能恢复详情', async () => {
		const parent = makeLifecycleNote('parent');
		const child = makeLifecycleNote('deleted-child', { replyId: parent.id, reply: parent });
		let finish!: (notes: Misskey.entities.Note[]) => void;
		noteMocks.api.mockImplementation((endpoint: string) => endpoint === 'notes/conversation'
			? new Promise<Misskey.entities.Note[]>(resolve => { finish = resolve; })
			: Promise.resolve([]));
		const view = renderReplyDetail(child);
		const signal = noteMocks.api.mock.calls.find(([endpoint]) => endpoint === 'notes/conversation')![3] as AbortSignal;
		globalEvents.emit('noteDeleted', child.id);
		await nextTick();
		expect(signal.aborted).toBe(true);
		finish([parent]);
		await nextTick();
		expect(view.getByText(i18n.ts.deletedNote)).toBeTruthy();
		expect(view.queryByTestId('thread-note')).toBeNull();
	});
});

describe('帖子详情不可用状态', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		noteMocks.api.mockReset();
		delete noteMocks.serverContext.notFound;
	});
	afterEach(() => {
		cleanup();
		delete noteMocks.serverContext.notFound;
	});

	function renderNotePage(noteId: string) {
		return render(NotePage, {
			props: { noteId },
			global: {
				stubs: {
					PageWithHeader: { template: '<main><slot/></main>' },
					MkLoading: true, MkRemoteCaution: true, MkUserCardMini: true,
					MkNoteRecommendations: { template: '<section data-testid="recommendations"/>' },
					MkNoteDetailed: { props: ['note'], template: '<article data-testid="note-detail">{{ note.text }}</article>' },
					MkResult: {
						props: { type: String, text: String, page: Boolean },
						template: '<div role="status" :data-type="type" :data-page="page">{{ text }}</div>',
					},
					MkError: { emits: ['retry'], template: '<div role="alert"><button type="button" @click="$emit(\'retry\')">重试</button></div>' },
				},
			},
		});
	}

	test('首次读取返回 404；再次进入该地址时重新读取', async () => {
		const note = makeLifecycleNote('server-not-found');
		noteMocks.api.mockRejectedValueOnce({ code: 'NO_SUCH_NOTE' });
		const initial = renderNotePage(note.id);
		expect((await initial.findByRole('status')).textContent).toBe(i18n.ts.notFoundDescription);
		expect(noteMocks.api).toHaveBeenCalledTimes(1);
		expect(initial.queryByRole('complementary')).toBeNull();
		initial.unmount();

		noteMocks.api.mockResolvedValueOnce(note);
		const revisited = renderNotePage(note.id);
		await waitFor(() => expect(revisited.getByTestId('note-detail').textContent).toBe(note.text));
		expect(noteMocks.api).toHaveBeenCalledTimes(2);
	});

	test('服务端 404 标记不影响其他帖子的读取', async () => {
		const note = makeLifecycleNote('another-detail');
		noteMocks.serverContext.notFound = { noteId: 'server-not-found' };
		noteMocks.api.mockResolvedValueOnce(note);
		const view = renderNotePage(note.id);
		await waitFor(() => expect(view.getByTestId('note-detail').textContent).toBe(note.text));
		expect(noteMocks.api).toHaveBeenCalledWith('notes/show', { noteId: note.id });
		expect(view.queryByRole('status')).toBeNull();
	});

	test.each(['不存在', '已删除'] as const)('%s的详情使用公共 404，不显示详情或推荐栏', async state => {
		const note = makeLifecycleNote('unavailable-note', { isDeleted: true });
		if (state === '不存在') noteMocks.api.mockRejectedValueOnce({ code: 'NO_SUCH_NOTE' });
		else noteMocks.api.mockResolvedValueOnce(note);
		const view = renderNotePage(note.id);
		await waitFor(() => expect(view.getByRole('status').textContent).toBe(i18n.ts.notFoundDescription));
		const result = view.getByRole('status');
		expect(result.getAttribute('data-type')).toBe('notFound');
		expect(result.closest('._pageBody')).not.toBeNull();
		expect(view.queryByTestId('note-detail')).toBeNull();
		expect(view.queryByRole('complementary')).toBeNull();
		expect(view.queryByTestId('recommendations')).toBeNull();
	});

	test('当前详情在读取中删除后，迟到的成功响应不能恢复内容', async () => {
		const note = makeLifecycleNote('deleted-during-fetch');
		let finish!: (note: Misskey.entities.Note) => void;
		noteMocks.api.mockImplementationOnce(() => new Promise<Misskey.entities.Note>(resolve => { finish = resolve; }));
		const view = renderNotePage(note.id);
		globalEvents.emit('noteDeleted', note.id, null, null, 'author');
		await waitFor(() => expect(view.getByRole('status').textContent).toBe(i18n.ts.notFoundDescription));
		finish(note);
		await nextTick();
		await nextTick();
		expect(view.getByRole('status').textContent).toBe(i18n.ts.notFoundDescription);
		expect(view.queryByTestId('note-detail')).toBeNull();
		expect(view.queryByRole('complementary')).toBeNull();
	});

	test('切换详情后，旧请求的成功响应不能替换当前内容', async () => {
		const previous = makeLifecycleNote('previous-detail');
		const current = makeLifecycleNote('current-detail');
		let finish!: (note: Misskey.entities.Note) => void;
		noteMocks.api
			.mockImplementationOnce(() => new Promise<Misskey.entities.Note>(resolve => { finish = resolve; }))
			.mockResolvedValueOnce(current);
		const view = renderNotePage(previous.id);
		await view.rerender({ noteId: current.id });
		await waitFor(() => expect(view.getByTestId('note-detail').textContent).toBe(current.text));
		finish(previous);
		await nextTick();
		await nextTick();
		expect(view.getByTestId('note-detail').textContent).toBe(current.text);
		expect(view.queryByRole('status')).toBeNull();
	});

	test('其他帖子删除时保留当前详情，不重新读取', async () => {
		const note = makeLifecycleNote('visible-detail');
		noteMocks.api.mockResolvedValueOnce(note);
		const view = renderNotePage(note.id);
		await waitFor(() => expect(view.getByTestId('note-detail').textContent).toBe(note.text));
		const detail = view.getByTestId('note-detail');
		globalEvents.emit('noteDeleted', 'another-note', null, null, 'community');
		await nextTick();
		expect(view.getByTestId('note-detail')).toBe(detail);
		expect(view.queryByRole('status')).toBeNull();
		expect(noteMocks.api).toHaveBeenCalledTimes(1);
	});

	test('普通读取错误保留重试入口，重试成功后显示详情', async () => {
		const note = makeLifecycleNote('retried-detail');
		noteMocks.api.mockRejectedValueOnce(new Error('network unavailable')).mockResolvedValueOnce(note);
		const view = renderNotePage(note.id);
		await waitFor(() => expect(view.getByRole('alert')).toBeTruthy());
		expect(view.queryByRole('status')).toBeNull();
		await fireEvent.click(view.getByRole('button', { name: '重试' }));
		await waitFor(() => expect(view.getByTestId('note-detail').textContent).toBe(note.text));
		expect(view.queryByRole('alert')).toBeNull();
		expect(noteMocks.api).toHaveBeenCalledTimes(2);
	});
});

describe('取消转发反馈与防重', () => {
	const onDeleted = vi.fn();
	const registeredRenotes: [string, string][] = [];

	beforeEach(() => {
		vi.clearAllMocks();
		noteMocks.account = { id: 'renoter', mutedWords: [], hardMutedWords: [] };
		noteMocks.api.mockReset().mockResolvedValue(undefined);
		globalEvents.on('noteDeleted', onDeleted);
	});

	afterEach(() => {
		cleanup();
		globalEvents.off('noteDeleted', onDeleted);
		for (const [targetId, renoteId] of registeredRenotes) unregisterMyRenote(targetId, renoteId);
		registeredRenotes.length = 0;
		noteMocks.account = null;
	});

	function makeRenote(id: string, overrides: Partial<Misskey.entities.Note> = {}) {
		const original = makeLifecycleNote(`${id}-original`, { renoteCount: 1 });
		return makeLifecycleNote(id, {
			userId: 'renoter', user: { id: 'renoter', username: 'renoter', host: null } as Misskey.entities.UserLite,
			text: null, renoteId: original.id, renote: original,
			...overrides,
		});
	}

	async function renderRenoteActions(note: Misskey.entities.Note) {
		const { useNote } = await vi.importActual<typeof import('@/composables/use-note.js')>('@/composables/use-note.js');
		let action!: ReturnType<typeof useNote>;
		const view = render(defineComponent({
			setup() {
				action = useNote({ note }, { rootEl: ref<HTMLElement | null>(null) });
				return { isDeleted: action.isDeleted, cancel: () => action.deleteRenote() };
			},
			template: '<article v-if="!isDeleted"><button type="button" @click="cancel">取消转发</button></article>',
		}));
		if (note.renoteId) registeredRenotes.push([note.renoteId, note.id]);
		return { view, action };
	}

	function expectNoDialog() {
		expect(noteMocks.apiWithDialog).not.toHaveBeenCalled();
		expect(noteMocks.confirm).not.toHaveBeenCalled();
		expect(noteMocks.alert).not.toHaveBeenCalled();
		expect(noteMocks.popup).not.toHaveBeenCalled();
	}

	test('请求期间保留条目，连续点击和成功后再调用都只删除一次并显示一个 toast', async () => {
		const note = makeRenote('cancel-once');
		let finish!: () => void;
		noteMocks.api.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
		const { view, action } = await renderRenoteActions(note);
		const item = view.getByRole('article');
		const button = view.getByRole('button', { name: '取消转发' });
		await Promise.all([fireEvent.click(button), fireEvent.click(button)]);
		await action.deleteRenote();
		expect(noteMocks.api).toHaveBeenCalledExactlyOnceWith('notes/delete', { noteId: note.id });
		expect(view.getByRole('article')).toBe(item);
		expect(noteMocks.toast).not.toHaveBeenCalled();
		expect(onDeleted).not.toHaveBeenCalled();

		finish();
		await waitFor(() => expect(view.queryByRole('article')).toBeNull());
		expect(noteMocks.toast).toHaveBeenCalledExactlyOnceWith(i18n.ts.unrenoted, 'success');
		expect(onDeleted).toHaveBeenCalledExactlyOnceWith(note.id, null, note.renoteId, 'author');
		expect(getMyRenoteId(note.renoteId!)).toBeNull();
		await action.deleteRenote();
		expect(noteMocks.api).toHaveBeenCalledOnce();
		expect(noteMocks.toast).toHaveBeenCalledOnce();
		expect(onDeleted).toHaveBeenCalledOnce();
		expectNoDialog();
	});

	test('取消失败只显示错误 toast，保留条目及转发记录并允许重试', async () => {
		const note = makeRenote('cancel-retry');
		noteMocks.api.mockRejectedValueOnce(new TypeError('Failed to fetch'));
		const { view, action } = await renderRenoteActions(note);
		const item = view.getByRole('article');
		await action.deleteRenote();
		expect(noteMocks.toast).toHaveBeenCalledExactlyOnceWith(i18n.ts.unrenoteFailed, 'error');
		expect(view.getByRole('article')).toBe(item);
		expect(action.isDeleted.value).toBe(false);
		expect(getMyRenoteId(note.renoteId!)).toBe(note.id);
		expect(onDeleted).not.toHaveBeenCalled();
		expectNoDialog();

		await action.deleteRenote();
		await nextTick();
		expect(noteMocks.api).toHaveBeenCalledTimes(2);
		expect(view.queryByRole('article')).toBeNull();
		expect(noteMocks.toast).toHaveBeenCalledTimes(2);
		expect(noteMocks.toast).toHaveBeenLastCalledWith(i18n.ts.unrenoted, 'success');
		expect(onDeleted).toHaveBeenCalledExactlyOnceWith(note.id, null, note.renoteId, 'author');
		expectNoDialog();
	});

	test.each(['其他人的转发', '错误的转发 ID', '非纯转发'] as const)('%s不发起删除，不移除条目', async scenario => {
		const note = makeRenote(`cancel-invalid-${scenario}`, scenario === '其他人的转发'
			? { userId: 'another-owner' }
			: scenario === '非纯转发' ? { text: '引用内容' } : {});
		const { view, action } = await renderRenoteActions(note);
		const item = view.getByRole('article');
		await action.deleteRenote(scenario === '错误的转发 ID' ? 'unrelated-renote-id' : note.id);
		expect(noteMocks.api).not.toHaveBeenCalled();
		expect(noteMocks.toast).not.toHaveBeenCalled();
		expect(onDeleted).not.toHaveBeenCalled();
		expect(view.getByRole('article')).toBe(item);
		expectNoDialog();
	});

	test('会话已处理的认证错误不重复提示，也不移除转发', async () => {
		const note = makeRenote('cancel-session-error');
		const error = { code: 'AUTHENTICATION_FAILED', id: 'revoked' };
		markAccountSessionErrorHandled(error);
		noteMocks.api.mockRejectedValueOnce(error);
		const { view, action } = await renderRenoteActions(note);
		const item = view.getByRole('article');
		await action.deleteRenote();
		expect(view.getByRole('article')).toBe(item);
		expect(noteMocks.toast).not.toHaveBeenCalled();
		expect(onDeleted).not.toHaveBeenCalled();
		expectNoDialog();
	});
});
