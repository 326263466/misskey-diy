/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { h, nextTick, ref, Suspense } from 'vue';
import type { Ref } from 'vue';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/vue';
import type { entities } from 'misskey-js';
import MkMarkdown from '@/components/MkMarkdown.vue';
import type { MarkdownHeading } from '@/components/MkMarkdown.vue';
import ArticleToc from '@/pages/articles/article.toc.vue';
import ArticleEditor from '@/pages/articles/editor.vue';
import ArticleCategories from '@/pages/admin/article-categories.vue';
import { DI } from '@/di.js';
import { i18n } from '@/i18n.js';
import { writeArticleDraft } from '@/utility/article-drafts.js';
import type { StoredArticleDraft } from '@/utility/article-drafts.js';

const mocks = vi.hoisted(() => ({
	api: vi.fn(), confirm: vi.fn(), inputText: vi.fn(), toast: vi.fn(), popupMenu: vi.fn(),
	fetchInstance: vi.fn(), restoreSession: vi.fn(), listDrafts: vi.fn(),
	router: { push: vi.fn(), pushByPath: vi.fn(), back: vi.fn(), beforeLeave: null },
	meta: { articleCategories: [{ id: 'category-one', name: '分类一' }], articleTags: ['旧标签'] },
	instance: { articleCategories: [] as { id: string; name: string }[] },
}));

const flushPromises = () => new Promise<void>(resolve => window.setTimeout(resolve, 0));
let popupRoot: HTMLDivElement;

vi.mock('md-editor-v3', async importOriginal => ({
	...await importOriginal<typeof import('md-editor-v3')>(),
	MdEditor: {
		props: ['id', 'modelValue', 'disabled'], emits: ['update:modelValue'],
		setup(_props: unknown, { expose }: { expose: (value: unknown) => void }) { expose({ togglePreview: () => {} }); },
		template: '<div :id="id"><div class="md-editor-input-wrapper"><textarea aria-label="Markdown body" :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)"/></div></div>',
	},
}));

