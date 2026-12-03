/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { describe, beforeAll, afterAll, test, expect, vi } from 'vitest';
// node-fetch only supports it's own Blob yet
// https://github.com/node-fetch/node-fetch/pull/1664
import { Blob } from 'node-fetch';
import { api, castAsError, createAppToken, initTestDb, post, randomString, relativeFetch, role, signup, simpleGet, uploadFile } from '../utils.js';
import type * as misskey from 'misskey-js';
import { MiMeta, MiNote, MiUser, MiUserCheckin, MiUserProfile, MiWallet } from '@/models/_.js';
import { IdService } from '@/core/IdService.js';
import { checkinDate, previousCheckinDate } from '@/core/CheckinService.js';
import { loadConfig } from '@/config.js';

const waitForPushToTlOptions = { timeout: 3000, interval: 25 };

describe('Endpoints', () => {
	let alice: misskey.entities.SignupResponse;
	let bob: misskey.entities.SignupResponse;
	let carol: misskey.entities.SignupResponse;
	let dave: misskey.entities.SignupResponse;

	beforeAll(async () => {
		alice = await signup({ username: 'alice' });
		bob = await signup({ username: 'bob' });
		carol = await signup({ username: 'carol' });
		dave = await signup({ username: 'dave' });
		await api('admin/update-meta', { federation: 'all' }, alice as misskey.entities.SignupResponse);
	}, 1000 * 60 * 2);

	test('welcome background is configurable without restoring retired welcome options', async () => {
		for (const detail of [false, true]) {
			const response = await api('meta', { detail });
			expect(response.status).toBe(200);
			expect(response.body).not.toHaveProperty('clientOptions');
			expect(response.body).toHaveProperty('backgroundImageUrl');
		}
		const admin = await api('admin/meta', {}, alice);
		expect(admin.status).toBe(200);
		expect(admin.body).not.toHaveProperty('clientOptions');

		const retired = await api('admin/update-meta', { clientOptions: { entrancePageStyle: 'classic' } } as never, alice);
		expect(retired.status).toBe(400);
		expect(castAsError(retired.body).error.code).toBe('INVALID_PARAM');

		const db = await initTestDb(true);
		const repository = db.getRepository(MiMeta);
		const previous = await repository.findOneByOrFail({});
		try {
			const iconUrl = 'https://example.test/site-icon.png';
			const background = 'https://example.test/welcome.jpg';
			expect((await api('admin/update-meta', { backgroundImageUrl: background }, bob)).status).toBe(403);
			expect((await api('admin/update-meta', { iconUrl, backgroundImageUrl: ` ${background} ` }, alice)).status).toBe(204);
			expect((await repository.findOneByOrFail({ id: previous.id })).iconUrl).toBe(iconUrl);
			expect((await api('admin/meta', {}, alice)).body.backgroundImageUrl).toBe(background);
			for (const detail of [false, true]) {
				expect((await api('meta', { detail })).body.backgroundImageUrl).toBe(background);
			}
			expect((await api('admin/update-meta', { backgroundImageUrl: '' }, alice)).status).toBe(204);
			expect((await api('meta', {})).body.backgroundImageUrl).toBeNull();
		} finally {
			await api('admin/update-meta', { iconUrl: previous.iconUrl, backgroundImageUrl: previous.backgroundImageUrl }, alice);
			await db.destroy();
		}
	});

	test('welcome/timeline is unavailable and content still requires login', async () => {
		const db = await initTestDb(true);
		const previous = await db.getRepository(MiMeta).findOneByOrFail({});
		const note = new MiNote({ id: new IdService(loadConfig()).gen(), userId: bob.id, userHost: null, text: 'Private site HTTP sample', visibility: 'public' });
		await db.getRepository(MiNote).insert(note);
		try {
			expect((await api('admin/update-meta', { loginRequired: true }, alice)).status).toBe(204);
			const response = await relativeFetch('api/welcome/timeline');
			expect(response.status).toBe(404);
			expect(castAsError(await response.json()).error.code).toBe('UNKNOWN_API_ENDPOINT');
			const preview = await simpleGet('/url?url=https://e:xample.com');
			expect(preview.status).toBe(422);
			expect(preview.body.error.code).toBe('URL_PREVIEW_FAILED');
			for (const [endpoint, params] of [
				['notes/show', { noteId: note.id }],
				['notes/featured', {}],
				['notes/local-timeline', {}],
			] as const) {
				const denied = await api(endpoint, params);
				expect(denied.status).toBe(401);
				expect(castAsError(denied.body).error.code).toBe('LOGIN_REQUIRED');
			}
		} finally {
			await api('admin/update-meta', { loginRequired: previous.loginRequired }, alice);
			await db.destroy();
		}
	});

	test('i/content-counts returns only the signed-in author’s live articles and comments', async () => {
		expect((await api('i/content-counts', {})).status).toBe(401);
		const author = await signup();
		const other = await signup();
		const article = { title: 'Article', name: 'counted', script: '', variables: [], content: [{ id: 'body', type: 'markdown', text: 'Body' }] };
		const published = await api('pages/create', article, author);
		expect(published.status).toBe(200);
		expect((await api('pages/create', article, other)).status).toBe(200);
		expect((await api('pages/create', { ...article, name: 'custom', content: [{ id: 'body', type: 'text', text: 'Custom page' }] }, author)).status).toBe(200);
		const note = await post(other, { text: 'Topic' });
		const reply = await post(author, { replyId: note.id, text: 'Reply' });
		const comment = await api('articles/comments/create', { articleId: published.body.id, text: 'Comment' }, author);
		expect(comment.status).toBe(200);
		expect((await api('articles/comments/create', { articleId: published.body.id, text: 'Another author' }, other)).status).toBe(200);
		expect((await api('i/content-counts', {}, author)).body).toEqual({ articles: 1, comments: 2 });
		expect((await api('articles/comments/delete', { commentId: comment.body.id }, author)).status).toBe(200);
		expect((await api('notes/delete', { noteId: reply.id }, author)).status).toBe(204);
		expect((await api('i/content-counts', {}, author)).body).toEqual({ articles: 1, comments: 0 });
	});

	test.each(['global', 'personal'])('only administrative edits change the update time of a %s announcement', async kind => {
		const imageUrl = 'https://example.test/notice.png';
		const title = 'Notice';
		const created = await api('admin/announcements/create', { title, text: 'Body', imageUrl, userId: kind === 'personal' ? bob.id : null }, alice);
		expect(created.status).toBe(200);
		expect(created.body.updatedAt).toBeNull();
		const id = created.body.id;
		const show = async () => {
			const response = await api('announcements/show', { announcementId: id }, bob);
			expect(response.status).toBe(200);
			return response.body;
		};
		try {
			expect((await api('admin/announcements/update', { id }, alice)).status).toBe(204);
			expect((await api('admin/announcements/update', { id, title, autoArchiveAt: null }, alice)).status).toBe(204);
			expect(await show()).toMatchObject({ imageUrl, updatedAt: null, isRead: false });

			expect((await api('admin/announcements/update', { id, icon: 'warning' }, alice)).status).toBe(204);
			const edited = await show();
			expect(edited).toMatchObject({ icon: 'warning', imageUrl, updatedAt: expect.any(String) });
			expect((await api('admin/announcements/update', { id, icon: 'warning' }, alice)).status).toBe(204);
			for (let attempt = 0; attempt < 2; attempt++) {
				expect((await api('i/read-announcement', { announcementId: id }, bob)).status).toBe(204);
				expect(await show()).toMatchObject({ createdAt: created.body.createdAt, updatedAt: edited.updatedAt, isRead: true });
			}

			expect((await api('admin/announcements/update', { id, text: 'Revised body', imageUrl: null }, alice)).status).toBe(204);
			const revised = await show();
			expect(revised).toMatchObject({ text: 'Revised body', imageUrl: null });
			expect(Date.parse(revised.updatedAt!)).toBeGreaterThan(Date.parse(edited.updatedAt!));
		} finally {
			await api('admin/announcements/delete', { id }, alice);
		}
	});

	describe('check-in rewards', () => {
		test('requires authentication and write-account scope for signing in', async () => {
			expect((await api('i/checkin', {})).status).toBe(401);
			expect((await api('i/benefits/redeem', { code: 'a'.repeat(32) })).status).toBe(401);
			expect((await api('i/benefits/history', {})).status).toBe(401);
			expect((await api('i/checkin-makeup', { date: '2026-01-01' })).status).toBe(401);
			const token = await createAppToken(bob, ['read:account']);
			const response = await api('i/checkin', {}, { token });
			expect(response.status).toBe(403);
			expect(castAsError(response.body).error.code).toBe('PERMISSION_DENIED');
			const redemption = await api('i/benefits/redeem', { code: 'a'.repeat(32) }, { token });
			expect(castAsError(redemption.body).error.code).toBe('PERMISSION_DENIED');
		});

		test('persists one point per day and exposes the updated administrator balance', async () => {
			const first = await api('i/checkin', {}, bob);
			expect(first.status).toBe(200);
			expect(first.body).toMatchObject({ newlyCheckedIn: true, earnedPoints: 1, points: 1, totalDays: 1, makeupCards: 0, earnedMakeupCards: 0, makeupCardProgress: 1, makeupCardTarget: 7, makeupCardLimit: 3 });
			const repeated = await api('i/checkin', {}, bob);
			expect(repeated.body).toMatchObject({ newlyCheckedIn: false, earnedPoints: 0, todayPoints: 1, points: 1, totalDays: 1 });
			expect((await api('i/checkin-status', {}, bob)).body).toMatchObject({ checkedInToday: true, todayPoints: 1, points: 1, makeupDates: [] });
			expect((await api('admin/show-user', { userId: bob.id }, alice)).body).toMatchObject({ checkinPoints: 1, checkinMakeupCards: 0 });
		});

		test('restricts redemption code creation to administrators', async () => {
			const moderator = await role(alice, { isModerator: true });
			await api('admin/roles/assign', { roleId: moderator.id, userId: carol.id }, alice);
			for (const actor of [bob, carol]) {
				const result = await api('admin/benefits/codes/create', { name: 'Points', rewardType: 'points', amount: 1, maxRedemptions: 1 }, actor);
				expect(result.status).toBe(403);
				expect(castAsError(result.body).error.code).toBe('ROLE_PERMISSION_DENIED');
			}
		});

		test('validates rewards and redeems points only once through HTTP', async () => {
			for (const amount of [0, -1, 1.5, 1000001]) {
				const result = await api('admin/benefits/codes/create', { name: 'Points', rewardType: 'points', amount, maxRedemptions: 1 }, alice);
				expect(result.status).toBe(400);
			}
			const created = await api('admin/benefits/codes/create', { name: 'Points', rewardType: 'points', amount: 2, maxRedemptions: 1 }, alice);
			expect(created.status).toBe(200);
			const first = await api('i/benefits/redeem', { code: created.body.code }, bob);
			expect(first.status).toBe(200);
			expect(first.body).toMatchObject({ rewardType: 'points', amount: 2, newlyRedeemed: true });
			expect((await api('i/benefits/redeem', { code: created.body.code }, bob)).body).toMatchObject({ rewardType: 'points', amount: 0, newlyRedeemed: false });
			expect((await api('i/benefits/redeem', { code: created.body.code }, dave)).status).toBe(400);
		});

		test('makes up a missed day through HTTP and retries without charging twice', async () => {
			const db = await initTestDb(true);
			const oldUser = { id: new IdService(loadConfig()).gen(Date.now() - 4 * 86400000), token: randomString() };
			try {
				await db.getRepository(MiUser).insert({ ...oldUser, username: 'checkin-http', usernameLower: 'checkin-http' });
				await db.getRepository(MiUserProfile).insert({ userId: oldUser.id });
				await db.getRepository(MiWallet).insert({ userId: oldUser.id, balance: 0, reservedBalance: 0 });
			} finally {
				await db.destroy();
			}
			const date = previousCheckinDate(checkinDate(new Date()));
			const noCards = await api('i/checkin-makeup', { date }, oldUser);
			expect(noCards.status).toBe(400);
			expect(castAsError(noCards.body).error.code).toBe('NO_MAKEUP_CARDS');
			const cards = await api('admin/benefits/codes/create', { name: 'Makeup', rewardType: 'makeupCards', amount: 1, maxRedemptions: 1 }, alice);
			await api('i/benefits/redeem', { code: cards.body.code }, oldUser);
			const makeup = await api('i/checkin-makeup', { date }, oldUser);
			expect(makeup.status).toBe(200);
			expect(makeup.body).toMatchObject({ newlyCheckedIn: true, earnedPoints: 0, points: 0, makeupCards: 0, makeupDates: [date], month: date.slice(0, 7) });
			expect((await api('i/checkin-makeup', { date }, oldUser)).body).toMatchObject({ newlyCheckedIn: false, earnedPoints: 0, points: 0, makeupCards: 0 });
			const today = await api('i/checkin-makeup', { date: checkinDate(new Date()) }, oldUser);
			expect(castAsError(today.body).error.code).toBe('INVALID_CHECKIN_DATE');
		});

		test('protects administrator codes from anonymous, ordinary, moderator and unscoped token requests', async () => {
			const unscoped = { token: await createAppToken(alice, ['read:account']) };
			const moderator = await role(alice, { isModerator: true });
			await api('admin/roles/assign', { roleId: moderator.id, userId: carol.id }, alice);
			expect((await api('admin/benefits/codes/list', {})).status).toBe(401);
			for (const actor of [bob, carol]) {
				const response = await api('admin/benefits/codes/list', {}, actor);
				expect(response.status).toBe(403);
				expect(castAsError(response.body).error.code).toBe('ROLE_PERMISSION_DENIED');
			}
			expect(castAsError((await api('admin/benefits/codes/list', {}, unscoped)).body).error.code).toBe('PERMISSION_DENIED');
		});

		test('exposes private redemption history and administrator claim details through their own scopes', async () => {
			const code = await api('admin/benefits/codes/create', { name: 'Private name', rewardType: 'makeupCards', amount: 2, maxRedemptions: 1 }, alice);
			await api('i/benefits/redeem', { code: code.body.code }, bob);
			const actor = { token: await createAppToken(alice, ['read:admin:show-user']) };
			const claims = await api('admin/benefits/codes/claims', { codeId: code.body.id, pageSize: 1 }, actor);
			expect(claims.status).toBe(200);
			expect(claims.body).toMatchObject({ total: 1, page: 1, pageSize: 1, items: [{ userId: bob.id, user: { id: bob.id }, rewardType: 'makeupCards', amount: 2 }] });
			expect((await api('admin/benefits/codes/claims', { codeId: code.body.id, pageSize: 1, page: 2 }, actor)).body).toEqual(claims.body);
			const history = await api('i/benefits/history', {}, bob);
			expect(history.body).toMatchObject({ total: 2, page: 1, pageSize: 20, items: expect.arrayContaining([expect.objectContaining({ rewardType: 'makeupCards', amount: 2 }), expect.objectContaining({ rewardType: 'points', amount: 2 })]) });
			expect(history.body.items.every(entry => Object.keys(entry).sort().join(',') === 'amount,createdAt,id,rewardType')).toBe(true);
			expect((await api('i/benefits/history', {}, dave)).body).toEqual({ total: 0, items: [], page: 1, pageSize: 20 });
		});

		test('repairs a 30-day reward after makeup with an activity card through HTTP', async () => {
			const db = await initTestDb(true);
			const oldUser = { id: new IdService(loadConfig()).gen(Date.now() - 40 * 86400000), token: randomString() };
			const today = checkinDate(new Date());
			try {
				await db.getRepository(MiUser).insert({ ...oldUser, username: 'checkin-rewards', usernameLower: 'checkin-rewards' });
				await db.getRepository(MiUserProfile).insert({ userId: oldUser.id, checkinFirstRewardClaimed: true });
				await db.getRepository(MiWallet).insert({ userId: oldUser.id, balance: 59, reservedBalance: 0 });
				await db.getRepository(MiUserCheckin).insert(Array.from({ length: 29 }, (_, index) => ({
					userId: oldUser.id,
					date: new Date(new Date(`${today}T00:00:00Z`).getTime() - (30 - index) * 86400000).toISOString().slice(0, 10),
					createdAt: new Date(), totalDays: index + 1, consecutiveDays: index + 1, isMakeup: false,
				})));
			} finally {
				await db.destroy();
			}
			const signed = await api('i/checkin', {}, oldUser);
			expect(signed.status).toBe(200);
			expect(signed.body).toMatchObject({ earnedMakeupCards: 0, points: 60, makeupCards: 0, makeupCardProgress: 1 });
			const cards = await api('admin/benefits/codes/create', { name: 'Makeup reward', rewardType: 'makeupCards', amount: 1, maxRedemptions: 1 }, alice);
			expect((await api('i/benefits/redeem', { code: cards.body.code }, oldUser)).status).toBe(200);
			const makeup = await api('i/checkin-makeup', { date: previousCheckinDate(today) }, oldUser);
			expect(makeup.body).toMatchObject({ points: 60, makeupCards: 1, earnedMakeupCards: 1, consecutiveDays: 31, makeupCardProgress: 0 });
		});
	});

	describe('signup', () => {
		test('不正なユーザー名でアカウントが作成できない', async () => {
			const res = await api('signup', {
				username: 'test.',
				password: 'test',
			});
			assert.strictEqual(res.status, 400);
		});

		test('空のパスワードでアカウントが作成できない', async () => {
			const res = await api('signup', {
				username: 'test',
				password: '',
			});
			assert.strictEqual(res.status, 400);
		});

		test('正しくアカウントが作成できる', async () => {
			const me = {
				username: 'test1',
				password: 'test1',
			};

			const res = await api('signup', me);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.username, me.username);
		});

		test('同じユーザー名のアカウントは作成できない', async () => {
			const res = await api('signup', {
				username: 'test1',
				password: 'test1',
			});

			assert.strictEqual(res.status, 400);
		});
	});

	describe('signup-pending', () => {
		beforeAll(async () => {
			await api('admin/update-meta', {
				emailRequiredForSignup: true,
				enableActiveEmailValidation: false,
			}, alice);
		});

		afterAll(async () => {
			await api('admin/update-meta', {
				emailRequiredForSignup: false,
				enableActiveEmailValidation: true,
			}, alice);
		});

		test('codeが文字列でない本文では他人の仮登録からアカウントが作成されない', async () => {
			const pending = await api('signup', {
				username: 'signuppendingvictim',
				password: 'test',
				emailAddress: 'signuppendingvictim@example.com',
			});
			assert.strictEqual(pending.status, 204);

			const resEmpty = await relativeFetch('api/signup-pending', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({}),
			});
			assert.strictEqual(resEmpty.status, 400);

			const resNull = await relativeFetch('api/signup-pending', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ code: null }),
			});
			assert.strictEqual(resNull.status, 400);
		});
	});

	describe('signin-flow', () => {
		test('間違ったパスワードでサインインできない', async () => {
			const res = await api('signin-flow', {
				username: 'test1',
				password: 'bar',
			});

			assert.strictEqual(res.status, 403);
		});

		test('クエリをインジェクションできない', async () => {
			const res = await api('signin-flow', {
				username: 'test1',
				// @ts-expect-error password must be string
				password: {
					$gt: '',
				},
			});

			assert.strictEqual(res.status, 400);
		});

		test('正しい情報でサインインできる', async () => {
			const res = await api('signin-flow', {
				username: 'test1',
				password: 'test1',
			});

			assert.strictEqual(res.status, 200);
		});
	});

	describe('i/update', () => {
		test('アカウント設定を更新できる', async () => {
			const myName = '大室櫻子';
			const myLocation = '七森中';
			const myBirthday = '2000-09-07';

			const res = await api('i/update', {
				name: myName,
				location: myLocation,
				birthday: myBirthday,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.name, myName);
			assert.strictEqual(res.body.location, myLocation);
			assert.strictEqual(res.body.birthday, myBirthday);
		});

		test('名前を空白のみにした場合nullになる', async () => {
			const res = await api('i/update', {
				name: ' ',
			}, alice);
			assert.strictEqual(res.status, 200);
			assert.strictEqual(res.body.name, null);
		});

		test('名前の前後に空白（ホワイトスペース）を入れてもトリムされる', async () => {
			const res = await api('i/update', {
				// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Lexical_grammar#white_space
				name: ' あ い う \u0009\u000b\u000c\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u202f\u205f\u3000\ufeff',
			}, alice);
			assert.strictEqual(res.status, 200);
			assert.strictEqual(res.body.name, 'あ い う');
		});

		test('誕生日の設定を削除できる', async () => {
			await api('i/update', {
				birthday: '2000-09-07',
			}, alice);

			const res = await api('i/update', {
				birthday: null,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.birthday, null);
		});

		test('不正な誕生日の形式で怒られる', async () => {
			const res = await api('i/update', {
				birthday: '2000/09/07',
			}, alice);
			assert.strictEqual(res.status, 400);
		});
	});

	describe('users/show', () => {
		test('ユーザーが取得できる', async () => {
			const res = await api('users/show', {
				userId: alice.id,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual((res.body as unknown as { id: string }).id, alice.id);
		});

		test('ユーザーが存在しなかったら怒る', async () => {
			const res = await api('users/show', {
				userId: '000000000000000000000000',
			});
			assert.strictEqual(res.status, 404);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('users/show', {
				userId: 'kyoppie',
			});
			assert.strictEqual(res.status, 404);
		});
	});

	describe('notes/show', () => {
		test('投稿が取得できる', async () => {
			const myPost = await post(alice, {
				text: 'test',
			});

			const res = await api('notes/show', {
				noteId: myPost.id,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.id, myPost.id);
			assert.strictEqual(res.body.text, myPost.text);
		});

		test('投稿が存在しなかったら怒る', async () => {
			const res = await api('notes/show', {
				noteId: '000000000000000000000000',
			});
			assert.strictEqual(res.status, 400);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('notes/show', {
				noteId: 'kyoppie',
			});
			assert.strictEqual(res.status, 400);
		});
	});

	describe('notes/show-partial-bulk', () => {
		test('返信数とリノート数を取得できる', async () => {
			const target = await post(bob, { text: 'count target' });
			await post(alice, { text: 'reply', replyId: target.id });
			await post(carol, { renoteId: target.id });

			await vi.waitFor(async () => {
				const res = await api('notes/show-partial-bulk', {
					noteIds: [target.id],
				}, alice);

				assert.strictEqual(res.status, 200);
				const partial = res.body.find(note => note.id === target.id);
				assert.ok(partial);
				assert.strictEqual(partial.repliesCount, 1);
				assert.strictEqual(partial.renoteCount, 1);
			});
		});
	});

	describe('notes/reactions/create', () => {
		test('リアクションできる', async () => {
			const bobPost = await post(bob, { text: 'hi' });

			const res = await api('notes/reactions/create', {
				noteId: bobPost.id,
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 200);

			const resNote = await api('notes/show', {
				noteId: bobPost.id,
			}, alice);

			assert.strictEqual(resNote.status, 200);
			assert.strictEqual(resNote.body.reactions['🚀'], 1);
		});

		test('自分の投稿にもリアクションできる', async () => {
			const myPost = await post(alice, { text: 'hi' });

			const res = await api('notes/reactions/create', {
				noteId: myPost.id,
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 200);
		});

		test('添加不同表情会保留已有回应', async () => {
			const bobPost = await post(bob, { text: 'hi' });

			await api('notes/reactions/create', {
				noteId: bobPost.id,
				reaction: '🥰',
			}, alice);

			const res = await api('notes/reactions/create', {
				noteId: bobPost.id,
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 200);

			const resNote = await api('notes/show', {
				noteId: bobPost.id,
			}, alice);

			assert.strictEqual(resNote.status, 200);
			assert.deepStrictEqual(resNote.body.reactions, { '🥰': 1, '🚀': 1 });
			assert.deepStrictEqual(resNote.body.myReactions, ['🥰', '🚀']);
		});

		test('存在しない投稿にはリアクションできない', async () => {
			const res = await api('notes/reactions/create', {
				noteId: '000000000000000000000000',
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('リノート本体にリアクションできる', async () => {
			const bobNote = await post(bob, { text: 'hi' });
			const carolRenote = await post(carol, { renoteId: bobNote.id });

			const res = await api('notes/reactions/create', {
				noteId: carolRenote.id,
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 200);

			const renote = await api('notes/show', { noteId: carolRenote.id }, alice);
			assert.strictEqual(renote.status, 200);
			assert.deepStrictEqual(renote.body.reactions, { '🚀': 1 });
			assert.deepStrictEqual(renote.body.myReactions, ['🚀']);

			const original = await api('notes/show', { noteId: bobNote.id }, alice);
			assert.strictEqual(original.status, 200);
			assert.deepStrictEqual(original.body.reactions, {});
			assert.deepStrictEqual(original.body.myReactions, []);

			const userNotes = await api('users/notes', { userId: carol.id }, alice);
			assert.strictEqual(userNotes.status, 200);
			const packedRenote = userNotes.body.find(note => note.id === carolRenote.id);
			assert.ok(packedRenote);
			assert.strictEqual(packedRenote.userId, carol.id);
			assert.deepStrictEqual(packedRenote.reactions, { '🚀': 1 });
			assert.deepStrictEqual(packedRenote.myReactions, ['🚀']);
			assert.deepStrictEqual(packedRenote.renote?.myReactions, []);

			const undo = await api('notes/reactions/delete', { noteId: carolRenote.id, reaction: '🚀' }, alice);
			assert.strictEqual(undo.status, 204);
			const unreactedRenote = await api('notes/show', { noteId: carolRenote.id }, alice);
			assert.strictEqual(unreactedRenote.status, 200);
			assert.deepStrictEqual(unreactedRenote.body.reactions, {});
			assert.deepStrictEqual(unreactedRenote.body.myReactions, []);
		});

		test('引用にリアクションできる', async () => {
			const bobNote = await post(bob, { text: 'hi' });
			const bobRenote = await post(bob, { text: 'hi again', renoteId: bobNote.id });

			const res = await api('notes/reactions/create', {
				noteId: bobRenote.id,
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 200);
		});

		test('空文字列のリアクションは\u2764にフォールバックされる', async () => {
			const bobNote = await post(bob, { text: 'hi' });

			const res = await api('notes/reactions/create', {
				noteId: bobNote.id,
				reaction: '',
			}, alice);

			assert.strictEqual(res.status, 200);

			const reaction = await api('notes/reactions', {
				noteId: bobNote.id,
			});

			assert.strictEqual(reaction.body.items.length, 1);
			assert.strictEqual(reaction.body.items[0].type, '\u2764');
		});

		test('絵文字ではない文字列のリアクションは\u2764にフォールバックされる', async () => {
			const bobNote = await post(bob, { text: 'hi' });

			const res = await api('notes/reactions/create', {
				noteId: bobNote.id,
				reaction: 'Hello!',
			}, alice);

			assert.strictEqual(res.status, 200);

			const reaction = await api('notes/reactions', {
				noteId: bobNote.id,
			});

			assert.strictEqual(reaction.body.items.length, 1);
			assert.strictEqual(reaction.body.items[0].type, '\u2764');
		});

		test('空のパラメータで怒られる', async () => {
			// @ts-expect-error param must not be empty
			const res = await api('notes/reactions/create', {}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('notes/reactions/create', {
				noteId: 'kyoppie',
				reaction: '🚀',
			}, alice);

			assert.strictEqual(res.status, 400);
		});
	});

	describe('following/create', () => {
		test('フォローできる', async () => {
			const res = await api('following/create', {
				userId: alice.id,
			}, bob);

			assert.strictEqual(res.status, 200);

			const connection = await initTestDb(true);
			const Users = connection.getRepository(MiUser);
			const newBob = await Users.findOneByOrFail({ id: bob.id });
			assert.strictEqual(newBob.followersCount, 0);
			assert.strictEqual(newBob.followingCount, 1);
			const newAlice = await Users.findOneByOrFail({ id: alice.id });
			assert.strictEqual(newAlice.followersCount, 1);
			assert.strictEqual(newAlice.followingCount, 0);
			connection.destroy();
		});

		test('既にフォローしている場合は怒る', async () => {
			const res = await api('following/create', {
				userId: alice.id,
			}, bob);

			assert.strictEqual(res.status, 400);
		});

		test('存在しないユーザーはフォローできない', async () => {
			const res = await api('following/create', {
				userId: '000000000000000000000000',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('自分自身はフォローできない', async () => {
			const res = await api('following/create', {
				userId: alice.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('空のパラメータで怒られる', async () => {
			// @ts-expect-error params must not be empty
			const res = await api('following/create', {}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('following/create', {
				userId: 'foo',
			}, alice);

			assert.strictEqual(res.status, 400);
		});
	});

	describe('following/delete', () => {
		test('フォロー解除できる', async () => {
			await api('following/create', {
				userId: alice.id,
			}, bob);

			const res = await api('following/delete', {
				userId: alice.id,
			}, bob);

			assert.strictEqual(res.status, 200);

			const connection = await initTestDb(true);
			const Users = connection.getRepository(MiUser);
			const newBob = await Users.findOneByOrFail({ id: bob.id });
			assert.strictEqual(newBob.followersCount, 0);
			assert.strictEqual(newBob.followingCount, 0);
			const newAlice = await Users.findOneByOrFail({ id: alice.id });
			assert.strictEqual(newAlice.followersCount, 0);
			assert.strictEqual(newAlice.followingCount, 0);
			connection.destroy();
		});

		test('フォローしていない場合は怒る', async () => {
			const res = await api('following/delete', {
				userId: alice.id,
			}, bob);

			assert.strictEqual(res.status, 400);
		});

		test('存在しないユーザーはフォロー解除できない', async () => {
			const res = await api('following/delete', {
				userId: '000000000000000000000000',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('自分自身はフォロー解除できない', async () => {
			const res = await api('following/delete', {
				userId: alice.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('空のパラメータで怒られる', async () => {
			// @ts-expect-error params must not be empty
			const res = await api('following/delete', {}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('following/delete', {
				userId: 'kyoppie',
			}, alice);

			assert.strictEqual(res.status, 400);
		});
	});

	describe('circle admission', () => {
		test('legacy free circles are publicly readable and authenticated users can post', async () => {
			const created = await api('channels/create', { name: 'Open reading room' }, bob);
			expect(created.status).toBe(200);
			const channelId = created.body.id;
			expect((await api('channels/show', { channelId })).body).toMatchObject({ listingType: 'free', canRead: true, canPost: false });
			expect((await api('notes/create', { channelId, text: 'Open discussion' }, carol)).status).toBe(200);
		});

		test('exclusive access follows invitations, including reads, replies, moves and revocation', async () => {
			const created = await api('channels/create', { name: 'Invited reading room', listingType: 'exclusive' }, bob);
			expect(created.status).toBe(200);
			const channelId = created.body.id;
			const note = await post(bob, { channelId, text: 'Members discussion' });
			await api('channels/update', { channelId, pinnedNoteIds: [note.id] }, bob);
			expect((await api('channels/update', { channelId, name: 'Evening reading room' }, bob)).body.listingType).toBe('exclusive');
			await api('channels/follow', { channelId }, carol);
			for (const viewer of [undefined, carol]) {
				expect((await api('channels/show', { channelId }, viewer)).body).toMatchObject({ canRead: false, canPost: false, pinnedNotes: [], pinnedNoteIds: [] });
				expect((await api('channels/timeline', { channelId }, viewer)).body).toEqual([]);
				expect((await api('notes/show', { noteId: note.id }, viewer)).body).toMatchObject({ isHidden: true, text: null, files: [] });
				expect((await api('channels/recent-notes', { channelIds: [channelId] }, viewer)).body).toEqual([{ channelId, notes: [] }]);
			}
			expect((await api('channels/invite', { channelId, userId: dave.id }, carol)).status).toBe(403);
			expect((await api('notes/create', { channelId, text: 'Not a member' }, carol)).status).toBe(403);
			const outside = await post(carol, { text: 'Public post' });
			expect((await api('notes/update', { noteId: outside.id, channelId }, carol)).status).toBe(403);
			expect((await api('channels/invite', { channelId, userId: carol.id }, bob)).status).toBe(204);
			expect((await api('channels/show', { channelId }, carol)).body).toMatchObject({ canRead: true, canPost: true });
			expect((await api('notes/update', { noteId: outside.id, channelId }, carol)).body.localOnly).toBe(true);
			expect((await api('notes/show', { noteId: note.id }, carol)).body.text).toBe('Members discussion');
			expect((await api('notes/create', { replyId: note.id, text: 'Member reply' }, carol)).status).toBe(200);
			expect((await api('channels/invite', { channelId, userId: carol.id, revoke: true }, bob)).status).toBe(204);
			expect((await api('notes/show', { noteId: note.id }, carol)).body.text).toBeNull();
			expect((await api('notes/update', { noteId: outside.id, channelId: null }, carol)).status).toBe(403);
			expect(castAsError((await api('channels/update', { channelId, pinnedNoteIds: [] }, alice)).body).error.code).toBe('ACCESS_DENIED');
			expect((await api('notes/create', { replyId: note.id, text: 'After revocation' }, carol)).status).toBe(400);
		});

		test('one payment opens a paid circle, including concurrent purchase retries', async () => {
			expect((await api('channels/create', { name: 'Missing price', listingType: 'paid' }, bob)).status).toBe(400);
			const paid = await api('channels/create', { name: 'Paid reading room', listingType: 'paid', admissionPrice: 7 }, bob);
			expect(paid.status).toBe(200);
			const channelId = paid.body.id;
			expect(castAsError((await api('channels/update', { channelId, listingType: 'free' }, alice)).body).error.code).toBe('ACCESS_DENIED');
			expect(castAsError((await api('channels/update', { channelId, admissionPrice: 1 }, alice)).body).error.code).toBe('ACCESS_DENIED');
			const before = (await api('i/wallet', {}, bob)).body.balance;
			const buyer = await signup({ username: 'reading_member' });
			expect((await api('channels/purchase', { channelId, expectedPrice: 7 }, buyer)).status).toBe(400);
			expect((await api('i/wallet', {}, buyer)).body.balance).toBe(0);
			expect((await api('i/wallet', {}, bob)).body.balance).toBe(before);
			expect((await api('channels/show', { channelId }, buyer)).body.canRead).toBe(false);
			expect((await api('admin/wallet/adjust', { userId: buyer.id, amount: 20, requestId: crypto.randomUUID() }, alice)).status).toBe(200);
			expect((await api('channels/purchase', { channelId, expectedPrice: 6 }, buyer)).status).toBe(400);
			expect((await api('i/wallet', {}, buyer)).body.balance).toBe(20);
			expect((await api('i/wallet', {}, bob)).body.balance).toBe(before);
			const payments = await Promise.all([1, 2].map(() => api('channels/purchase', { channelId, expectedPrice: 7 }, buyer)));
			expect(payments.map(payment => payment.status)).toEqual([200, 200]);
			expect(payments.map(payment => payment.body)).toEqual(expect.arrayContaining([
				{ purchased: true, amount: 7, balance: 13 },
				{ purchased: false, amount: 0, balance: 13 },
			]));
			const retried = await api('channels/purchase', { channelId, expectedPrice: 7 }, buyer);
			expect(retried.body).toEqual({ purchased: false, amount: 0, balance: 13 });
			expect((await api('i/wallet', {}, buyer)).body.balance).toBe(13);
			expect((await api('i/wallet', {}, bob)).body.balance).toBe(before + 7);
			expect((await api('channels/show', { channelId }, buyer)).body).toMatchObject({ canRead: true, canPost: true, admissionPrice: 7 });
			expect((await api('notes/create', { channelId, text: 'Paid member post' }, buyer)).status).toBe(200);
			expect((await api('channels/update', { channelId, listingType: 'exclusive' }, bob)).status).toBe(200);
			expect((await api('channels/show', { channelId }, buyer)).body.canRead).toBe(false);
		});
	});

	describe('channels/search', () => {
		test('空白検索で一覧を取得できる', async () => {
			await api('channels/create', {
				name: 'aaa',
				description: 'bbb',
			}, bob);
			await api('channels/create', {
				name: 'ccc1',
				description: 'ddd1',
			}, bob);
			await api('channels/create', {
				name: 'ccc2',
				description: 'ddd2',
			}, bob);

			const res = await api('channels/search', {
				query: '',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 3);
		});
		test('名前のみの検索で名前を検索できる', async () => {
			const res = await api('channels/search', {
				query: 'aaa',
				type: 'nameOnly',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 1);
			assert.strictEqual(res.body.items[0].name, 'aaa');
		});
		test('名前のみの検索で名前を複数検索できる', async () => {
			const res = await api('channels/search', {
				query: 'ccc',
				type: 'nameOnly',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 2);
		});
		test('名前のみの検索で説明は検索できない', async () => {
			const res = await api('channels/search', {
				query: 'bbb',
				type: 'nameOnly',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 0);
		});
		test('名前と説明の検索で名前を検索できる', async () => {
			const res = await api('channels/search', {
				query: 'ccc1',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 1);
			assert.strictEqual(res.body.items[0].name, 'ccc1');
		});
		test('名前と説明での検索で説明を検索できる', async () => {
			const res = await api('channels/search', {
				query: 'ddd1',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 1);
			assert.strictEqual(res.body.items[0].name, 'ccc1');
		});
		test('名前と説明の検索で名前を複数検索できる', async () => {
			const res = await api('channels/search', {
				query: 'ccc',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 2);
		});
		test('名前と説明での検索で説明を複数検索できる', async () => {
			const res = await api('channels/search', {
				query: 'ddd',
			}, bob);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 2);
		});
	});

	describe('drive', () => {
		test('ドライブ情報を取得できる', async () => {
			const res = await api('drive', {}, alice);
			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			expect(res.body).toHaveProperty('usage', 0);
		});
	});

	describe('drive/files/create', () => {
		const assignRole = async (userId: string, policies: Record<string, unknown>) => {
			const createdRole = await role(alice, {}, policies);

			const assign = await api('admin/roles/assign', {
				userId,
				roleId: createdRole.id,
			}, alice);

			assert.strictEqual(assign.status, 204);

			return createdRole;
		};

		const cleanupRole = async (userId: string, roleId: string) => {
			await api('admin/roles/unassign', {
				userId,
				roleId,
			}, alice);

			await api('admin/roles/delete', {
				roleId,
			}, alice);
		};

		test('ファイルを作成できる', async () => {
			const res = await uploadFile(alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body!.name, '192.jpg');
		});

		test('ファイルに名前を付けられる', async () => {
			const res = await uploadFile(alice, { name: 'Belmond.jpg' });

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body!.name, 'Belmond.jpg');
		});

		test('rejects a missing upload folder even when the same file already exists', async () => {
			const existing = await uploadFile(alice);
			assert.strictEqual(existing.status, 200);
			for (const force of [true, false]) {
				const response = await uploadFile(alice, { folderId: '0000000000000000', force });
				assert.strictEqual(response.status, 400);
				assert.strictEqual(castAsError(response.body).error.id, 'b9adda75-abe9-4c6d-bf12-b5575833960d');
			}
		});

		test('ファイルに名前を付けられるが、拡張子は正しいものになる', async () => {
			const res = await uploadFile(alice, { name: 'Belmond.png' });

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body!.name, 'Belmond.png.jpg');
		});

		test('ファイル無しで怒られる', async () => {
			// @ts-expect-error params must not be empty
			const res = await api('drive/files/create', {}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('SVGファイルを作成できる', async () => {
			const res = await uploadFile(alice, { path: 'image.svg' });

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body!.name, 'image.svg');
			assert.strictEqual(res.body!.type, 'image/svg+xml');
		});

		for (const type of ['webp', 'avif']) {
			const mediaType = `image/${type}`;

			const getWebpublicType = async (user: misskey.entities.SignupResponse, fileId: string): Promise<string> => {
				// drive/files/create does not expose webpublicType directly, so get it by posting it
				const res = await post(user, {
					text: mediaType,
					fileIds: [fileId],
				});
				const apRes = await simpleGet(`notes/${res.id}`, 'application/activity+json');
				assert.strictEqual(apRes.status, 200);
				assert.ok(Array.isArray(apRes.body.attachment));
				return apRes.body.attachment[0].mediaType;
			};

			test(`透明な${type}ファイルを作成できる`, async () => {
				const path = `with-alpha.${type}`;
				const res = await uploadFile(alice, { path });

				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body!.name, path);
				assert.strictEqual(res.body!.type, mediaType);

				const webpublicType = await getWebpublicType(alice, res.body!.id);
				assert.strictEqual(webpublicType, 'image/webp');
			});

			test(`透明じゃない${type}ファイルを作成できる`, async () => {
				const path = `without-alpha.${type}`;
				const res = await uploadFile(alice, { path });
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body!.name, path);
				assert.strictEqual(res.body!.type, mediaType);

				const webpublicType = await getWebpublicType(alice, res.body!.id);
				assert.strictEqual(webpublicType, 'image/webp');
			});
		}

		test('uploadableFileTypes が */* なら任意のファイルをアップロードできる', async () => {
			const createdRole = await assignRole(bob.id, {
				uploadableFileTypes: {
					useDefault: false,
					priority: 1,
					value: ['*/*'],
				},
			});

			try {
				const res = await uploadFile(bob, {
					blob: new Blob([new Uint8Array(10)]),
				});

				assert.strictEqual(res.status, 200);
			} finally {
				await cleanupRole(bob.id, createdRole.id);
			}
		});

		test('uploadableFileTypes に含まれない MIME type は拒否される', async () => {
			const createdRole = await assignRole(bob.id, {
				uploadableFileTypes: {
					useDefault: false,
					priority: 1,
					value: ['image/png'],
				},
			});

			try {
				const res = await uploadFile(bob, { path: '192.jpg' });

				assert.strictEqual(res.status, 400);
				assert.ok(res.body);
				assert.strictEqual(castAsError(res.body).error.code, 'UNALLOWED_FILE_TYPE');
			} finally {
				await cleanupRole(bob.id, createdRole.id);
			}
		});

		test('maxFileSizeMb 制限付きロールでも制限内ならアップロードできる', async () => {
			const allowAllTypesRole = await assignRole(bob.id, {
				uploadableFileTypes: {
					useDefault: false,
					priority: 1,
					value: ['*/*'],
				},
			});
			const tinyAttachmentRole = await assignRole(bob.id, {
				maxFileSizeMb: {
					useDefault: false,
					priority: 1,
					value: 10 / 1024 / 1024, // 10バイト
				},
			});

			try {
				const res = await uploadFile(bob, {
					blob: new Blob([new Uint8Array(10)]),
				});

				assert.strictEqual(res.status, 200);
			} finally {
				await cleanupRole(bob.id, tinyAttachmentRole.id);
				await cleanupRole(bob.id, allowAllTypesRole.id);
			}
		});

		test('maxFileSizeMb 制限を超えると 413 になる', async () => {
			const allowAllTypesRole = await assignRole(bob.id, {
				uploadableFileTypes: {
					useDefault: false,
					priority: 1,
					value: ['*/*'],
				},
			});
			const tinyAttachmentRole = await assignRole(bob.id, {
				maxFileSizeMb: {
					useDefault: false,
					priority: 1,
					value: 10 / 1024 / 1024, // 10バイト
				},
			});

			try {
				const res = await uploadFile(bob, {
					blob: new Blob([new Uint8Array(11)]),
				});

				assert.strictEqual(res.status, 413);
				assert.ok(res.body);
				assert.strictEqual(castAsError(res.body).error.code, 'MAX_FILE_SIZE_EXCEEDED');
			} finally {
				await cleanupRole(bob.id, tinyAttachmentRole.id);
				await cleanupRole(bob.id, allowAllTypesRole.id);
			}
		});
	});

	describe('drive/files/update', () => {
		test('名前を更新できる', async () => {
			const file = (await uploadFile(alice)).body;
			const newName = 'いちごパスタ.png';

			const res = await api('drive/files/update', {
				fileId: file!.id,
				name: newName,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.name, newName);
		});

		test('他人のファイルは更新できない', async () => {
			const file = (await uploadFile(alice)).body;

			const res = await api('drive/files/update', {
				fileId: file!.id,
				name: 'いちごパスタ.png',
			}, bob);

			assert.strictEqual(res.status, 400);
		});

		test('親フォルダを更新できる', async () => {
			const file = (await uploadFile(alice)).body;
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			const res = await api('drive/files/update', {
				fileId: file!.id,
				folderId: folder.id,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.folderId, folder.id);
		});

		test('親フォルダを無しにできる', async () => {
			const file = (await uploadFile(alice)).body;

			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			await api('drive/files/update', {
				fileId: file!.id,
				folderId: folder.id,
			}, alice);

			const res = await api('drive/files/update', {
				fileId: file!.id,
				folderId: null,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.folderId, null);
		});

		test('他人のフォルダには入れられない', async () => {
			const file = (await uploadFile(alice)).body;
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, bob)).body;

			const res = await api('drive/files/update', {
				fileId: file!.id,
				folderId: folder.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('存在しないフォルダで怒られる', async () => {
			const file = (await uploadFile(alice)).body;

			const res = await api('drive/files/update', {
				fileId: file!.id,
				folderId: '000000000000000000000000',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('不正なフォルダIDで怒られる', async () => {
			const file = (await uploadFile(alice)).body;

			const res = await api('drive/files/update', {
				fileId: file!.id,
				folderId: 'foo',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('ファイルが存在しなかったら怒る', async () => {
			const res = await api('drive/files/update', {
				fileId: '000000000000000000000000',
				name: 'いちごパスタ.png',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('不正なファイル名で怒られる', async () => {
			const file = (await uploadFile(alice)).body;
			const newName = '';

			const res = await api('drive/files/update', {
				fileId: file!.id,
				name: newName,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('間違ったIDで怒られる', async () => {
			const res = await api('drive/files/update', {
				fileId: 'kyoppie',
				name: 'いちごパスタ.png',
			}, alice);

			assert.strictEqual(res.status, 400);
		});
	});

	describe('drive/folders/create', () => {
		test('フォルダを作成できる', async () => {
			const res = await api('drive/folders/create', {
				name: 'test',
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.name, 'test');
		});
	});

	describe('drive/folders/update', () => {
		test('名前を更新できる', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				name: 'new name',
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.name, 'new name');
		});

		test('他人のフォルダを更新できない', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, bob)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				name: 'new name',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('親フォルダを更新できる', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const parentFolder = (await api('drive/folders/create', {
				name: 'parent',
			}, alice)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: parentFolder.id,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.parentId, parentFolder.id);
		});

		test('親フォルダを無しに更新できる', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const parentFolder = (await api('drive/folders/create', {
				name: 'parent',
			}, alice)).body;
			await api('drive/folders/update', {
				folderId: folder.id,
				parentId: parentFolder.id,
			}, alice);

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: null,
			}, alice);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(typeof res.body === 'object' && !Array.isArray(res.body), true);
			assert.strictEqual(res.body.parentId, null);
		});

		test('他人のフォルダを親フォルダに設定できない', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const parentFolder = (await api('drive/folders/create', {
				name: 'parent',
			}, bob)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: parentFolder.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('フォルダが循環するような構造にできない', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const parentFolder = (await api('drive/folders/create', {
				name: 'parent',
			}, alice)).body;
			await api('drive/folders/update', {
				folderId: parentFolder.id,
				parentId: folder.id,
			}, alice);

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: parentFolder.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('フォルダが循環するような構造にできない(再帰的)', async () => {
			const folderA = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const folderB = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			const folderC = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;
			await api('drive/folders/update', {
				folderId: folderB.id,
				parentId: folderA.id,
			}, alice);
			await api('drive/folders/update', {
				folderId: folderC.id,
				parentId: folderB.id,
			}, alice);

			const res = await api('drive/folders/update', {
				folderId: folderA.id,
				parentId: folderC.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('フォルダが循環するような構造にできない(自身)', async () => {
			const folderA = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			const res = await api('drive/folders/update', {
				folderId: folderA.id,
				parentId: folderA.id,
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('存在しない親フォルダを設定できない', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: '000000000000000000000000',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('不正な親フォルダIDで怒られる', async () => {
			const folder = (await api('drive/folders/create', {
				name: 'test',
			}, alice)).body;

			const res = await api('drive/folders/update', {
				folderId: folder.id,
				parentId: 'foo',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('存在しないフォルダを更新できない', async () => {
			const res = await api('drive/folders/update', {
				folderId: '000000000000000000000000',
			}, alice);

			assert.strictEqual(res.status, 400);
		});

		test('不正なフォルダIDで怒られる', async () => {
			const res = await api('drive/folders/update', {
				folderId: 'foo',
			}, alice);

			assert.strictEqual(res.status, 400);
		});
	});

	describe('notes/replies', () => {
		test('hot comment sorting ranks the full visible set, breaks ties and locates the ranked page', async () => {
			const source = await post(alice, { text: 'Hot comment source' });
			const oldest = await post(bob, { replyId: source.id, text: 'Most popular' });
			const middle = await post(carol, { replyId: source.id, text: 'One like' });
			const newest = await post(bob, { replyId: source.id, text: 'One reacting user' });
			const hidden = await post(alice, { replyId: source.id, text: 'Hidden', visibility: 'specified', visibleUserIds: [bob.id] });
			for (const note of [oldest, middle, hidden]) expect((await api('notes/likes/create', { noteId: note.id }, bob)).status).toBe(200);
			expect((await api('notes/likes/create', { noteId: oldest.id }, carol)).status).toBe(200);
			expect((await api('notes/reactions/create', { noteId: newest.id, reaction: '👍' }, carol)).status).toBe(200);
			expect((await api('notes/reactions/create', { noteId: newest.id, reaction: '❤' }, carol)).status).toBe(200);
			const request = { noteId: source.id, sort: 'hot', pageSize: 2 } as const;
			const first = await api('notes/replies', request, dave);
			const second = await api('notes/replies', { ...request, page: 2 }, dave);
			expect(first.status).toBe(200);
			expect(first.body.total).toBe(3);
			expect(first.body.items.map(note => note.id)).toEqual([oldest.id, newest.id]);
			expect(second.body.items.map(note => note.id)).toEqual([middle.id]);
			const anchored = await api('notes/replies', { ...request, anchorId: middle.id }, dave);
			expect(anchored.body.page).toBe(2);
			expect(anchored.body.items.map(note => note.id)).toEqual([middle.id]);
			const latest = await api('notes/replies', { ...request, sort: 'newest', pageSize: 10 }, dave);
			expect(latest.body.items.map(note => note.id)).toEqual([newest.id, middle.id, oldest.id]);
			// 只屏蔽点赞者，评论作者仍可见；热度应与返回的可见赞数保持一致。
			const visibleSource = await post(bob, { text: 'Visible discussion' });
			const subOldest = await post(bob, { replyId: visibleSource.id, text: 'Liked by blocked reader' });
			const subNewest = await post(carol, { replyId: visibleSource.id, text: 'Visible tied reply' });
			expect((await api('notes/likes/create', { noteId: subOldest.id }, alice)).status).toBe(200);
			expect((await api('blocking/create', { userId: alice.id }, dave)).status).toBe(200);
			try {
				const filtered = await api('notes/replies', { noteId: visibleSource.id, sort: 'hot', pageSize: 10 }, dave);
				expect(filtered.body.items.map(note => note.id)).toEqual([subNewest.id, subOldest.id]);
				expect(filtered.body.items.map(note => note.likeCount)).toEqual([0, 0]);
			} finally {
				await api('blocking/delete', { userId: alice.id }, dave);
			}
			expect((await api('notes/delete', { noteId: oldest.id }, bob)).status).toBe(204);
			const afterDelete = await api('notes/replies', request, dave);
			expect(afterDelete.body.total).toBe(2);
			expect(afterDelete.body.items.map(note => note.id)).toEqual([newest.id, middle.id]);
		});

		test('自分に閲覧権限のない投稿は含まれない', async () => {
			const alicePost = await post(alice, {
				text: 'foo',
			});

			await post(bob, {
				replyId: alicePost.id,
				text: 'bar',
				visibility: 'specified',
				visibleUserIds: [alice.id],
			});

			const res = await api('notes/replies', {
				noteId: alicePost.id,
			}, carol);

			assert.strictEqual(res.status, 200);
			assert.strictEqual(Array.isArray(res.body.items), true);
			assert.strictEqual(res.body.items.length, 0);
			assert.strictEqual(res.body.total, 0);
		});
	});

	describe('articles/comments', () => {
		test('hot comment sorting uses likes for pagination and nested anchors without exposing blocked comments', async () => {
			const created = await api('pages/create', {
				title: 'Popular comments', name: randomString(), script: '', variables: [], content: [{ id: 'body', type: 'markdown', text: 'Body' }],
			}, alice);
			expect(created.status).toBe(200);
			const articleId = created.body.id;
			const oldest = (await api('articles/comments/create', { articleId, text: 'Most liked' }, bob)).body;
			const middle = (await api('articles/comments/create', { articleId, text: 'Older tied comment' }, carol)).body;
			const newest = (await api('articles/comments/create', { articleId, text: 'Newer tied comment' }, alice)).body;
			const child = (await api('articles/comments/create', { articleId, text: 'Nested anchor', replyId: middle.id }, carol)).body;
			for (const comment of [oldest, middle, newest]) expect((await api('articles/comments/like', { commentId: comment.id, liked: true }, dave)).status).toBe(200);
			expect((await api('articles/comments/like', { commentId: oldest.id, liked: true }, alice)).status).toBe(200);
			const request = { articleId, replyId: null, sort: 'hot', pageSize: 2 } as const;
			const first = await api('articles/comments', request, dave);
			const second = await api('articles/comments', { ...request, page: 2 }, dave);
			expect(first.status).toBe(200);
			expect(first.body.total).toBe(3);
			expect(first.body.commentsCount).toBe(4);
			expect(first.body.items.map(comment => comment.id)).toEqual([oldest.id, newest.id]);
			expect(second.body.items.map(comment => comment.id)).toEqual([middle.id]);
			const anchored = await api('articles/comments', { ...request, anchorId: child.id }, dave);
			expect(anchored.body).toMatchObject({ page: 2, anchorRootId: middle.id });
			expect(anchored.body.items.map(comment => comment.id)).toEqual([middle.id]);
			const latest = await api('articles/comments', { ...request, sort: 'newest', pageSize: 10 }, dave);
			expect(latest.body.items.map(comment => comment.id)).toEqual([newest.id, middle.id, oldest.id]);
			expect((await api('blocking/create', { userId: bob.id }, dave)).status).toBe(200);
			try {
				const filtered = await api('articles/comments', request, dave);
				expect(filtered.body.total).toBe(2);
				expect(filtered.body.items.map(comment => comment.id)).toEqual([newest.id, middle.id]);
			} finally {
				await api('blocking/delete', { userId: bob.id }, dave);
			}
			expect((await api('articles/comments/delete', { commentId: oldest.id }, bob)).status).toBe(200);
			const afterDelete = await api('articles/comments', request, dave);
			expect(afterDelete.body.total).toBe(2);
			expect(afterDelete.body.items.map(comment => comment.id)).toEqual([newest.id, middle.id]);
		});
	});

	describe('notes/timeline', () => {
		test('フォロワー限定投稿が含まれる', async () => {
			await api('following/create', {
				userId: carol.id,
			}, dave);

			const carolPost = await post(carol, {
				text: 'foo',
				visibility: 'followers',
			});

			await vi.waitFor(async () => {
				const res = await api('notes/timeline', {}, dave);

				assert.strictEqual(res.status, 200);
				assert.strictEqual(Array.isArray(res.body), true);
				assert.strictEqual(res.body.length, 1);
				assert.strictEqual(res.body[0].id, carolPost.id);
			}, waitForPushToTlOptions);
		});
	});

	describe('URL preview', () => {
		test('Error from summaly becomes HTTP 422', async () => {
			const res = await simpleGet('/url?url=https://e:xample.com');
			assert.strictEqual(res.status, 422);
			assert.strictEqual(res.body.error.code, 'URL_PREVIEW_FAILED');
		});
	});

	describe('パーソナルメモ機能のテスト', () => {
		test('他者に関するメモを更新できる', async () => {
			const memo = '10月まで低浮上とのこと。';

			const res1 = await api('users/update-memo', {
				memo,
				userId: bob.id,
			}, alice);

			const res2 = await api('users/show', {
				userId: bob.id,
			}, alice);
			assert.strictEqual(res1.status, 204);
			assert.strictEqual((res2.body as unknown as { memo: string })?.memo, memo);
		});

		test('自分に関するメモを更新できる', async () => {
			const memo = 'チケットを月末までに買う。';

			const res1 = await api('users/update-memo', {
				memo,
				userId: alice.id,
			}, alice);

			const res2 = await api('users/show', {
				userId: alice.id,
			}, alice);
			assert.strictEqual(res1.status, 204);
			assert.strictEqual((res2.body as unknown as { memo: string })?.memo, memo);
		});

		test('メモを削除できる', async () => {
			const memo = '10月まで低浮上とのこと。';

			await api('users/update-memo', {
				memo,
				userId: bob.id,
			}, alice);

			await api('users/update-memo', {
				memo: '',
				userId: bob.id,
			}, alice);

			const res = await api('users/show', {
				userId: bob.id,
			}, alice);

			// memoには常に文字列かnullが入っている(5cac151)
			assert.strictEqual((res.body as unknown as { memo: string | null }).memo, null);
		});

		test('メモは個人ごとに独立して保存される', async () => {
			const memoAliceToBob = '10月まで低浮上とのこと。';
			const memoCarolToBob = '例の件について今度問いただす。';

			await Promise.all([
				api('users/update-memo', {
					memo: memoAliceToBob,
					userId: bob.id,
				}, alice),
				api('users/update-memo', {
					memo: memoCarolToBob,
					userId: bob.id,
				}, carol),
			]);

			const [resAlice, resCarol] = await Promise.all([
				api('users/show', {
					userId: bob.id,
				}, alice),
				api('users/show', {
					userId: bob.id,
				}, carol),
			]);

			assert.strictEqual((resAlice.body as unknown as { memo: string }).memo, memoAliceToBob);
			assert.strictEqual((resCarol.body as unknown as { memo: string }).memo, memoCarolToBob);
		});
	});
});
