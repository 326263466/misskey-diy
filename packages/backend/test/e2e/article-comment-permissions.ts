/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeAll, describe, expect, test } from 'vitest';
import { IdService } from '@/core/IdService.js';
import { loadConfig } from '@/config.js';
import { MiFollowing } from '@/models/Following.js';
import { api, castAsError, initTestDb, randomString, signup } from '../utils.js';

describe('article comment permissions', () => {
	let author: Awaited<ReturnType<typeof signup>>;
	let reader: Awaited<ReturnType<typeof signup>>;
	const article = () => ({
		title: 'A discussion', name: randomString(), script: '', variables: [],
		content: [{ id: 'body', type: 'markdown', text: 'Article body' }],
	});

	beforeAll(async () => {
		author = await signup();
		reader = await signup();
	});

	test('enforces the author’s settings for comments and nested replies without hiding existing discussions', async () => {
		const published = await api('pages/create', article(), author);
		expect(published.status).toBe(200);
		const articleId = published.body.id;
		const show = async (viewer?: typeof reader) => (await api('articles/show', { articleId }, viewer)).body;
		const write = async (viewer: typeof reader, replyId?: string) => api('articles/comments/create', { articleId, text: 'Reply', replyId }, viewer);
		const denied = async (viewer: typeof reader, replyId?: string) => {
			const response = await write(viewer, replyId);
			expect(response.status).toBe(403);
			expect(castAsError(response.body).error.code).toBe('COMMENT_NOT_ALLOWED');
		};
		expect(await show()).toMatchObject({ canComment: false, article: { commentPolicy: 'everyone' } });
		expect((await show(reader)).canComment).toBe(true);
		const first = await write(reader);
		expect(first.status).toBe(200);

		const change = { pageId: articleId, commentPolicy: 'followers', commentMinFollowDays: 30 } as const;
		const unauthorized = await api('pages/update', change, reader);
		expect(castAsError(unauthorized.body).error.code).toBe('ACCESS_DENIED');
		expect((await api('pages/update', change, author)).status).toBe(204);
		expect((await api('pages/update', { pageId: articleId, title: 'Edited with an older client' }, author)).status).toBe(204);
		expect(await show(reader)).toMatchObject({ canComment: false, article: { commentPolicy: 'followers', commentMinFollowDays: 30 } });
		await denied(reader);
		expect((await api('following/create', { userId: author.id }, reader)).status).toBe(200);
		await denied(reader, first.body.id);
		expect((await show(author)).canComment).toBe(true);

		const db = await initTestDb(true);
		try {
			const oldId = new IdService(loadConfig()).gen(Date.now() - 31 * 86_400_000);
			await db.getRepository(MiFollowing).update({ followerId: reader.id, followeeId: author.id }, { id: oldId });
		} finally {
			await db.destroy();
		}
		expect((await show(reader)).canComment).toBe(true);
		const nested = await write(reader, first.body.id);
		expect(nested.status).toBe(200);
		expect((await api('following/delete', { userId: author.id }, reader)).status).toBe(200);
		expect((await api('following/create', { userId: author.id }, reader)).status).toBe(200);
		await denied(reader, first.body.id);

		expect((await api('pages/update', { pageId: articleId, commentPolicy: 'mutuals' }, author)).status).toBe(204);
		expect(await show(reader)).toMatchObject({ canComment: false, article: { commentMinFollowDays: 0 } });
		expect((await api('following/create', { userId: reader.id }, author)).status).toBe(200);
		expect((await show(reader)).canComment).toBe(true);
		expect((await write(reader, nested.body.id)).status).toBe(200);

		expect((await api('pages/update', { pageId: articleId, commentPolicy: 'closed' }, author)).status).toBe(204);
		await denied(author);
		await denied(reader, nested.body.id);
		expect(await show(author)).toMatchObject({ canComment: false, commentsCount: 3 });
		const history = await api('articles/comments', { articleId, sort: 'oldest' }, reader);
		expect(history.body.items.map(item => item.id)).toContain(nested.body.id);
	});

	test('restores draft permissions and preserves them across saves from older clients', async () => {
		const page = article();
		const published = await api('pages/create', { ...page, commentPolicy: 'followers', commentMinFollowDays: 30 }, author);
		expect(published.status).toBe(200);
		const draftId = randomString();
		const input = {
			draftId, title: page.title, summary: '', text: 'Draft body', name: page.name, articleId: published.body.id,
			articleCategoryId: null, articleTags: [], coverId: null,
		};
		// A legacy draft has no settings of its own; it must not override the linked article.
		const legacy = await api('articles/drafts/save', { ...input, expectedRevision: 0 }, author);
		expect(legacy.status).toBe(200);
		expect(legacy.body).not.toHaveProperty('commentPolicy');
		const revised = await api('articles/drafts/save', { ...input, expectedRevision: 1, commentMinFollowDays: 90 }, author);
		expect(revised.status).toBe(200);
		expect(revised.body).toMatchObject({ revision: 2, commentPolicy: 'followers', commentMinFollowDays: 90 });
		const legacyEdit = { ...input, expectedRevision: 2, text: 'Revised text' };
		for (let attempt = 0; attempt < 2; attempt++) {
			const result = await api('articles/drafts/save', legacyEdit, author);
			expect(result.status).toBe(200);
			expect(result.body).toMatchObject({ revision: 3, commentPolicy: 'followers', commentMinFollowDays: 90 });
		}
		const invalid = await api('articles/drafts/save', { ...input, expectedRevision: 3, commentPolicy: 'closed', commentMinFollowDays: 1 }, author);
		expect(castAsError(invalid.body).error.code).toBe('INVALID_COMMENT_SETTINGS');
		const restored = await api('articles/drafts/show', { draftId }, author);
		expect(restored.body).toMatchObject({ revision: 3, commentPolicy: 'followers', commentMinFollowDays: 90 });
		expect((await api('articles/show', { articleId: published.body.id }, reader)).body.article.commentMinFollowDays).toBe(30);
	});
});
