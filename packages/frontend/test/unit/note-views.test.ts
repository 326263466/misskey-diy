/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { cleanup, render } from '@testing-library/vue';
import { defineComponent, nextTick, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { entities } from 'misskey-js';
import { flushNoteViews, useNoteViews } from '@/composables/use-note-views.js';
import { RecommendationPaginator } from '@/utility/recommendation-paginator.js';
import MkNoteRecommendations from '@/components/MkNoteRecommendations.vue';
import { DI } from '@/di.js';

type Viewer = {
	id: string;
	policies?: { gtlAvailable: boolean };
	mutedWords?: (string | string[])[];
	hardMutedWords?: (string | string[])[];
};

const mocks = vi.hoisted(() => ({
	api: vi.fn(),
	emit: vi.fn(),
	wordMute: vi.fn(),
	account: { current: { id: 'viewer' } as Viewer | null },
}));

vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/i.js', () => ({ get $i() { return mocks.account.current; } }));
vi.mock('@/composables/use-note-capture.js', () => ({ noteEvents: { emit: mocks.emit } }));
vi.mock('@/composables/use-note.js', () => ({ checkNoteWordMute: mocks.wordMute }));
vi.mock('@/instance.js', () => ({ instance: { policies: { gtlAvailable: true } } }));

let documentVisibility: DocumentVisibilityState = 'visible';
let noteSequence = 0;
const observers: IntersectionObserverMock[] = [];
const visibilityStateDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');

class IntersectionObserverMock {
	readonly observed = new Set<Element>();
	readonly observe = vi.fn((element: Element) => this.observed.add(element));
	readonly unobserve = vi.fn((element: Element) => this.observed.delete(element));
	readonly disconnect = vi.fn(() => this.observed.clear());

	constructor(readonly callback: IntersectionObserverCallback, readonly options?: IntersectionObserverInit) {
		observers.push(this);
	}

	setVisible(element: Element, intersectionRatio: number): void {
		this.callback([{ target: element, isIntersecting: intersectionRatio > 0, intersectionRatio } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
	}
}

function setVisibility(state: DocumentVisibilityState): void {
	documentVisibility = state;
	document.dispatchEvent(new Event('visibilitychange'));
}

async function mountNote(id = `note-${++noteSequence}`) {
	const noteId = ref(id);
	const enabled = ref(true);
	const view = render(defineComponent({
		setup() {
			const target = ref<HTMLElement | null>(null);
			useNoteViews(target, noteId, enabled);
			return { target };
		},
		template: '<article ref="target"></article>',
	}));
	await nextTick();
	const element = view.container.firstElementChild!;
	return { ...view, element, id, noteId, enabled };
}

function setVisible(element: Element, intersectionRatio = 1): void {
	const observer = observers.find(item => item.observed.has(element));
	expect(observer).toBeDefined();
	observer!.setVisible(element, intersectionRatio);
}

function sidebarNote(overrides: Partial<entities.Note> = {}): entities.Note {
	const id = `sidebar-note-${++noteSequence}`;
	return {
		id, text: id, userId: 'author', user: { id: 'author', username: 'author' },
		createdAt: '2026-11-08T00:00:00.000Z', visibility: 'public',
		files: [], fileIds: [], renoteId: null, replyId: null, likeCount: 0, repliesCount: 0,
		...overrides,
	} as entities.Note;
}

function mountSidebar(active = ref(true)) {
	return render(MkNoteRecommendations, {
		props: { excludeId: 'current-note' },
		global: {
			provide: { [DI.pageActive]: active },
			stubs: {
				MkA: { props: ['to'], template: '<a :href="to"><slot/></a>' },
				Mfm: { props: ['text'], template: '<span>{{ text }}</span>' },
			},
		},
	});
}

describe('useNoteViews', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		mocks.api.mockReset().mockResolvedValue(undefined);
		mocks.emit.mockReset();
		mocks.wordMute.mockReset().mockReturnValue(false);
		mocks.account.current = { id: 'viewer', policies: { gtlAvailable: true }, mutedWords: [], hardMutedWords: [] };
		observers.length = 0;
		documentVisibility = 'visible';
		Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => documentVisibility });
		vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
	});

	afterEach(async () => {
		setVisibility('hidden');
		cleanup();
		await vi.runOnlyPendingTimersAsync();
		vi.useRealTimers();
		vi.unstubAllGlobals();
		if (visibilityStateDescriptor) Object.defineProperty(document, 'visibilityState', visibilityStateDescriptor);
		else Reflect.deleteProperty(document, 'visibilityState');
	});

	test.each(['mutedWords', 'hardMutedWords'] as const)('侧栏省略公共关键词判断命中的摘要，只上报实际可见项（%s）', async setting => {
		const muted = sidebarNote();
		const shown = sidebarNote();
		mocks.account.current![setting] = [['hidden']];
		mocks.wordMute.mockImplementation((note, _viewer, words) => note.id === muted.id && words === mocks.account.current![setting] ? [['hidden']] : false);
		mocks.api.mockImplementation(async endpoint => endpoint === 'notes/recommended' ? [muted, shown] : undefined);
		const view = mountSidebar();
		await vi.advanceTimersByTimeAsync(0);
		expect(view.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([`/notes/${shown.id}`]);
		await vi.advanceTimersByTimeAsync(2000);
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'notes/views')).toEqual([]);

		setVisible(view.getByRole('listitem'));
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'notes/views')).toEqual([
			['notes/views', { noteIds: [shown.id] }, undefined, expect.any(AbortSignal)],
		]);
	});

	test('侧栏离开当前页面取消停留，转发摘要曝光归到原帖', async () => {
		const original = sidebarNote();
		const renote = sidebarNote({ text: null, renoteId: original.id, renote: original });
		mocks.api.mockImplementation(async endpoint => endpoint === 'notes/recommended' ? [renote] : undefined);
		const active = ref(true);
		const view = mountSidebar(active);
		await vi.advanceTimersByTimeAsync(0);
		const element = view.getByRole('listitem');
		setVisible(element);
		await vi.advanceTimersByTimeAsync(600);
		active.value = false;
		await nextTick();
		await vi.advanceTimersByTimeAsync(2000);
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'notes/views')).toEqual([]);

		active.value = true;
		await nextTick();
		setVisible(element);
		await vi.advanceTimersByTimeAsync(999);
		await flushNoteViews();
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'notes/views')).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);
		await flushNoteViews();
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'notes/views')).toEqual([
			['notes/views', { noteIds: [original.id] }, undefined, expect.any(AbortSignal)],
		]);
	});

	test('requires a continuous second in the actual viewport and does not count a stationary post again', async () => {
		const note = await mountNote();
		await vi.advanceTimersByTimeAsync(2000);
		expect(mocks.api).not.toHaveBeenCalled();

		setVisible(note.element, 0.05);
		await vi.advanceTimersByTimeAsync(1500);
		expect(mocks.api).not.toHaveBeenCalled();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(900);
		setVisible(note.element, 0);
		await vi.advanceTimersByTimeAsync(500);
		expect(mocks.api).not.toHaveBeenCalled();

		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(999);
		await flushNoteViews();
		expect(mocks.api).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(101);
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('notes/views', { noteIds: [note.id] }, undefined, expect.any(AbortSignal));
		expect(mocks.emit).toHaveBeenCalledExactlyOnceWith(`statsUpdated:${note.id}`);
		await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
		expect(mocks.api).toHaveBeenCalledTimes(1);
		setVisible(note.element, 0);
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(2);
	});

	test('starts a fresh dwell after the document returns to the foreground', async () => {
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(600);
		setVisibility('hidden');
		await vi.advanceTimersByTimeAsync(2000);
		expect(mocks.api).not.toHaveBeenCalled();
		setVisibility('visible');
		await vi.advanceTimersByTimeAsync(999);
		expect(mocks.api).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(101);
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('notes/views', { noteIds: [note.id] }, undefined, expect.any(AbortSignal));
	});

	test('cancels an unsent batch in the background and can count a later foreground exposure', async () => {
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1000);
		setVisibility('hidden');
		await vi.advanceTimersByTimeAsync(200);
		expect(mocks.api).not.toHaveBeenCalled();
		setVisibility('visible');
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(1);
	});

	test('shares deduplication across duplicate components and remounts for 24 hours', async () => {
		const first = await mountNote();
		const second = await mountNote(first.id);
		expect(observers).toHaveLength(1);
		setVisible(first.element);
		setVisible(second.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('notes/views', { noteIds: [first.id] }, undefined, expect.any(AbortSignal));
		first.unmount();
		second.unmount();
		const remount = await mountNote(first.id);
		setVisible(remount.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(23 * 60 * 60 * 1000);
		setVisible(remount.element, 0);
		setVisible(remount.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
		setVisible(remount.element, 0);
		setVisible(remount.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(2);
	});

	test('batches distinct posts into requests containing at most 50 ids', async () => {
		const ids: string[] = [];
		for (let index = 0; index < 53; index++) {
			const note = await mountNote();
			ids.push(note.id);
			setVisible(note.element);
		}
		await vi.advanceTimersByTimeAsync(1200);
		expect(mocks.api.mock.calls).toEqual([
			['notes/views', { noteIds: ids.slice(0, 50) }, undefined, expect.any(AbortSignal)],
			['notes/views', { noteIds: ids.slice(50) }, undefined, expect.any(AbortSignal)],
		]);
	});

	test('cancels unfinished exposures on disable and unmount', async () => {
		const first = await mountNote();
		const second = await mountNote();
		setVisible(first.element);
		setVisible(second.element);
		await vi.advanceTimersByTimeAsync(500);
		first.enabled.value = false;
		second.unmount();
		await nextTick();
		await vi.advanceTimersByTimeAsync(1000);
		expect(mocks.api).not.toHaveBeenCalled();
		expect(observers[0].unobserve).toHaveBeenCalledWith(first.element);
		expect(observers[0].unobserve).toHaveBeenCalledWith(second.element);
		expect(observers[0].disconnect).toHaveBeenCalledTimes(1);

		first.enabled.value = true;
		await nextTick();
		setVisible(first.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('notes/views', { noteIds: [first.id] }, undefined, expect.any(AbortSignal));
	});

	test('discards a previous post dwell when the same component switches notes', async () => {
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(600);
		note.noteId.value = `note-${++noteSequence}`;
		await nextTick();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(500);
		expect(mocks.api).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(600);
		expect(mocks.api).toHaveBeenCalledExactlyOnceWith('notes/views', { noteIds: [note.noteId.value] }, undefined, expect.any(AbortSignal));
	});

	test('does not report anonymous exposures or assume visibility without an observer', async () => {
		mocks.account.current = null;
		await mountNote();
		mocks.account.current = { id: 'viewer' };
		vi.stubGlobal('IntersectionObserver', undefined);
		await mountNote();
		await vi.advanceTimersByTimeAsync(2000);
		expect(observers).toHaveLength(0);
		expect(mocks.api).not.toHaveBeenCalled();
	});

	test('allows a later exposure to retry a failed report without a stationary retry loop', async () => {
		mocks.api.mockRejectedValueOnce(new Error('offline'));
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(1);
		expect(mocks.emit).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(5000);
		expect(mocks.api).toHaveBeenCalledTimes(1);
		setVisible(note.element, 0);
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api).toHaveBeenCalledTimes(2);
		expect(mocks.emit).toHaveBeenCalledExactlyOnceWith(`statsUpdated:${note.id}`);
	});

	test.each(['queued', 'in-flight'] as const)('新推荐等待已达标的曝光上报完成（%s）', async state => {
		let finishReport!: () => void;
		const report = new Promise<void>(resolve => { finishReport = resolve; });
		mocks.api.mockImplementation((endpoint: string) => endpoint === 'notes/views' ? report : Promise.resolve([]));
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(state === 'queued' ? 1000 : 1100);
		const paginator = new RecommendationPaginator('notes/recommended', { params: {}, beforeFetch: flushNoteViews });
		const loading = paginator.init();
		await Promise.resolve();
		const callsBeforeReport = mocks.api.mock.calls.map(([endpoint]) => endpoint);
		finishReport();
		await loading;
		expect(callsBeforeReport).toEqual(['notes/views']);
		expect(mocks.api.mock.calls.map(([endpoint]) => endpoint)).toEqual(['notes/views', 'notes/recommended']);
		expect(mocks.api.mock.calls[0][1]).toEqual({ noteIds: [note.id] });
	});

	test('曝光上报失败不阻止新推荐请求', async () => {
		mocks.api.mockImplementation(async (endpoint: string) => {
			if (endpoint === 'notes/views') throw new Error('offline');
			return [];
		});
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1000);
		const paginator = new RecommendationPaginator('notes/recommended', { params: {}, beforeFetch: flushNoteViews });
		await paginator.init();
		expect(mocks.api.mock.calls.map(([endpoint]) => endpoint)).toEqual(['notes/views', 'notes/recommended']);
		expect(paginator.error.value).toBe(false);
		expect(mocks.emit).not.toHaveBeenCalled();
	});

	test('曝光请求超时后推荐继续加载，并允许之后重新计数', async () => {
		mocks.api.mockResolvedValue([]).mockImplementationOnce((_endpoint: string, _data: unknown, _token: unknown, signal: AbortSignal) => new Promise<void>((_resolve, reject) => {
			signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
		}));
		const note = await mountNote();
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1000);
		const paginator = new RecommendationPaginator('notes/recommended', { params: {}, beforeFetch: flushNoteViews });
		const loading = paginator.init();
		await vi.advanceTimersByTimeAsync(9999);
		expect(mocks.api.mock.calls.map(([endpoint]) => endpoint)).toEqual(['notes/views']);
		expect(paginator.fetching.value).toBe(true);

		await vi.advanceTimersByTimeAsync(1);
		await loading;
		expect(mocks.api.mock.calls[0][3].aborted).toBe(true);
		expect(mocks.api.mock.calls.map(([endpoint]) => endpoint)).toEqual(['notes/views', 'notes/recommended']);
		expect(paginator.fetching.value).toBe(false);
		expect(paginator.error.value).toBe(false);
		expect(mocks.emit).not.toHaveBeenCalled();

		setVisible(note.element, 0);
		setVisible(note.element);
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.api.mock.calls[2][1]).toEqual({ noteIds: [note.id] });
		expect(mocks.emit).toHaveBeenCalledExactlyOnceWith(`statsUpdated:${note.id}`);
	});
});
