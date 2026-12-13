/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import type { MiUser, MiUserProfile } from '@/models/_.js';

function createFixture() {
	const user = {
		id: 'alice', username: 'alice', host: null, avatarDecorations: [], emojis: [],
		hideOnlineStatus: true, onlineStatusOverride: 'online', lastActiveDate: new Date(),
		customStatus: { icon: 'music', text: 'Music' },
		onlineStatusAutoReplies: { away: 'Private automatic reply', busy: null },
	} as unknown as MiUser;
	const profiles = {
		find: vi.fn().mockResolvedValue([]),
		findOne: vi.fn().mockResolvedValue(null),
		findBy: vi.fn().mockResolvedValue([]),
		findOneByOrFail: vi.fn(),
	};
	const meta = {};
	const getUserRoles = vi.fn().mockResolvedValue([]);
	const roleService = {
		isModerator: vi.fn().mockResolvedValue(false),
		isAdministrator: vi.fn().mockResolvedValue(false),
		getUserRoles,
		getUserRolesMany: vi.fn().mockImplementation(async (users: MiUser[]) => new Map(await Promise.all(users.map(async packedUser => [packedUser.id, await getUserRoles(packedUser.id)] as const)))),
		getUserPolicies: vi.fn().mockResolvedValue({}),
	};
	const service: UserEntityService = Object.setPrototypeOf({
		userProfilesRepository: profiles,
		config: { host: 'misskey.test', url: 'https://misskey.test' },
		meta,
		roleService,
		customEmojiService: { populateEmojis: vi.fn().mockResolvedValue({}) },
		announcementService: { getUnreadAnnouncements: vi.fn().mockResolvedValue([]) },
		noteEntityService: { packMany: vi.fn().mockResolvedValue([]) },
		idService: { parse: () => ({ date: new Date() }) },
		chatService: { hasUnreadMessages: vi.fn().mockResolvedValue(false) },
		getNotificationsInfo: vi.fn().mockResolvedValue(null),
		getHasUnreadAntenna: vi.fn().mockResolvedValue(false),
		getHasPendingReceivedFollowRequest: vi.fn().mockResolvedValue(false),
		isLocalUser: () => true,
	}, UserEntityService.prototype);
	const options = {
		userProfile: { loggedInDates: [] } as unknown as MiUserProfile,
		userMemos: new Map(), userRelations: new Map(), pinNotes: new Map(),
	};
	return { user, service, options, profiles, meta, roleService };
}

