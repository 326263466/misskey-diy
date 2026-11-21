/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import NotesSearch from '@/server/api/endpoints/notes/search.js';
import UsersSearch from '@/server/api/endpoints/users/search.js';
import ArticlesList from '@/server/api/endpoints/articles/list.js';
import RolesList from '@/server/api/endpoints/roles/list.js';
import { QueryService } from '@/core/QueryService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { NoteStreamingHidingService } from '@/server/api/stream/NoteStreamingHidingService.js';
import type { MiLocalUser } from '@/models/User.js';

const account = { id: 'account' } as MiLocalUser;

describe('guest and role search access', () => {
	function fixture(allowed = false, administrator = false) {
		const roles = { getUserPolicies: vi.fn().mockResolvedValue({ canSearchNotes: allowed, canSearchUsers: allowed }), isAdministrator: vi.fn().mockResolvedValue(administrator) };
		const searchNotes = { searchNote: vi.fn().mockResolvedValue([]) };
		const searchUsers = { search: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }) };
		const packer = { packMany: vi.fn().mockResolvedValue([]) };
		return {
			roles, searchNotes, searchUsers,
			notes: new NotesSearch(packer as never, searchNotes as never, roles as never, {} as never),
			users: new UsersSearch(packer as never, searchUsers as never, roles as never),
		};
	}

	test('rejects anonymous searches when the default policies disable search', async () => {
		const f = fixture(false, true);
		await expect(f.notes.exec({ query: 'public' }, null, null)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
		await expect(f.users.exec({ query: 'public' }, null, null)).rejects.toMatchObject({ code: 'ROLE_PERMISSION_DENIED', kind: 'permission' });
		expect(f.roles.getUserPolicies).toHaveBeenCalledWith(null);
		expect(f.roles.isAdministrator).not.toHaveBeenCalled();
		expect(f.searchNotes.searchNote).not.toHaveBeenCalled();
		expect(f.searchUsers.search).not.toHaveBeenCalled();
	});

	test('retains signed-in account policy denials', async () => {
		const f = fixture();
		await expect(f.notes.exec({ query: 'public' }, account, null)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
		await expect(f.users.exec({ query: 'public' }, account, null)).rejects.toMatchObject({ code: 'ROLE_PERMISSION_DENIED', kind: 'permission' });
		expect(f.searchNotes.searchNote).not.toHaveBeenCalled();
		expect(f.searchUsers.search).not.toHaveBeenCalled();
	});

	test('retains the administrator exception for user search', async () => {
		const f = fixture(false, true);
		await f.users.exec({ query: 'public' }, account, null);
		expect(f.searchUsers.search).toHaveBeenCalledOnce();
	});

	test.each([null, account])('allows searches when the viewer policies enable search (%s)', async viewer => {
		const f = fixture(true);
		await f.notes.exec({ query: 'public' }, viewer, null);
		await f.users.exec({ query: 'public' }, viewer, null);
		expect(f.roles.getUserPolicies).toHaveBeenCalledWith(viewer?.id ?? null);
		expect(f.searchNotes.searchNote).toHaveBeenCalledWith('public', viewer, expect.any(Object), expect.any(Object));
		expect(f.searchUsers.search).toHaveBeenCalledWith('public', viewer?.id ?? null, expect.any(Object));
	});
});

describe('public role listing access', () => {
	test('includes public roles without exploration, excludes private roles, and forwards the viewer to packing', async () => {
		const roles = [
			{ id: 'explorable', isPublic: true, isExplorable: true },
			{ id: 'badge-only', isPublic: true, isExplorable: false },
			{ id: 'private', isPublic: false, isExplorable: true },
		];
		const repository = {
			findBy: vi.fn(async (where: { isPublic?: boolean; isExplorable?: boolean }) => roles.filter(role =>
				(where.isPublic == null || role.isPublic === where.isPublic) &&
				(where.isExplorable == null || role.isExplorable === where.isExplorable))),
		};
		const packer = { packMany: vi.fn(async (rows: typeof roles) => rows.map(({ id }) => ({ id }))) };
		const endpoint = new RolesList(repository as never, packer as never);

		await expect(endpoint.exec({}, account, null)).resolves.toEqual([{ id: 'explorable' }, { id: 'badge-only' }]);
		expect(repository.findBy).toHaveBeenCalledExactlyOnceWith({ isPublic: true });
		expect(packer.packMany).toHaveBeenCalledExactlyOnceWith(roles.slice(0, 2), account);
	});
});