vi.mock('@/store.js', async () => {
	const { ref } = await import('vue');
	return { store: { r: { darkMode: ref(false) } } };
});
vi.mock('@/utility/external-link.js', () => ({ confirmExternalLink: vi.fn() }));
vi.mock('@/os.js', () => ({ popupMenu: mocks.popupMenu, confirm: mocks.confirm, inputText: mocks.inputText, toast: mocks.toast }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/instance.js', () => ({ instance: mocks.instance, fetchInstance: mocks.fetchInstance }));
vi.mock('@/i.js', () => ({ ensureSignin: () => ({ id: 'article-owner' }) }));
vi.mock('@/router.js', () => ({ useRouter: () => mocks.router }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/utility/drive.js', () => ({ selectFile: vi.fn(), uploadFile: vi.fn() }));
vi.mock('@/utility/draft-session.js', () => ({ createDraftSession: () => ({
	id: `composer:${crypto.randomUUID()}`, restore: mocks.restoreSession, release: vi.fn(), dispose: vi.fn(), markPersisted: vi.fn(),
}) }));
vi.mock('@/utility/article-drafts.js', async importOriginal => ({
	...await importOriginal<typeof import('@/utility/article-drafts.js')>(), listArticleDrafts: mocks.listDrafts,
}));
vi.mock('@/components/MkButton.vue', () => ({ default: {
	props: ['disabled', 'wait'], template: '<button type="button" :disabled="disabled || wait"><slot/></button>',
} }));
vi.mock('@/components/MkInput.vue', () => ({ default: {
	props: ['modelValue', 'disabled'], emits: ['update:modelValue'],
	template: '<label><slot name="label"/><input :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)"/></label>',
} }));
vi.mock('@/components/MkModal.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkModalWindow.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkImgWithBlurhash.vue', () => ({ default: { render: () => null } }));
vi.mock('@/pages/articles/category-picker.vue', () => ({ default: { render: () => null } }));
vi.mock('@/pages/articles/tag-select.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkPaginationBar.vue', () => ({ DEFAULT_PAGE_SIZE: 20, default: {
	props: ['items'], template: '<div><slot :items="items" :pageSize="20"/></div>',
} }));
vi.mock('@/pages/articles/drafts-dialog.vue', async () => {
	const { defineComponent } = await import('vue');
	return { default: defineComponent({
		props: ['drafts', 'cloudDrafts', 'busy'], emits: ['closed', 'restoreCloud', 'deleteCloud', 'delete'],
		setup(_props, { emit, expose }) { expose({ close: () => emit('closed') }); },
		template: '<div role="dialog"><div v-for="draft in cloudDrafts" :key="draft.id"><button :disabled="busy" @click="$emit(\'restoreCloud\', draft)">{{ draft.title }} restore</button><button :disabled="busy" @click="$emit(\'deleteCloud\', draft)">{{ draft.title }} delete</button></div><button v-for="entry in drafts" :key="entry.key" :disabled="busy" @click="$emit(\'delete\', entry)">{{ entry.draft.title }} delete local</button></div>',
	}) };
});

beforeEach(() => {
	vi.resetAllMocks();
	localStorage.clear();
	popupRoot = document.createElement('div');
	popupRoot.id = 'misskey-popups';
	document.body.appendChild(popupRoot);
	mocks.router.beforeLeave = null;
	mocks.meta.articleCategories = [{ id: 'category-one', name: '分类一' }];
	mocks.meta.articleTags = ['旧标签'];
	mocks.instance.articleCategories = structuredClone(mocks.meta.articleCategories);
	mocks.fetchInstance.mockResolvedValue({});
	mocks.restoreSession.mockResolvedValue(undefined);
	mocks.listDrafts.mockReturnValue([]);
	mocks.confirm.mockResolvedValue({ canceled: false });
	mocks.inputText.mockResolvedValue({ canceled: false, result: '新标签' });
	mocks.api.mockImplementation(async (endpoint: string) => {
		if (endpoint === 'admin/meta') return structuredClone(mocks.meta);
		if (endpoint === 'articles/drafts/show') return cloudDraft();
		if (endpoint === 'articles/drafts/list') return [cloudDraft()];
		if (endpoint === 'articles/drafts/save') return { revision: 4 };
		if (endpoint === 'admin/article-tags/update') return ['新标签'];
		return {};
	});
});
afterEach(() => {
	cleanup();
	popupRoot.remove();
	vi.restoreAllMocks();
});

function latestCatalog(view: ReturnType<typeof render>): MarkdownHeading[] | undefined {
	return (view.emitted().catalog?.at(-1) as [MarkdownHeading[]] | undefined)?.[0];
}

test('目录对应真实标题，保留重复标题并识别 Setext 层级', async () => {
	const view = render(MkMarkdown, { props: {
		previewId: 'article-catalog',
		text: '# 重复标题\n\n> ## 引用内标题\n\n## 重复标题\n\nSetext 一级\n===\n\nSetext 二级\n---',
	} });
	await waitFor(() => expect(latestCatalog(view)).toHaveLength(4));
	const catalog = latestCatalog(view)!;
	expect(catalog.map(({ text, level }) => ({ text, level }))).toEqual([
		{ text: '重复标题', level: 1 },
		{ text: '重复标题', level: 2 },
		{ text: 'Setext 一级', level: 1 },
		{ text: 'Setext 二级', level: 2 },
	]);
	expect(new Set(catalog.map(heading => heading.id)).size).toBe(catalog.length);
	const headings = within(view.container as HTMLElement).getAllByRole('heading');
	expect(catalog.map(heading => heading.id)).toEqual(headings.filter(heading => heading.id).map(heading => heading.id));
	for (const entry of catalog) {
		const heading = document.getElementById(entry.id);
		expect(view.container.contains(heading)).toBe(true);
		expect(heading?.textContent).toBe(entry.text);
		expect(heading?.tagName).toBe(`H${entry.level}`);
	}
});

test('正文不再包含标题时清空目录，代码块内的井号不算标题', async () => {
	const view = render(MkMarkdown, { props: { text: '# 原有标题' } });
	await waitFor(() => expect(latestCatalog(view)).toHaveLength(1));
	await view.rerender({ text: '普通正文\n\n```md\n# 代码中的标题\n```' });
	await waitFor(() => expect(latestCatalog(view)).toEqual([]));
	expect(within(view.container as HTMLElement).queryAllByRole('heading')).toHaveLength(0);
});

test('点击同名目录项时聚焦对应的正文标题', async () => {
	const previewId = 'article-catalog-navigation';
	const view = render(MkMarkdown, { props: { previewId, text: '# 重复标题\n\n正文\n\n## 重复标题' } });
	await waitFor(() => expect(latestCatalog(view)).toHaveLength(2));
	const headings = latestCatalog(view)!;
	const toc = render(ArticleToc, { props: { headings, previewId, compact: false } });
	const links = within(toc.container as HTMLElement).getAllByRole('link', { name: '重复标题' });
	await fireEvent.click(links[1]);
	expect(document.activeElement).toBe(document.getElementById(headings[1].id));
	expect(document.activeElement).not.toBe(document.getElementById(headings[0].id));
});

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((success, failure) => { resolve = success; reject = failure; });
	return { promise, resolve, reject };
}

function cloudDraft(title = '云稿'): entities.ArticlesDraftsShowResponse {
	return { id: 'cloud-one', revision: 3, updatedAt: '2026-11-04T00:00:00.000Z', title, summary: '', text: '云稿正文', name: 'cloud-article', articleCategoryId: null, articleTags: [], articleId: null, cover: null };
}

const pageStubs = {
	PageWithHeader: { template: '<main><slot name="header-actions"/><slot/><slot name="footer"/></main>' },
	MkLoading: true,
	MkAvatar: true,
};

async function mountEditor(pageActive = ref(true), props: { cloudDraftId?: string } = {}) {
	const view = render(ArticleEditor, { props, global: { stubs: pageStubs, provide: { [DI.pageActive]: pageActive } } });
	await waitFor(() => expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).disabled).toBe(false));
	return view;
}

async function openDrafts(view: ReturnType<typeof render>) {
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._article.menu }));
	const menu = mocks.popupMenu.mock.lastCall?.[0] as { text?: string; action?: () => void }[];
	menu.find(item => item.text === i18n.ts._article.drafts)?.action?.();
	await waitFor(() => expect(view.getByRole('button', { name: '云稿 restore' })).toBeTruthy());
}