describe('note author professional profile packing', () => {
	test.each([
		{ company: '示例科技', jobTitle: '产品设计师' },
		{ company: '示例科技', jobTitle: null },
		{ company: null, jobTitle: '产品设计师' },
		{ company: null, jobTitle: null },
	])('includes only public professional fields when requested: %j', async professionalProfile => {
		const { user, service, profiles } = createFixture();
		profiles.findOne.mockResolvedValue({ ...professionalProfile, email: 'private@example.test' });
		const packed = await service.pack(user, null, { includeProfessionalProfile: true });
		expect(packed).toMatchObject({ ...professionalProfile, onlineStatus: null });
		expect(packed).not.toHaveProperty('email');
		expect(profiles.findOne).toHaveBeenCalledExactlyOnceWith({
			where: { userId: user.id }, select: { company: true, jobTitle: true },
		});
	});

	test('batches professional profiles once for repeated authors and does not retry missing profiles', async () => {
		const { user, service, profiles } = createFixture();
		profiles.find.mockResolvedValue([{ userId: user.id, company: '示例科技', jobTitle: null }]);
		const packed = await service.packMany([user, { ...user, id: 'bob' }, user], null, { includeProfessionalProfile: true });
		expect(packed.map(author => [author.company, author.jobTitle])).toEqual([
			['示例科技', null], [null, null], ['示例科技', null],
		]);
		expect(profiles.find).toHaveBeenCalledTimes(1);
		expect(profiles.find.mock.calls[0][0].select).toEqual({ userId: true, company: true, jobTitle: true });
		expect(profiles.find.mock.calls[0][0].where.userId.value).toEqual(['alice', 'bob']);
		expect(profiles.findOne).not.toHaveBeenCalled();
		expect(profiles.findOneByOrFail).not.toHaveBeenCalled();
	});

	test('reuses detailed profiles for professional fields without a second query', async () => {
		const { user, service, options, profiles } = createFixture();
		profiles.findBy.mockResolvedValue([{ ...options.userProfile, userId: user.id, company: '示例科技', jobTitle: '设计师' }]);
		const [packed] = await service.packMany([user], null, { schema: 'UserDetailed', includeProfessionalProfile: true });
		expect(packed).toMatchObject({ company: '示例科技', jobTitle: '设计师' });
		expect(profiles.findBy).toHaveBeenCalledTimes(1);
		expect(profiles.find).not.toHaveBeenCalled();
		expect(profiles.findOne).not.toHaveBeenCalled();
		expect(profiles.findOneByOrFail).not.toHaveBeenCalled();
	});

	test.each([undefined, { schema: 'UserLite' as const }])('keeps ordinary lightweight batches free of profile queries: %j', async options => {
		const { user, service, profiles } = createFixture();
		const [packed] = await service.packMany([user], null, options);
		expect(packed).not.toHaveProperty('company');
		expect(packed).not.toHaveProperty('jobTitle');
		for (const method of Object.values(profiles)) expect(method).not.toHaveBeenCalled();
	});

	test('does not query professional profiles for an empty author list', async () => {
		const { service, profiles } = createFixture();
		expect(await service.packMany([], null, { includeProfessionalProfile: true })).toEqual([]);
		for (const method of Object.values(profiles)) expect(method).not.toHaveBeenCalled();
	});
});