describe('article search access', () => {
	function fixture(allowed = false) {
		const roles = { getUserPolicies: vi.fn().mockResolvedValue({ canSearchArticles: allowed }) };
		const query = { innerJoin: vi.fn().mockReturnThis(), andWhere: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), getMany: vi.fn().mockResolvedValue([]) };
		const pages = { createQueryBuilder: vi.fn().mockReturnValue(query) };
		const packer = { packMany: vi.fn().mockResolvedValue([]) };
		const queries = { makePaginationQuery: vi.fn(), generateUgcVisibilityQueryForVisitor: vi.fn() };
		const search = { search: vi.fn().mockResolvedValue([]) };
		const engagement = { getSignals: vi.fn().mockResolvedValue({ seenIds: new Set(), readIds: new Set() }), getRecentReads: vi.fn().mockResolvedValue([]) };
		return {
			roles, pages, search,
			articles: new ArticlesList(pages as never, {} as never, {} as never, packer as never, queries as never, {} as never, roles as never, search as never, engagement as never, {} as never, {} as never),
		};
	}

	test.each([null, account])('rejects article search before querying when the viewer policy disables it (%s)', async viewer => {
		const f = fixture();
		await expect(f.articles.exec({ query: 'public' }, viewer, null)).rejects.toMatchObject({ code: 'ROLE_PERMISSION_DENIED', kind: 'permission' });
		expect(f.roles.getUserPolicies).toHaveBeenCalledWith(viewer?.id ?? null);
		expect(f.pages.createQueryBuilder).not.toHaveBeenCalled();
		expect(f.search.search).not.toHaveBeenCalled();
	});

	test('allows anonymous article search when the default policy enables it', async () => {
		const f = fixture(true);
		await expect(f.articles.exec({ query: 'public' }, null, null)).resolves.toEqual([]);
		expect(f.roles.getUserPolicies).toHaveBeenCalledWith(null);
		expect(f.search.search).toHaveBeenCalledOnce();
	});

	test('keeps listing articles without a query available when search is disabled', async () => {
		const f = fixture();
		await expect(f.articles.exec({}, null, null)).resolves.toEqual([]);
		expect(f.roles.getUserPolicies).not.toHaveBeenCalled();
		expect(f.pages.createQueryBuilder).toHaveBeenCalledOnce();
	});
});

describe('public guest visibility', () => {
	test.each([false, true])('applies loginRequired=%s to queries and streamed notes while retaining private restrictions', async loginRequired => {
		const settings = { loginRequired };
		const queryService = Object.create(QueryService.prototype) as QueryService;
		Object.defineProperty(queryService, 'meta', { value: settings });
		const query = { alias: 'note', andWhere: vi.fn() };
		queryService.generateUgcVisibilityQueryForVisitor(query as never);
		if (loginRequired) expect(query.andWhere).toHaveBeenCalledWith('1=0');
		else expect(query.andWhere).not.toHaveBeenCalled();
		const notes = Object.create(NoteEntityService.prototype) as NoteEntityService;
		Object.defineProperty(notes, 'meta', { value: settings });
		const stream = new NoteStreamingHidingService(settings as never, notes);
		for (const host of [null, 'remote.test']) {
			for (const visibility of ['public', 'home', 'followers', 'specified'] as const) {
				const note = { id: 'note', text: 'content', userId: 'author', user: { host, requireSigninToViewContents: false }, visibility, createdAt: new Date().toISOString(), visibleUserIds: [], reply: null, renote: null };
				const hidden = loginRequired || visibility === 'followers' || visibility === 'specified';
				expect(await notes.shouldHideNote(note as never, null)).toBe(hidden);
				const result = await stream.filter(note as never, null);
				const notDelivered = loginRequired;
				if (notDelivered) expect(result).toBeNull();
				else expect(result?.text).toBe(hidden ? null : 'content');
				note.user.requireSigninToViewContents = true;
				expect(await notes.shouldHideNote(note as never, null)).toBe(true);
				const requiresSignin = await stream.filter(note as never, null);
				if (notDelivered) expect(requiresSignin).toBeNull();
				else expect(requiresSignin?.text).toBeNull();
			}
		}
	});
});