async function leaveAndReturn(pageActive: Ref<boolean>) {
	pageActive.value = false;
	await nextTick();
	pageActive.value = true;
	await nextTick();
}

test.each(['input', 'leave'] as const)('云稿读取迟到时不覆盖已变化的编辑会话（%s）', async change => {
	const pageActive = ref(true);
	const view = await mountEditor(pageActive);
	await fireEvent.update(view.getByLabelText(i18n.ts._article.title), '当前标题');
	await openDrafts(view);
	const reading = deferred<entities.ArticlesDraftsShowResponse>();
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'articles/drafts/show' ? reading.promise : [cloudDraft()]);
	await fireEvent.click(view.getByRole('button', { name: '云稿 restore' }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('articles/drafts/show', { draftId: 'cloud-one' }));
	if (change === 'input') {
		// 改了又改回仍应失效，不能只比较最后一次内容快照。
		await fireEvent.update(view.getByLabelText(i18n.ts._article.title), '临时标题');
		await fireEvent.update(view.getByLabelText(i18n.ts._article.title), '当前标题');
	} else await leaveAndReturn(pageActive);
	reading.resolve(cloudDraft('迟到标题'));
	await flushPromises();
	expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).value).toBe('当前标题');
	expect(mocks.router.push).not.toHaveBeenCalled();
	expect(mocks.router.pushByPath).not.toHaveBeenCalled();
});