describe('user badge role packing', () => {
	const publicRole = {
		id: 'reader', name: '读者', color: null, description: '分享阅读心得',
		isPublic: true, iconUrl: null, displayOrder: 10,
		isAdministrator: false, isModerator: false,
	};
	const featuredRole = {
		id: 'creator', name: '原创作者', color: '#E39A38', description: '持续分享原创作品',
		isPublic: true, iconUrl: 'https://misskey.test/creator.png', displayOrder: 30,
		isAdministrator: false, isModerator: false,
	};
	const privateRole = {
		id: 'internal', name: '内部角色', color: '#406080', description: '仅供审核使用',
		isPublic: false, iconUrl: null, displayOrder: 20,
		isAdministrator: false, isModerator: false,
	};
	const assignedRoles = [publicRole, privateRole, featuredRole].map(role => ({ ...role, asBadge: true }));

	test.each([
		{ audience: 'guest', viewer: null, moderator: false },
		{ audience: 'ordinary viewer', viewer: { id: 'viewer' }, moderator: false },
		{ audience: 'moderator', viewer: { id: 'moderator' }, moderator: true },
	])('defaults to one public badge in display order for $audience', async ({ viewer, moderator }) => {
		const { user, service, roleService } = createFixture();
		roleService.isModerator.mockResolvedValue(moderator);
		roleService.getUserRoles.mockResolvedValue(assignedRoles);

		const packed = await service.pack(user, viewer);
		expect(packed.badgeRoles).toEqual([featuredRole]);
		expect(packed.selectedBadgeRoleId).toBe(featuredRole.id);
		expect(packed).not.toHaveProperty('badgeRoleSelectionMade');
		expect(roleService.getUserRoles).toHaveBeenCalledExactlyOnceWith(user.id, { user });
		if (viewer) {
			expect(roleService.isModerator).toHaveBeenCalledExactlyOnceWith(viewer);
		} else {
			expect(roleService.isModerator).not.toHaveBeenCalled();
		}
	});

	test('honors a lower-order selection while retaining all public roles in detailed profiles', async () => {
		const { user, service, roleService, options, profiles } = createFixture();
		Object.assign(user, { isBot: true });
		Object.assign(options.userProfile, { selectedBadgeRoleId: publicRole.id, badgeRoleSelectionMade: true });
		roleService.getUserRoles.mockResolvedValue([...assignedRoles, { ...publicRole, id: 'nonbadge', asBadge: false }]);

		const packed = await service.pack(user, null, { ...options, schema: 'UserDetailed', freshBadgeRoles: true });
		expect(packed.badgeRoles).toEqual([publicRole]);
		expect(packed.selectedBadgeRoleId).toBe(publicRole.id);
		expect(roleService.getUserRoles).toHaveBeenCalledExactlyOnceWith(user.id, { user, fresh: true });
		expect(packed.roles.map(role => role.id)).toEqual([featuredRole.id, publicRole.id, 'nonbadge']);
		expect(packed).not.toHaveProperty('badgeRoleSelectionMade');
		expect(profiles.findOne).not.toHaveBeenCalled();
	});

	test.each([
		{ reason: 'taken off', selectedBadgeRoleId: null },
		{ reason: 'private', selectedBadgeRoleId: privateRole.id },
		{ reason: 'deleted or no longer held', selectedBadgeRoleId: 'missing' },
		{ reason: 'not a badge', selectedBadgeRoleId: 'nonbadge' },
	])('does not replace an explicit selection that is $reason', async ({ selectedBadgeRoleId }) => {
		const { user, service, roleService, profiles } = createFixture();
		roleService.getUserRoles.mockResolvedValue([...assignedRoles, { ...publicRole, id: 'nonbadge', asBadge: false }]);
		profiles.findOne.mockResolvedValue({ selectedBadgeRoleId, badgeRoleSelectionMade: true });

		expect(await service.pack(user, { id: 'moderator' })).toMatchObject({ badgeRoles: [], selectedBadgeRoleId: null });
		expect(profiles.findOne).toHaveBeenCalledExactlyOnceWith({
			where: { userId: user.id }, select: { selectedBadgeRoleId: true, badgeRoleSelectionMade: true },
		});
	});

	test('batches fresh selections for repeated authors and never retries a missing profile', async () => {
		const { user, service, profiles, roleService } = createFixture();
		roleService.getUserRoles.mockResolvedValue(assignedRoles);
		profiles.find.mockResolvedValue([{ userId: user.id, selectedBadgeRoleId: null, badgeRoleSelectionMade: true, email: 'private@example.test' }]);
		const packed = await service.packMany([user, { ...user, id: 'bob' }, user]);
		expect(packed.map(author => author.selectedBadgeRoleId)).toEqual([null, featuredRole.id, null]);
		expect(packed.map(author => author.badgeRoles)).toEqual([[], [featuredRole], []]);
		expect(packed.every(author => !('email' in author) && !('badgeRoleSelectionMade' in author))).toBe(true);
		expect(roleService.getUserRolesMany).toHaveBeenCalledExactlyOnceWith([user, { ...user, id: 'bob' }]);
		expect(profiles.find).toHaveBeenCalledTimes(1);
		expect(profiles.find.mock.calls[0][0].where.userId.value).toEqual(['alice', 'bob']);
		expect(profiles.find.mock.calls[0][0].select).toEqual({ userId: true, selectedBadgeRoleId: true, badgeRoleSelectionMade: true });
		expect(profiles.findOne).not.toHaveBeenCalled();
		expect(profiles.findOneByOrFail).not.toHaveBeenCalled();
	});

	test.each([false, true])('respects the remote user badge setting (%s)', async enabled => {
		const { user, service, meta, roleService } = createFixture();
		user.host = 'remote.test';
		Object.assign(meta, { showRoleBadgesOfRemoteUsers: enabled });
		Object.assign(service, {
			federatedInstanceService: { federatedInstanceCache: { fetch: vi.fn().mockResolvedValue(null) } },
		});
		roleService.getUserRoles.mockResolvedValue(assignedRoles);

		const packed = await service.pack(user);
		if (enabled) {
			expect(packed.badgeRoles).toEqual([featuredRole]);
			expect(packed.selectedBadgeRoleId).toBe(featuredRole.id);
			expect(roleService.getUserRoles).toHaveBeenCalledExactlyOnceWith(user.id, { user });
		} else {
			expect(packed).toMatchObject({ badgeRoles: [], selectedBadgeRoleId: null });
			expect(roleService.getUserRoles).not.toHaveBeenCalled();
		}
	});
});

