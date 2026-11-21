/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, beforeAll, afterEach, afterAll, vi, test, expect } from 'vitest';
import { In } from 'typeorm';
import { UserSearchService } from '@/core/UserSearchService.js';
import { SearchIndexService } from '@/core/SearchIndexService.js';
import { LoggerService } from '@/core/LoggerService.js';
import { BlockingsRepository, FollowingsRepository, MiUser, MutingsRepository, UserProfilesRepository, UsersRepository } from '@/models/_.js';
import { IdService } from '@/core/IdService.js';
import { GlobalModule } from '@/GlobalModule.js';
import { DI } from '@/di-symbols.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';

describe('UserSearchService', () => {
	let app: TestingModule;
	let service: UserSearchService;

	let usersRepository: UsersRepository;
	let followingsRepository: FollowingsRepository;
	let blockingsRepository: BlockingsRepository;
	let mutingsRepository: MutingsRepository;
	let idService: IdService;
	let userProfilesRepository: UserProfilesRepository;

	let root: MiUser;
	let alice: MiUser;
	let alyce: MiUser;
	let alycia: MiUser;
	let alysha: MiUser;
	let alyson: MiUser;
	let alyssa: MiUser;
	let bob: MiUser;
	let bobbi: MiUser;
	let bobbie: MiUser;
	let bobby: MiUser;

	async function createUser(data: Partial<MiUser> = {}) {
		const user = await usersRepository
			.insert({
				id: idService.gen(),
				...data,
			})
			.then(x => usersRepository.findOneByOrFail(x.identifiers[0]));

		await userProfilesRepository.insert({
			userId: user.id,
		});

		return user;
	}

	async function createFollowings(follower: MiUser, followees: MiUser[]) {
		for (const followee of followees) {
			await followingsRepository.insert({
				id: idService.gen(),
				followerId: follower.id,
				followeeId: followee.id,
			});
		}
	}

	async function createBlocking(blocker: MiUser, blockee: MiUser) {
		await blockingsRepository.insert({
			id: idService.gen(),
			blockerId: blocker.id,
			blockeeId: blockee.id,
		});
	}

	async function createMuting(muter: MiUser, mutee: MiUser, expiresAt: Date | null) {
		await mutingsRepository.insert({
			id: idService.gen(),
			muterId: muter.id,
			muteeId: mutee.id,
			expiresAt,
		});
	}

	async function setActive(users: MiUser[]) {
		for (const user of users) {
			await usersRepository.update(user.id, {
				updatedAt: new Date(),
			});
		}
	}

	async function setInactive(users: MiUser[]) {
		for (const user of users) {
			await usersRepository.update(user.id, {
				updatedAt: new Date(0),
			});
		}
	}

	async function setSuspended(users: MiUser[]) {
		for (const user of users) {
			await usersRepository.update(user.id, {
				isSuspended: true,
			});
		}
	}

	beforeAll(async () => {
		app = await Test
			.createTestingModule({
				imports: [
					GlobalModule,
				],
				providers: [
					UserSearchService,
					SearchIndexService,
					LoggerService,
					{
						provide: UserEntityService, useFactory: vi.fn(() => ({
							// とりあえずIDが返れば確認が出来るので
							packMany: (value: any) => value,
							validateLocalUsername: () => true,
						})),
					},
					IdService,
				],
			})
			.compile();

		await app.init();

		usersRepository = app.get(DI.usersRepository);
		userProfilesRepository = app.get(DI.userProfilesRepository);
		followingsRepository = app.get(DI.followingsRepository);
		blockingsRepository = app.get(DI.blockingsRepository);
		mutingsRepository = app.get(DI.mutingsRepository);

		service = app.get(UserSearchService);
		idService = app.get(IdService);
	});

	beforeEach(async () => {
		root = await createUser({ username: 'root', usernameLower: 'root' });
		alice = await createUser({ username: 'Alice', usernameLower: 'alice' });
		alyce = await createUser({ username: 'Alyce', usernameLower: 'alyce' });
		alycia = await createUser({ username: 'Alycia', usernameLower: 'alycia' });
		alysha = await createUser({ username: 'Alysha', usernameLower: 'alysha' });
		alyson = await createUser({ username: 'Alyson', usernameLower: 'alyson', host: 'example.com' });
		alyssa = await createUser({ username: 'Alyssa', usernameLower: 'alyssa', host: 'example.com' });
		bob = await createUser({ username: 'Bob', usernameLower: 'bob' });
		bobbi = await createUser({ username: 'Bobbi', usernameLower: 'bobbi' });
		bobbie = await createUser({ username: 'Bobbie', usernameLower: 'bobbie', host: 'example.com' });
		bobby = await createUser({ username: 'Bobby', usernameLower: 'bobby', host: 'example.com' });
	});

	afterEach(async () => {
		await usersRepository.createQueryBuilder().delete().execute();
	});

	afterAll(async () => {
		await app.close();
	});

	describe('searchByUsernameAndHost', () => {
		test.each(['123456', 'newuser'])('finds an unfollowed user with no update timestamp: %s', async (username) => {
			const user = await createUser({ username, usernameLower: username, updatedAt: null });

			const result = await service.searchByUsernameAndHost({ username }, { limit: 10 }, root);

			expect(result).toEqual([user.id]);
		});

		test.each([3, 4, 100])('preserves following and activity priority with null timestamps and limit %i', async (limit) => {
			await createFollowings(root, [alycia, alysha]);
			await setActive([alysha, alyce]);
			await setInactive([alyson]);

			const result = await service.searchByUsernameAndHost({ username: 'al' }, { limit }, root);

			expect(result).toEqual([alysha, alycia, alyce, alice, alyson, alyssa].slice(0, limit).map(user => user.id));
		});

		test('excludes suspended users with null timestamps from local search', async () => {
			await setSuspended([alice, alyce, alycia]);

			const result = await service.searchByUsernameAndHost({ username: 'al', host: '.' }, { limit: 100 }, root);

			expect(result).toEqual([alysha.id]);
		});

		test('フォロー中のアクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await createFollowings(root, [alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setActive([alice, alyce, alyssa, bob, bobbi, bobbie, bobby]);
			await setInactive([alycia, alysha, alyson]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			// alycia, alysha, alysonは非アクティブなので後ろに行く
			expect(result).toEqual([alice, alyce, alyssa, alycia, alysha, alyson].map(x => x.id));
		});

		test('フォロー中の非アクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await createFollowings(root, [alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setInactive([alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			// alice, alyceはフォローしていないので後ろに行く
			expect(result).toEqual([alycia, alysha, alyson, alyssa, alice, alyce].map(x => x.id));
		});

		test('フォローしていないアクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await setActive([alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setInactive([alice, alyce, alycia]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			// alice, alyce, alyciaは非アクティブなので後ろに行く
			expect(result).toEqual([alysha, alyson, alyssa, alice, alyce, alycia].map(x => x.id));
		});

		test('フォローしていない非アクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await setInactive([alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			expect(result).toEqual([alice, alyce, alycia, alysha, alyson, alyssa].map(x => x.id));
		});

		test('フォロー（アクティブ）、フォロー（非アクティブ）、非フォロー（アクティブ）、非フォロー（非アクティブ）混在時の優先順位度確認', async () => {
			await createFollowings(root, [alyson, alyssa, bob, bobbi, bobbie]);
			await setActive([root, alyssa, bob, bobbi, alyce, alycia]);
			await setInactive([alyson, alice, alysha, bobbie, bobby]);

			const result = await service.searchByUsernameAndHost(
				{ },
				{ limit: 100 },
				root,
			);

			// 見る用
			// const users = await usersRepository.findBy({ id: In(result) }).then(it => new Map(it.map(x => [x.id, x])));
			// console.log(result.map(x => users.get(x as any)).map(it => it?.username));

			// フォローしててアクティブなので先頭: alyssa, bob, bobbi
			// フォローしてて非アクティブなので次: alyson, bobbie
			// フォローしてないけどアクティブなので次: alyce, alycia, root(アルファベット順的にここになる)
			// フォローしてないし非アクティブなので最後: alice, alysha, bobby
			expect(result).toEqual([alyssa, bob, bobbi, alyson, bobbie, alyce, alycia, root, alice, alysha, bobby].map(x => x.id));
		});

		test('[非ログイン] アクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await setActive([alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setInactive([alice, alyce, alycia]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
			);

			// alice, alyce, alyciaは非アクティブなので後ろに行く
			expect(result).toEqual([alysha, alyson, alyssa, alice, alyce, alycia].map(x => x.id));
		});

		test('[非ログイン] 非アクティブユーザのうち、"al"から始まる人が全員ヒットする', async () => {
			await setInactive([alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
			);

			expect(result).toEqual([alice, alyce, alycia, alysha, alyson, alyssa].map(x => x.id));
		});

		test('フォロー中のアクティブユーザのうち、"al"から始まり"example.com"にいる人が全員ヒットする', async () => {
			await createFollowings(root, [alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setActive([alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al', host: 'exam' },
				{ limit: 100 },
				root,
			);

			expect(result).toEqual([alyson, alyssa].map(x => x.id));
		});

		test('サスペンド済みユーザは出ない', async () => {
			await setActive([alice, alyce, alycia, alysha, alyson, alyssa, bob, bobbi, bobbie, bobby]);
			await setSuspended([alice, alyce, alycia]);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			expect(result).toEqual([alysha, alyson, alyssa].map(x => x.id));
		});

		test('双方向のブロック相手はユーザ検索から除外する', async () => {
			await createBlocking(root, alyce);
			await createBlocking(alycia, root);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			expect(result).toEqual([alice, alysha, alyson, alyssa].map(x => x.id));
		});

		test('普通屏蔽不影响搜索，双向拉黑仍会被过滤（offset）', async () => {
			await createMuting(root, alyce, new Date(Date.now() + 60_000));
			await createMuting(root, alycia, new Date(Date.now() - 60_000));
			await createBlocking(root, alysha);
			await createBlocking(alyson, root);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100, offset: 0 },
				root,
			);

			expect(result).toEqual([alice, alyce, alycia, alyssa].map(x => x.id));
		});

		test('普通屏蔽不影响搜索，双向拉黑仍会被过滤（非 offset）', async () => {
			await createMuting(root, alyce, new Date(Date.now() + 60_000));
			await createMuting(root, alycia, new Date(Date.now() - 60_000));
			await createBlocking(root, alysha);
			await createBlocking(alyson, root);

			const result = await service.searchByUsernameAndHost(
				{ username: 'al' },
				{ limit: 100 },
				root,
			);

			expect(result).toEqual([alice, alyce, alycia, alyssa].map(x => x.id));
		});
	});

	describe('searchSuggestions', () => {
		test('普通屏蔽不影响建议，双向拉黑仍会在 offset 前过滤', async () => {
			await createMuting(root, alyce, new Date(Date.now() + 60_000));
			await createMuting(root, alycia, new Date(Date.now() - 60_000));
			await createBlocking(root, alysha);
			await createBlocking(alyson, root);

			const firstPage = await service.searchSuggestions('al', root.id, { limit: 100, offset: 0 });
			const secondPage = await service.searchSuggestions('al', root.id, { limit: 1, offset: 1 });

			expect(new Set(firstPage.items.map(user => user.id))).toEqual(new Set([alice, alyce, alycia, alyssa].map(x => x.id)));
			expect(secondPage.items.map(user => user.id)).toEqual(firstPage.items.slice(1, 2).map(user => user.id));
		});
	});

	describe('search', () => {
		test('普通屏蔽不影响搜索，双向拉黑仍按过滤后结果分页', async () => {
			await createMuting(root, alyce, new Date(Date.now() + 60_000));
			await createMuting(root, alycia, new Date(Date.now() - 60_000));
			await createBlocking(root, alysha);
			await createBlocking(alyson, root);

			const firstPage = await service.search('al', root.id, { page: 1, pageSize: 100, origin: 'combined' });
			const secondPage = await service.search('al', root.id, { page: 2, pageSize: 1, origin: 'combined' });

			expect(new Set(firstPage.items.map(user => user.id))).toEqual(new Set([alice, alyce, alycia, alyssa].map(x => x.id)));
			expect(secondPage.items.map(user => user.id)).toEqual(firstPage.items.slice(1, 2).map(user => user.id));
		});
	});
});