test('当前云稿恢复成功并保留云稿修订，后续保存使用该修订', async () => {
	const view = await mountEditor();
	await openDrafts(view);
	await fireEvent.click(view.getByRole('button', { name: '云稿 restore' }));
	await waitFor(() => expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).value).toBe('云稿'));
	await waitFor(() => expect(view.queryByRole('dialog')).toBeNull());
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._article.saveDraft }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('articles/drafts/save', expect.objectContaining({ draftId: 'cloud-one', expectedRevision: 3, title: '云稿', text: '云稿正文' })));
});

test('草稿会话恢复等待期间失活后重新初始化，旧结果不能覆盖新输入', async () => {
	const claiming = deferred<void>();
	mocks.restoreSession.mockReturnValueOnce(claiming.promise).mockResolvedValue(undefined);
	const pageActive = ref(true);
	const view = render(ArticleEditor, { props: { cloudDraftId: 'cloud-one' }, global: { stubs: pageStubs, provide: { [DI.pageActive]: pageActive } } });
	await waitFor(() => expect(mocks.restoreSession).toHaveBeenCalledOnce());
	await leaveAndReturn(pageActive);
	await waitFor(() => expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).disabled).toBe(false));
	await fireEvent.update(view.getByLabelText(i18n.ts._article.title), '恢复后的输入');
	claiming.resolve();
	await flushPromises();
	expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).value).toBe('恢复后的输入');
});

test('离开再返回后确认旧云稿删除不发送请求，也不阻塞新的确认', async () => {
	const pageActive = ref(true);
	const view = await mountEditor(pageActive);
	await openDrafts(view);
	const confirming = deferred<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirming.promise);
	await fireEvent.click(view.getByRole('button', { name: '云稿 delete' }));
	await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
	await leaveAndReturn(pageActive);
	await openDrafts(view);
	const freshConfirm = deferred<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(freshConfirm.promise);
	await fireEvent.click(view.getByRole('button', { name: '云稿 delete' }));
	await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(2));
	confirming.resolve({ canceled: false });
	await flushPromises();
	expect(mocks.api.mock.calls.some(([endpoint]) => endpoint === 'articles/drafts/delete')).toBe(false);
	// 旧确认的 finally 不能解除后来这次确认的等待状态。
	await fireEvent.click(view.getByRole('button', { name: '云稿 delete' }));
	expect(mocks.confirm).toHaveBeenCalledTimes(2);
	freshConfirm.resolve({ canceled: true });
	await flushPromises();
});

test('已发送的云稿删除在失活时成功后保留正文并解除原云稿关联', async () => {
	const pageActive = ref(true);
	const view = await mountEditor(pageActive, { cloudDraftId: 'cloud-one' });
	await openDrafts(view);
	const deleting = deferred<void>();
	mocks.api.mockImplementation(async (endpoint: string) => {
		if (endpoint === 'articles/drafts/delete') return deleting.promise;
		if (endpoint === 'articles/drafts/list') return [cloudDraft()];
		return { revision: 1 };
	});
	await fireEvent.click(view.getByRole('button', { name: '云稿 delete' }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('articles/drafts/delete', { draftId: 'cloud-one', expectedRevision: 3 }));
	pageActive.value = false;
	await nextTick();
	deleting.resolve();
	await flushPromises();
	pageActive.value = true;
	await nextTick();
	expect((view.getByLabelText(i18n.ts._article.title) as HTMLInputElement).value).toBe('云稿');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._article.saveDraft }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('articles/drafts/save', expect.objectContaining({ expectedRevision: 0, title: '云稿' })));
	const saved = mocks.api.mock.calls.find(([endpoint]) => endpoint === 'articles/drafts/save')?.[1];
	expect(saved.draftId).not.toBe('cloud-one');
});