describe('user presence packing', () => {
	test.each([null, { id: 'viewer' }, { id: 'alice' }])('exposes company and job title in detailed profiles independently of hidden online presence (viewer: %j)', async viewer => {
		const { user, service, options } = createFixture();
		Object.assign(options.userProfile, { company: '示例科技', jobTitle: '产品设计师' });
		const packed = await service.pack(user, viewer, { ...options, schema: 'UserDetailed' });
		expect(packed).toMatchObject({ company: '示例科技', jobTitle: '产品设计师', onlineStatus: null });
		const lite = await service.pack(user, viewer);
		expect(lite).not.toHaveProperty('company');
		expect(lite).not.toHaveProperty('jobTitle');
	});

	test('returns null for optional professional profile fields in existing accounts', async () => {
		const { user, service, options } = createFixture();
		expect(await service.pack(user, user, { ...options, schema: 'MeDetailed' })).toMatchObject({ company: null, jobTitle: null });
	});

	test.each([null, { id: 'viewer' }, { id: 'alice' }])('keeps hidden UserLite data safe for shared streams (viewer: %j)', async viewer => {
		const { user, service } = createFixture();
		const packed = await service.pack(user, viewer);
		expect(packed).toMatchObject({ onlineStatus: null, customStatus: null });
		expect(packed).not.toHaveProperty('hideOnlineStatus');
		expect(packed).not.toHaveProperty('onlineStatusOverride');
		expect(packed).not.toHaveProperty('onlineStatusAutoReplies');
		expect(packed).not.toHaveProperty('lastActiveDate');
	});

	test.each([null, { id: 'viewer' }, { id: 'alice' }])('exposes only unknown presence for invisible users in shared payloads (viewer: %j)', async viewer => {
		const { user, service } = createFixture();
		user.hideOnlineStatus = false;
		user.onlineStatusOverride = 'invisible';
		const packed = await service.pack(user, viewer);
		expect(packed).toMatchObject({ onlineStatus: 'unknown', customStatus: null });
		expect(packed).not.toHaveProperty('onlineStatusOverride');
		expect(packed).not.toHaveProperty('hideOnlineStatus');
	});

	test('omits legacy custom status on lightweight users', async () => {
		const { user, service } = createFixture();
		user.hideOnlineStatus = false;
		expect(await service.pack(user)).toMatchObject({ onlineStatus: 'online', customStatus: null });
	});

	test('omits saved custom status while preserving standard status and automatic replies in self responses', async () => {
		const { user, service, options } = createFixture();
		expect(await service.pack(user, user, { ...options, schema: 'MeDetailed' })).toMatchObject({
			onlineStatus: null, hideOnlineStatus: true, onlineStatusOverride: 'online', customStatus: null,
			onlineStatusAutoReplies: user.onlineStatusAutoReplies,
		});
	});

	test('conceals hidden presence in detailed responses to other users', async () => {
		const { user, service, options } = createFixture();
		const packed = await service.pack(user, { id: 'viewer' }, { ...options, schema: 'UserDetailed' });
		expect(packed).toMatchObject({ onlineStatus: null, customStatus: null });
		expect(packed).not.toHaveProperty('hideOnlineStatus');
		expect(packed).not.toHaveProperty('onlineStatusOverride');
		expect(packed).not.toHaveProperty('onlineStatusAutoReplies');
	});
});

