/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { describe, beforeAll, beforeEach, afterAll, test, vi } from 'vitest';
import { IdService } from '@/core/IdService.js';
import { QueryService } from '@/core/QueryService.js';
import { MiNote } from '@/models/Note.js';
import { MiChannel } from '@/models/Channel.js';
import { MiPage } from '@/models/Page.js';
import { MiUser } from '@/models/User.js';
import type { MiLocalUser } from '@/models/User.js';
import { MiBlocking } from '@/models/Blocking.js';
import { MiMuting } from '@/models/Muting.js';
import { DELETED_REPLY_THREAD_PREFIX } from '@/misc/is-reply.js';
import ArticlesStats from '@/server/api/endpoints/articles/stats.js';
import HashtagsStats from '@/server/api/endpoints/hashtags/stats.js';
import { UserToken, api, failedApiCall, initTestDb, post, signup } from '../utils.js';
import type { DataSource } from 'typeorm';
import type * as misskey from 'misskey-js';

const waitForPushToTlOptions = { timeout: 3000, interval: 25 };

describe('公共内容统计的数据库访问范围', () => {
	let db: DataSource;
	const ids = new IdService({ id: 'aidx' } as never);
	const settings = { loginRequired: false, blockedHosts: ['blocked.test'] };
	let queries: QueryService;
	const day = 24 * 60 * 60 * 1000;
	const now = Date.UTC(2025, 11, 5, 3, 30, 0);

	beforeAll(async () => {
		db = await initTestDb(true);
		queries = new QueryService(
			{} as never, {} as never, db.getRepository(MiBlocking) as never,
			{} as never, db.getRepository(MiMuting) as never, {} as never, settings as never, ids,
		);
	});
	afterAll(async () => { if (db?.isInitialized) await db.destroy(); });

	async function author(username: string, properties: Partial<MiUser> = {}): Promise<MiLocalUser> {
		const user = new MiUser({ id: ids.gen(now), username, usernameLower: username, host: null, ...properties });
		await db.getRepository(MiUser).insert(user);
		return user as MiLocalUser;
	}

	async function note(user: MiUser, tag: string, date: number, properties: Partial<MiNote> = {}): Promise<void> {
		await db.getRepository(MiNote).insert(new MiNote({
			id: ids.gen(date), userId: user.id, userHost: user.host, visibility: 'public', tags: [tag], text: 'content', ...properties,
		}));
	}

	test.each(['aid', 'aidx', 'meid', 'meidg', 'ulid', 'objectid'])('%s 的数据库时间解析与既有 parse 一致', async method => {
		const service = new IdService({ id: method } as never);
		for (const time of [now, now - day + 999]) {
			const id = service.gen(time);
			const [row] = await db.query<{ time: string }[]>(`SELECT ${service.getTimeFromIdSql('$1::text')} AS time`, [id]);
			assert.strictEqual(Number(row.time), service.parse(id).date.getTime());
		}
		const user = await author(`id_time_${method}`, { makeNotesHiddenBefore: -3600 });
		const tag = `id_time_${method}`;
		for (const time of [now - 3_600_001, now - 3_600_000, now - 3_599_000]) {
			await db.getRepository(MiNote).insert(new MiNote({ id: service.gen(time), userId: user.id, visibility: 'public', tags: [tag] }));
		}
		const methodQueries = new QueryService({} as never, {} as never, {} as never, {} as never, {} as never, {} as never, settings as never, service);
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
		try {
			const stats = new HashtagsStats(db.getRepository(MiNote) as never, methodQueries, service);
			assert.deepStrictEqual(await stats.exec({ tag }, null, null), { notesCount: 1, weekNotesCount: 1, todayNotesCount: 1 });
		} finally {
			clock.mockRestore();
		}
	});

	test('匿名文章统计排除要求登录的作者，登录后的拉黑和静音规则仍生效', async () => {
		const user = await author('article_stat_author');
		const viewer = await author('article_stat_viewer');
		const pages = db.getRepository(MiPage);
		for (const [name, content, visibility, articleViews] of [
			['public_article', [{ type: 'markdown', text: 'article' }], 'public', 37],
			['ordinary_page', [{ type: 'text', text: 'page' }], 'public', 100],
			['private_article', [{ type: 'markdown', text: 'private' }], 'followers', 999],
		] as const) {
			await pages.insert(new MiPage({ id: ids.gen(now), userId: user.id, name, title: name, updatedAt: new Date(now),
				alignCenter: false, font: 'sans-serif', content: [...content], visibility, articleViews }));
		}
		const stats = new ArticlesStats(pages as never, queries);
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, null, null), { articlesCount: 1, articleViewsCount: 37 });
		await db.getRepository(MiUser).update(user.id, { requireSigninToViewContents: true });
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, null, null), { articlesCount: 0, articleViewsCount: 0 });
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, viewer, null), { articlesCount: 1, articleViewsCount: 37 });
		const blocking = { id: ids.gen(now), blockerId: viewer.id, blockeeId: user.id };
		await db.getRepository(MiBlocking).insert(blocking);
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, viewer, null), { articlesCount: 0, articleViewsCount: 0 });
		await db.getRepository(MiBlocking).update(blocking.id, { blockerId: user.id, blockeeId: viewer.id });
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, viewer, null), { articlesCount: 0, articleViewsCount: 0 });
		await db.getRepository(MiBlocking).delete(blocking.id);
		await db.getRepository(MiMuting).insert({ id: ids.gen(now), muterId: viewer.id, muteeId: user.id });
		assert.deepStrictEqual(await stats.exec({ userId: user.id }, viewer, null), { articlesCount: 0, articleViewsCount: 0 });
	});

	test('话题统计统一匿名门禁，作者两种历史设置保留新帖并排除边界旧帖', async () => {
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
		try {
			const tag = 'public_stat_visibility';
			const open = await author('hashtag_stat_open');
			await note(open, tag, now - 600_000);
			await note(open, tag, now - 600_000, { visibility: 'home' });
			await note(open, tag, now - 600_000, { visibility: 'followers' });
			await note(open, tag, now - 600_000, { visibility: 'specified' });
			await note(open, tag, now - 600_000, { threadId: `${DELETED_REPLY_THREAD_PREFIX}thread` });
			const remote = await author('hashtag_stat_remote', { host: 'remote.test' });
			await note(remote, tag, now - 600_000);
			for (const [username, properties] of [
				['hashtag_stat_signin', { requireSigninToViewContents: true }],
				['hashtag_stat_suspend', { isSuspended: true }],
				['hashtag_stat_deleted', { isDeleted: true }],
				['hashtag_stat_blocked', { host: 'blocked.test' }],
			] as const) await note(await author(username, properties), tag, now - 600_000);
			for (const [username, properties] of [
				['hashtag_hidden_abs', { makeNotesHiddenBefore: (now - 3_600_000) / 1000 }],
				['hashtag_hidden_rel', { makeNotesHiddenBefore: -3600 }],
				['hashtag_follower_abs', { makeNotesFollowersOnlyBefore: (now - 3_600_000) / 1000 }],
				['hashtag_follower_rel', { makeNotesFollowersOnlyBefore: -3600 }],
				['hashtag_both_limits', { makeNotesHiddenBefore: -7200, makeNotesFollowersOnlyBefore: -3600 }],
			] as const) {
				const user = await author(username, properties);
				await note(user, tag, now - 3_600_001);
				await note(user, tag, now - 3_600_000);
				await note(user, tag, now - 600_000);
			}
			const hidden = await author('hashtag_hidden_zero', { makeNotesHiddenBefore: 0 });
			await note(hidden, tag, now - 1);
			const viewer = await author('hashtag_stat_viewer');
			await db.getRepository(MiBlocking).insert({ id: ids.gen(now), blockerId: viewer.id, blockeeId: open.id });
			await db.getRepository(MiMuting).insert({ id: ids.gen(now), muterId: viewer.id, muteeId: remote.id });
			const stats = new HashtagsStats(db.getRepository(MiNote) as never, queries, ids);
			for (const [loginRequired, count] of [[false, 8], [true, 0]] as const) {
				settings.loginRequired = loginRequired;
				for (const me of [null, viewer]) {
					assert.deepStrictEqual(await stats.exec({ tag }, me, null), { notesCount: count, weekNotesCount: count, todayNotesCount: count });
				}
			}
		} finally {
			settings.loginRequired = false;
			clock.mockRestore();
		}
	});

	test('近7天和近24小时按滚动窗口计数，同毫秒多个帖子均包含边界', async () => {
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
		try {
			const user = await author('hashtag_stat_windows');
			const tag = 'public_stat_windows';
			for (const date of [now - day * 7 - 1, now - day * 7, now - day * 7, now - day - 1, now - day, now - day, now - 1]) {
				await note(user, tag, date);
			}
			const stats = new HashtagsStats(db.getRepository(MiNote) as never, queries, ids);
			assert.deepStrictEqual(await stats.exec({ tag }, null, null), { notesCount: 7, weekNotesCount: 6, todayNotesCount: 3 });
		} finally {
			clock.mockRestore();
		}
	});
});