test('云稿删除冲突保留原修订与正文', async () => {
	const view = await mountEditor(ref(true), { cloudDraftId: 'cloud-one' });
	await openDrafts(view);
	mocks.api.mockImplementation(async (endpoint: string) => {
		if (endpoint === 'articles/drafts/delete') throw Object.assign(new Error('Draft conflict'), { code: 'DRAFT_CONFLICT' });
		if (endpoint === 'articles/drafts/list') return [cloudDraft()];
		return { revision: 4 };
	});
	await fireEvent.click(view.getByRole('button', { name: '云稿 delete' }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._article.cloudDraftConflict, 'error'));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._article.saveDraft }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('articles/drafts/save', expect.objectContaining({ draftId: 'cloud-one', expectedRevision: 3, title: '云稿' })));
});

test.each(['leave', 'changed'] as const)('本地草稿删除确认保护失活会话和外部改动（%s）', async change => {
	const pageActive = ref(true);
	const view = await mountEditor(pageActive);
	const key = 'misskey:articleDraft:article-owner:stored';
	const draft = { version: 1 as const, title: '本地稿', summary: '', text: '保留正文', name: 'local-article', articleCategoryId: null, articleTags: [], cover: null, updatedAt: '2026-11-04T00:00:00.000Z' };
	const raw = writeArticleDraft('article-owner', key, draft);
	const entry: StoredArticleDraft = { key, raw, draft };
	mocks.listDrafts.mockReturnValue([entry]);
	await openDrafts(view);
	const confirming = deferred<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirming.promise);
	await fireEvent.click(view.getByRole('button', { name: '本地稿 delete local' }));
	await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
	if (change === 'leave') await leaveAndReturn(pageActive);
	else localStorage.setItem(key, `${raw} `);
	confirming.resolve({ canceled: false });
	await flushPromises();
	expect(localStorage.getItem(key)).toBe(change === 'leave' ? raw : `${raw} `);
	if (change === 'changed') expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._article.draftChanged, 'error');
});

async function mountCategories(section: 'categories' | 'tags', pageActive = ref(true)) {
	const view = render({ render: () => h('div', [h(Suspense, null, { default: () => h(ArticleCategories, { section }) })]) }, {
		global: { stubs: pageStubs, provide: { [DI.pageActive]: pageActive } },
	});
	await waitFor(() => expect(view.getByRole('button', { name: section === 'tags' ? i18n.ts._article.addTag : i18n.ts._article.addCategory })).toBeTruthy());
	return view;
}

test('分类删除确认在离开再返回后不修改本地分类，也不发送保存', async () => {
	const pageActive = ref(true);
	const view = await mountCategories('categories', pageActive);
	const confirming = deferred<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirming.promise);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.remove }));
	await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
	await leaveAndReturn(pageActive);
	confirming.resolve({ canceled: false });
	await flushPromises();
	expect(view.getByRole('button', { name: '分类一' })).toBeTruthy();
	expect((view.getByRole('button', { name: i18n.ts.save }) as HTMLButtonElement).disabled).toBe(true);
	expect(mocks.api.mock.calls.some(([endpoint]) => endpoint === 'admin/update-meta')).toBe(false);
});

test('分类保存提交原名称和顺序快照，成功后下一次保存使用已提交的新基线', async () => {
	mocks.meta.articleCategories = [{ id: 'category-one', name: ' 历史分类 ' }, { id: 'category-two', name: '分类二' }];
	const original = structuredClone(mocks.meta.articleCategories);
	const view = await mountCategories('categories');
	await fireEvent.click(view.getAllByRole('button', { name: i18n.ts._article.moveCategoryDown })[0]);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.save }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts.saved, 'success'));
	const submitted = [{ id: 'category-two', name: '分类二' }, { id: 'category-one', name: '历史分类' }];
	let writes = mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta');
	expect(writes[0]).toEqual(['admin/update-meta', { articleCategories: submitted, expectedArticleCategories: original }]);
	expect(mocks.instance.articleCategories).toEqual(submitted);
	await waitFor(() => expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', true));
	await fireEvent.click(view.getAllByRole('button', { name: i18n.ts._article.moveCategoryDown })[0]);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.save }));
	await waitFor(() => expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta')).toHaveLength(2));
	await waitFor(() => expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', true));
	writes = mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta');
	expect(writes[1][1]).toEqual({ articleCategories: [{ id: 'category-one', name: '历史分类' }, { id: 'category-two', name: '分类二' }], expectedArticleCategories: submitted });
});