describe('public staff identity packing', () => {
	const moderatorRole = {
		id: 'moderator', name: 'Community', color: '#888888', description: '',
		isPublic: false, asBadge: false, isAdministrator: false, isModerator: true,
		iconUrl: null, displayOrder: 0,
	};
	const administratorRole = { ...moderatorRole, id: 'administrator', isAdministrator: true, isModerator: false };

	test.each([
		{ roles: [], rootUserId: 'alice', expected: 'administrator' },
		{ roles: [moderatorRole], rootUserId: null, expected: 'moderator' },
		{ roles: [moderatorRole, administratorRole], rootUserId: null, expected: 'administrator' },
		{ roles: [], rootUserId: null, expected: null },
	])('uses full authority with root and administrator priority: %j', async ({ roles, rootUserId, expected }) => {
		const { user, service, roleService, meta } = createFixture();
		roleService.getUserRoles.mockResolvedValue(roles);
		Object.assign(meta, { rootUserId });
		const packed = await service.pack(user);
		expect(packed).toMatchObject({ staffRole: expected, badgeRoles: [] });
		expect(packed).not.toHaveProperty('roles');
		expect(packed).not.toHaveProperty('remarkName');
		expect(packed).not.toHaveProperty('memo');
	});

	test.each([
		{ isPublic: false, asBadge: true, removed: false },
		{ isPublic: true, asBadge: false, removed: false },
		{ isPublic: true, asBadge: true, removed: true },
	])('keeps staff identity independent of badge visibility and selection: %j', async ({ isPublic, asBadge, removed }) => {
		const { user, service, roleService, options } = createFixture();
		roleService.getUserRoles.mockResolvedValue([{ ...moderatorRole, isPublic, asBadge }]);
		if (removed) Object.assign(options.userProfile, { badgeRoleSelectionMade: true, selectedBadgeRoleId: null });
		const packed = await service.pack(user, null, options);
		expect(packed).toMatchObject({ staffRole: 'moderator', badgeRoles: [], selectedBadgeRoleId: null });
	});

	test('shares fresh authority and displayed badge flags in the response', async () => {
		const { user, service, roleService, options } = createFixture();
		const role = { ...administratorRole, isPublic: true, asBadge: true };
		roleService.getUserRoles.mockResolvedValue([role]);
		const packed = await service.pack(user, null, { ...options, freshBadgeRoles: true });
		expect(packed).toMatchObject({ staffRole: 'administrator', badgeRoles: [{ id: role.id, isAdministrator: true, isModerator: false }] });
		expect(roleService.getUserRoles).toHaveBeenCalledExactlyOnceWith(user.id, { user, fresh: true });
	});

	test.each([false, true])('never identifies a remote role holder as local staff, even with badges enabled=%s', async enabled => {
		const { user, service, roleService, meta, options } = createFixture();
		user.host = 'remote.test';
		Object.assign(meta, { rootUserId: user.id, showRoleBadgesOfRemoteUsers: enabled });
		Object.assign(service, { federatedInstanceService: { federatedInstanceCache: { fetch: vi.fn().mockResolvedValue(null) } } });
		roleService.getUserRoles.mockResolvedValue([{ ...administratorRole, isPublic: true, asBadge: true }]);
		expect(await service.pack(user, null, options)).toMatchObject({ staffRole: null });
	});

	test('packs repeated authors with one batch resolution and consistent authority', async () => {
		const { user, service, roleService } = createFixture();
		const bob = { ...user, id: 'bob' };
		roleService.getUserRolesMany.mockResolvedValue(new Map([['alice', [moderatorRole]], ['bob', [administratorRole]]]));
		const packed = await service.packMany([user, bob, user]);
		expect(packed.map(author => author.staffRole)).toEqual(['moderator', 'administrator', 'moderator']);
		expect(roleService.getUserRolesMany).toHaveBeenCalledExactlyOnceWith([user, bob]);
		expect(roleService.getUserRoles).not.toHaveBeenCalled();
	});

	test('does not grant staff identity from a personal badge name or color', async () => {
		const { user, service, roleService, options } = createFixture();
		roleService.getUserRoles.mockResolvedValue([{ ...moderatorRole, isPublic: true, asBadge: true, isModerator: false, name: 'Administrator', color: '#ff0000' }]);
		expect(await service.pack(user, null, options)).toMatchObject({ staffRole: null, badgeRoles: [{ name: 'Administrator' }] });
	});
});