describe('API visibility', () => {
	describe('Note visibility', () => {
		//#region vars
		/** ヒロイン */
		let alice: misskey.entities.SignupResponse;
		/** フォロワー */
		let follower: misskey.entities.SignupResponse;
		/** 非フォロワー */
		let other: misskey.entities.SignupResponse;
		/** 非フォロワーでもリプライやメンションをされた人 */
		let target: misskey.entities.SignupResponse;
		/** specified mentionでmentionを飛ばされる人 */
		let target2: misskey.entities.SignupResponse;

		/** public-post */
		let pub: misskey.entities.Note;
		/** home-post */
		let home: misskey.entities.Note;
		/** followers-post */
		let fol: misskey.entities.Note;
		/** specified-post */
		let spe: misskey.entities.Note;

		/** public-reply to target's post */
		let pubR: misskey.entities.Note;
		/** home-reply to target's post */
		let homeR: misskey.entities.Note;
		/** followers-reply to target's post */
		let folR: misskey.entities.Note;
		/** specified-reply to target's post */
		let speR: misskey.entities.Note;

		/** public-mention to target */
		let pubM: misskey.entities.Note;
		/** home-mention to target */
		let homeM: misskey.entities.Note;
		/** followers-mention to target */
		let folM: misskey.entities.Note;
		/** specified-mention to target */
		let speM: misskey.entities.Note;

		/** reply target post */
		let tgt: misskey.entities.Note;
		//#endregion

		const show = async (noteId: misskey.entities.Note['id'], by?: UserToken) => {
			return await api('notes/show', {
				noteId,
			}, by);
		};

		beforeAll(async () => {
			//#region prepare
			// signup
			alice = await signup({ username: 'alice' });
			follower = await signup({ username: 'follower' });
			other = await signup({ username: 'other' });
			target = await signup({ username: 'target' });
			target2 = await signup({ username: 'target2' });

			// follow alice <= follower
			await api('following/create', { userId: alice.id }, follower);

			// normal posts
			pub = await post(alice, { text: 'x', visibility: 'public' });
			home = await post(alice, { text: 'x', visibility: 'home' });
			fol = await post(alice, { text: 'x', visibility: 'followers' });
			spe = await post(alice, { text: 'x', visibility: 'specified', visibleUserIds: [target.id] });

			// replies
			tgt = await post(target, { text: 'y', visibility: 'public' });
			pubR = await post(alice, { text: 'x', replyId: tgt.id, visibility: 'public' });
			homeR = await post(alice, { text: 'x', replyId: tgt.id, visibility: 'home' });
			folR = await post(alice, { text: 'x', replyId: tgt.id, visibility: 'followers' });
			speR = await post(alice, { text: 'x', replyId: tgt.id, visibility: 'specified' });

			// mentions
			pubM = await post(alice, { text: '@target x', replyId: tgt.id, visibility: 'public' });
			homeM = await post(alice, { text: '@target x', replyId: tgt.id, visibility: 'home' });
			folM = await post(alice, { text: '@target x', replyId: tgt.id, visibility: 'followers' });
			speM = await post(alice, { text: '@target2 x', replyId: tgt.id, visibility: 'specified' });
			//#endregion
		});

		//#region show post
		// public
		test('[show] public-postを自分が見れる', async () => {
			const res = await show(pub.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-postをフォロワーが見れる', async () => {
			const res = await show(pub.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-postを非フォロワーが見れる', async () => {
			const res = await show(pub.id, other);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-postを未認証が見れる', async () => {
			const res = await show(pub.id);
			assert.strictEqual(res.body.text, 'x');
		});

		// home
		test('[show] home-postを自分が見れる', async () => {
			const res = await show(home.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-postをフォロワーが見れる', async () => {
			const res = await show(home.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-postを非フォロワーが見れる', async () => {
			const res = await show(home.id, other);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-postを未認証が見れる', async () => {
			const res = await show(home.id);
			assert.strictEqual(res.body.text, 'x');
		});

		// followers
		test('[show] followers-postを自分が見れる', async () => {
			const res = await show(fol.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] followers-postをフォロワーが見れる', async () => {
			const res = await show(fol.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] followers-postを非フォロワーが見れない', async () => {
			const res = await show(fol.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] followers-postを未認証が見れない', async () => {
			const res = await show(fol.id);
			assert.strictEqual(res.body.isHidden, true);
		});

		// specified
		test('[show] specified-postを自分が見れる', async () => {
			const res = await show(spe.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] specified-postを指定ユーザーが見れる', async () => {
			const res = await show(spe.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] specified-postをフォロワーが見れない', async () => {
			const res = await show(spe.id, follower);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-postを非フォロワーが見れない', async () => {
			const res = await show(spe.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-postを未認証が見れない', async () => {
			const res = await show(spe.id);
			assert.strictEqual(res.body.isHidden, true);
		});
		//#endregion

		//#region show reply
		// public
		test('[show] public-replyを自分が見れる', async () => {
			const res = await show(pubR.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-replyをされた人が見れる', async () => {
			const res = await show(pubR.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-replyをフォロワーが見れる', async () => {
			const res = await show(pubR.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-replyを非フォロワーが見れる', async () => {
			const res = await show(pubR.id, other);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] public-replyを未認証が見れる', async () => {
			const res = await show(pubR.id);
			assert.strictEqual(res.body.text, 'x');
		});

		// home
		test('[show] home-replyを自分が見れる', async () => {
			const res = await show(homeR.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-replyをされた人が見れる', async () => {
			const res = await show(homeR.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-replyをフォロワーが見れる', async () => {
			const res = await show(homeR.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-replyを非フォロワーが見れる', async () => {
			const res = await show(homeR.id, other);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] home-replyを未認証が見れる', async () => {
			const res = await show(homeR.id);
			assert.strictEqual(res.body.text, 'x');
		});

		// followers
		test('[show] followers-replyを自分が見れる', async () => {
			const res = await show(folR.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] followers-replyを非フォロワーでもリプライされていれば見れる', async () => {
			const res = await show(folR.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] followers-replyをフォロワーが見れる', async () => {
			const res = await show(folR.id, follower);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] followers-replyを非フォロワーが見れない', async () => {
			const res = await show(folR.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] followers-replyを未認証が見れない', async () => {
			const res = await show(folR.id);
			assert.strictEqual(res.body.isHidden, true);
		});

		// specified
		test('[show] specified-replyを自分が見れる', async () => {
			const res = await show(speR.id, alice);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] specified-replyを指定ユーザーが見れる', async () => {
			const res = await show(speR.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] specified-replyをされた人が指定されてなくても見れる', async () => {
			const res = await show(speR.id, target);
			assert.strictEqual(res.body.text, 'x');
		});

		test('[show] specified-replyをフォロワーが見れない', async () => {
			const res = await show(speR.id, follower);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-replyを非フォロワーが見れない', async () => {
			const res = await show(speR.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-replyを未認証が見れない', async () => {
			const res = await show(speR.id);
			assert.strictEqual(res.body.isHidden, true);
		});
		//#endregion

		//#region show mention
		// public
		test('[show] public-mentionを自分が見れる', async () => {
			const res = await show(pubM.id, alice);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] public-mentionをされた人が見れる', async () => {
			const res = await show(pubM.id, target);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] public-mentionをフォロワーが見れる', async () => {
			const res = await show(pubM.id, follower);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] public-mentionを非フォロワーが見れる', async () => {
			const res = await show(pubM.id, other);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] public-mentionを未認証が見れる', async () => {
			const res = await show(pubM.id);
			assert.strictEqual(res.body.text, '@target x');
		});

		// home
		test('[show] home-mentionを自分が見れる', async () => {
			const res = await show(homeM.id, alice);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] home-mentionをされた人が見れる', async () => {
			const res = await show(homeM.id, target);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] home-mentionをフォロワーが見れる', async () => {
			const res = await show(homeM.id, follower);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] home-mentionを非フォロワーが見れる', async () => {
			const res = await show(homeM.id, other);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] home-mentionを未認証が見れる', async () => {
			const res = await show(homeM.id);
			assert.strictEqual(res.body.text, '@target x');
		});

		// followers
		test('[show] followers-mentionを自分が見れる', async () => {
			const res = await show(folM.id, alice);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] followers-mentionをメンションされていれば非フォロワーでも見れる', async () => {
			const res = await show(folM.id, target);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] followers-mentionをフォロワーが見れる', async () => {
			const res = await show(folM.id, follower);
			assert.strictEqual(res.body.text, '@target x');
		});

		test('[show] followers-mentionを非フォロワーが見れない', async () => {
			const res = await show(folM.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] followers-mentionを未認証が見れない', async () => {
			const res = await show(folM.id);
			assert.strictEqual(res.body.isHidden, true);
		});

		// specified
		test('[show] specified-mentionを自分が見れる', async () => {
			const res = await show(speM.id, alice);
			assert.strictEqual(res.body.text, '@target2 x');
		});

		test('[show] specified-mentionを指定ユーザーが見れる', async () => {
			const res = await show(speM.id, target);
			assert.strictEqual(res.body.text, '@target2 x');
		});

		test('[show] specified-mentionをされた人が指定されてなかったら見れない', async () => {
			const res = await show(speM.id, target2);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-mentionをフォロワーが見れない', async () => {
			const res = await show(speM.id, follower);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-mentionを非フォロワーが見れない', async () => {
			const res = await show(speM.id, other);
			assert.strictEqual(res.body.isHidden, true);
		});

		test('[show] specified-mentionを未認証が見れない', async () => {
			const res = await show(speM.id);
			assert.strictEqual(res.body.isHidden, true);
		});
		//#endregion

		//#region reactions
		describe('reactions', () => {
			/** notes/reactions の noSuchNote エラー id */
			const noSuchNote = '263fff3d-d0e1-4af4-bea7-8408059b451a';

			const reactions = async (noteId: misskey.entities.Note['id'], by?: UserToken) => {
				const response = await api('notes/reactions', { noteId }, by);
				return { ...response, body: response.body.items };
			};

			const cannotSeeReactions = async (noteId: misskey.entities.Note['id'], by?: UserToken) => {
				return await failedApiCall({
					endpoint: 'notes/reactions',
					parameters: { noteId },
					user: by,
				}, {
					status: 400,
					code: 'NO_SUCH_NOTE',
					id: noSuchNote,
				});
			};

			beforeAll(async () => {
				await api('notes/reactions/create', { noteId: pub.id, reaction: '👍' }, follower);
				await api('notes/reactions/create', { noteId: fol.id, reaction: '👍' }, follower);
				await api('notes/reactions/create', { noteId: spe.id, reaction: '👍' }, target);
				await api('notes/reactions/create', { noteId: folR.id, reaction: '👍' }, follower);
			});

			test('[reactions] public-postのリアクションを未認証が見れる', async () => {
				const res = await reactions(pub.id);
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body.length, 1);
			});

			test('[reactions] followers-postのリアクションを自分が見れる', async () => {
				const res = await reactions(fol.id, alice);
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body.length, 1);
			});

			test('[reactions] followers-postのリアクションをフォロワーが見れる', async () => {
				const res = await reactions(fol.id, follower);
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body.length, 1);
			});

			test('[reactions] followers-postのリアクションを非フォロワーが見れない', async () => {
				await cannotSeeReactions(fol.id, other);
			});

			test('[reactions] followers-postのリアクションを未認証が見れない', async () => {
				await cannotSeeReactions(fol.id);
			});

			test('[reactions] specified-postのリアクションを指定ユーザーが見れる', async () => {
				const res = await reactions(spe.id, target);
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body.length, 1);
			});

			test('[reactions] specified-postのリアクションをフォロワーが見れない', async () => {
				await cannotSeeReactions(spe.id, follower);
			});

			test('[reactions] specified-postのリアクションを未認証が見れない', async () => {
				await cannotSeeReactions(spe.id);
			});

			test('[reactions] followers-replyのリアクションを非フォロワー (リプライ先である) が見れる', async () => {
				const res = await reactions(folR.id, target);
				assert.strictEqual(res.status, 200);
				assert.strictEqual(res.body.length, 1);
			});

			test('[reactions] followers-replyのリアクションを非フォロワー (リプライ先ではない) が見れない', async () => {
				await cannotSeeReactions(folR.id, other);
			});

			test('[reactions] 存在しないノートのリアクションは見れない', async () => {
				await cannotSeeReactions('foo', alice);
			});
		});
		//#endregion

		//#region HTL
		test('[HTL] public-post が 自分が見れる', async () => {
			await vi.waitFor(async () => {
				const res = await api('notes/timeline', { limit: 100 }, alice);
				assert.strictEqual(res.status, 200);
				const notes = res.body.filter(n => n.id === pub.id);
				assert.strictEqual(notes[0].text, 'x');
			}, waitForPushToTlOptions);
		});

		test('[HTL] public-post が 非フォロワーから見れない', async () => {
			const res = await api('notes/timeline', { limit: 100 }, other);
			assert.strictEqual(res.status, 200);
			const notes = res.body.filter(n => n.id === pub.id);
			assert.strictEqual(notes.length, 0);
		});

		test('[HTL] followers-post が フォロワーから見れる', async () => {
			await vi.waitFor(async () => {
				const res = await api('notes/timeline', { limit: 100 }, follower);
				assert.strictEqual(res.status, 200);
				const notes = res.body.filter(n => n.id === fol.id);
				assert.strictEqual(notes[0].text, 'x');
			}, waitForPushToTlOptions);
		});
		//#endregion

		//#region RTL
		test('[replies] followers-reply が フォロワーから見れる', async () => {
			const res = await api('notes/replies', { noteId: tgt.id, pageSize: 100 }, follower);
			assert.strictEqual(res.status, 200);
			const notes = res.body.items.filter(n => n.id === folR.id);
			assert.strictEqual(notes[0].text, 'x');
		});

		test('[replies] followers-reply が 非フォロワー (リプライ先ではない) から見れない', async () => {
			const res = await api('notes/replies', { noteId: tgt.id, pageSize: 100 }, other);
			assert.strictEqual(res.status, 200);
			const notes = res.body.items.filter(n => n.id === folR.id);
			assert.strictEqual(notes.length, 0);
		});

		test('[replies] followers-reply が 非フォロワー (リプライ先である) から見れる', async () => {
			const res = await api('notes/replies', { noteId: tgt.id, pageSize: 100 }, target);
			assert.strictEqual(res.status, 200);
			const notes = res.body.items.filter(n => n.id === folR.id);
			assert.strictEqual(notes[0].text, 'x');
		});
		//#endregion

		//#region MTL
		test('[mentions] followers-reply が 非フォロワー (リプライ先である) から見れる', async () => {
			const res = await api('notes/mentions', { limit: 100 }, target);
			assert.strictEqual(res.status, 200);
			const notes = res.body.filter(n => n.id === folR.id);
			assert.strictEqual(notes[0].text, 'x');
		});

		test('[mentions] followers-mention が 非フォロワー (メンション先である) から見れる', async () => {
			const res = await api('notes/mentions', { limit: 100 }, target);
			assert.strictEqual(res.status, 200);
			const notes = res.body.filter(n => n.id === folM.id);
			assert.strictEqual(notes[0].text, '@target x');
		});
		//#endregion
	});
});