async function conflictCategories(pageActive = ref(true)) {
	const original = structuredClone(mocks.meta.articleCategories);
	const view = await mountCategories('categories', pageActive);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.remove }));
	await waitFor(() => expect(view.queryByRole('button', { name: '分类一' })).toBeNull());
	mocks.api.mockImplementation(async (endpoint: string) => {
		if (endpoint === 'admin/update-meta') throw Object.assign(new Error('Category conflict'), { code: 'ARTICLE_CATEGORIES_CONFLICT' });
		return structuredClone(mocks.meta);
	});
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.save }));
	await waitFor(() => expect(view.getByRole('alert')).toBeTruthy());
	return { view, original };
}

test('分类冲突保留删除草稿和原基线，不重新读取或显示成功，取消刷新继续保留编辑', async () => {
	const { view, original } = await conflictCategories();
	expect(mocks.toast).toHaveBeenCalledWith(i18n.ts.preferenceSyncConflictTitle, 'error');
	expect(mocks.toast).not.toHaveBeenCalledWith(i18n.ts.saved, 'success');
	expect(view.queryByRole('button', { name: '分类一' })).toBeNull();
	expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', false);
	expect(mocks.instance.articleCategories).toEqual(original);
	expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/meta')).toHaveLength(1);
	expect(mocks.fetchInstance).not.toHaveBeenCalled();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.save }));
	await waitFor(() => expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta')).toHaveLength(2));
	await waitFor(() => expect(view.getByRole('button', { name: i18n.ts.reload })).toHaveProperty('disabled', false));
	const writes = mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta');
	expect(writes[1][1]).toEqual({ articleCategories: [], expectedArticleCategories: original });
	mocks.confirm.mockResolvedValueOnce({ canceled: true });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reload }));
	expect(mocks.confirm).toHaveBeenLastCalledWith({ type: 'warning', text: i18n.ts.leaveConfirm, okText: i18n.ts.reload });
	expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/meta')).toHaveLength(1);
	expect(view.queryByRole('button', { name: '分类一' })).toBeNull();
	expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', false);
});

test('确认刷新分类后才放弃草稿并更新基线，后续保存带最新快照', async () => {
	const { view } = await conflictCategories();
	const current = [{ id: 'category-new', name: '新分类' }];
	mocks.meta.articleCategories = structuredClone(current);
	mocks.api.mockImplementation(async () => structuredClone(mocks.meta));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reload }));
	await waitFor(() => expect(view.getByRole('button', { name: '新分类' })).toBeTruthy());
	expect(view.queryByRole('alert')).toBeNull();
	expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', true);
	expect(mocks.instance.articleCategories).toEqual(current);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.remove }));
	await waitFor(() => expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', false));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.save }));
	await waitFor(() => expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta')).toHaveLength(2));
	await waitFor(() => expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', true));
	const writes = mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/update-meta');
	expect(writes[1][1]).toEqual({ articleCategories: [], expectedArticleCategories: current });
});

test.each(['confirmation', 'request'] as const)('分类刷新%s迟到且页面已离开再返回时仍保留当前草稿', async stage => {
	const pageActive = ref(true);
	const { view } = await conflictCategories(pageActive);
	const confirmation = deferred<{ canceled: boolean }>();
	const response = deferred<typeof mocks.meta>();
	if (stage === 'confirmation') mocks.confirm.mockReturnValueOnce(confirmation.promise);
	else mocks.api.mockImplementation(async () => response.promise);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reload }));
	if (stage === 'request') await waitFor(() => expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/meta')).toHaveLength(2));
	await leaveAndReturn(pageActive);
	if (stage === 'confirmation') confirmation.resolve({ canceled: false });
	else response.resolve({ articleCategories: [{ id: 'late-category', name: '迟到分类' }], articleTags: [] });
	await flushPromises();
	expect(view.queryByRole('button', { name: '分类一' })).toBeNull();
	expect(view.queryByRole('button', { name: '迟到分类' })).toBeNull();
	expect(view.getByRole('alert')).toBeTruthy();
	expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', false);
	expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/meta')).toHaveLength(stage === 'confirmation' ? 1 : 2);
});

test('分类刷新失败保留草稿和原基线，仍允许再次刷新', async () => {
	const { view, original } = await conflictCategories();
	mocks.api.mockRejectedValue(new TypeError('response lost'));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reload }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts.somethingHappened, 'error'));
	expect(view.queryByRole('button', { name: '分类一' })).toBeNull();
	expect(view.getByRole('alert')).toBeTruthy();
	expect(view.getByRole('button', { name: i18n.ts.reload })).toHaveProperty('disabled', false);
	expect(mocks.instance.articleCategories).toEqual(original);
	expect(view.getByRole('button', { name: i18n.ts.save })).toHaveProperty('disabled', false);
});

test.each(['create', 'update', 'delete'] as const)('标签%s的旧输入或确认在离开再返回后不发送修改', async action => {
	const pageActive = ref(true);
	const view = await mountCategories('tags', pageActive);
	const confirming = deferred<{ canceled: boolean; result: string }>();
	if (action === 'delete') mocks.confirm.mockReturnValueOnce(confirming.promise);
	else mocks.inputText.mockReturnValueOnce(confirming.promise);
	const button = action === 'create' ? i18n.ts._article.addTag : `${action === 'update' ? i18n.ts.edit : i18n.ts.remove} 旧标签`;
	await fireEvent.click(view.getByRole('button', { name: button }));
	await waitFor(() => expect(action === 'delete' ? mocks.confirm : mocks.inputText).toHaveBeenCalledOnce());
	await leaveAndReturn(pageActive);
	confirming.resolve({ canceled: false, result: '新标签' });
	await flushPromises();
	expect(mocks.api.mock.calls.some(([endpoint]) => endpoint === 'admin/article-tags/update')).toBe(false);
	expect(view.getByText('#旧标签')).toBeTruthy();
});

test('当前页面标签修改成功，仍使用单操作契约', async () => {
	const view = await mountCategories('tags');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._article.addTag }));
	await waitFor(() => expect(view.getByText('#新标签')).toBeTruthy());
	expect(mocks.api).toHaveBeenCalledWith('admin/article-tags/update', { action: 'create', name: '新标签', newName: undefined });
});

test.each(['success', 'error'] as const)('标签修改的迟到%s不回写或弹错，激活时重新读当前服务端列表', async outcome => {
	const pageActive = ref(true);
	const view = await mountCategories('tags', pageActive);
	const updating = deferred<string[]>();
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'admin/article-tags/update' ? updating.promise : structuredClone(mocks.meta));
	await fireEvent.click(view.getByRole('button', { name: `${i18n.ts.remove} 旧标签` }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('admin/article-tags/update', { action: 'delete', name: '旧标签', newName: undefined }));
	pageActive.value = false;
	await nextTick();
	if (outcome === 'success') updating.resolve(['迟到列表']);
	else updating.reject({ code: 'NO_SUCH_ARTICLE_TAG' });
	await flushPromises();
	expect(view.getByText('#旧标签')).toBeTruthy();
	expect(view.queryByText('#迟到列表')).toBeNull();
	expect(mocks.toast).not.toHaveBeenCalled();
	expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'admin/meta')).toHaveLength(1);
	mocks.meta.articleTags = ['服务端当前标签'];
	pageActive.value = true;
	await nextTick();
	await waitFor(() => expect(view.getByText('#服务端当前标签')).toBeTruthy());
});
