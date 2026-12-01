/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { beforeAll, beforeEach, describe, test } from 'vitest';
import { api, channel, clip, galleryPost, page, play, post, relativeFetch, signup, simpleGet, uploadFile } from '../utils.js';
import type { SimpleGetResponse } from '../utils.js';
import type * as misskey from 'misskey-js';

// Request Accept in lowercase
const ONLY_AP = 'application/activity+json';
const PREFER_AP = 'application/activity+json, */*';
const PREFER_HTML = 'text/html, */*';
const UNSPECIFIED = '*/*';

// Response Content-Type in lowercase
const AP = 'application/activity+json; charset=utf-8';
const HTML = 'text/html; charset=utf-8';
const JSON_UTF8 = 'application/json; charset=utf-8';

describe('Webリソース', () => {
	let alice: misskey.entities.SignupResponse;
	let aliceUploadedFile: misskey.entities.DriveFile | null;
	let alicesPost: misskey.entities.Note;
	let alicePage: misskey.entities.Page;
	let alicePlay: misskey.entities.Flash;
	let aliceClip: misskey.entities.Clip;
	let aliceGalleryPost: misskey.entities.GalleryPost;
	let aliceChannel: misskey.entities.Channel;

	let bob: misskey.entities.SignupResponse;

	type Request = {
		path: string,
		accept?: string,
		cookie?: string,
	};
	const ok = async (param: Request & {
		type?: string,
	}):Promise<SimpleGetResponse> => {
		const { path, accept, cookie, type } = param;
		const res = await simpleGet(path, accept, cookie);
		assert.strictEqual(res.status, 200);
		// Header values are case-insensitive
		assert.strictEqual(res.type?.toLowerCase(), (type ?? HTML).toLowerCase());
		return res;
	};

	const notOk = async (param: Request & {
		status?: number,
		code?: string,
	}): Promise<SimpleGetResponse> => {
		const { path, accept, cookie, status, code } = param;
		const res = await simpleGet(path, accept, cookie);
		assert.notStrictEqual(res.status, 200);
		if (status != null) {
			assert.strictEqual(res.status, status);
		}
		if (code != null) {
			assert.strictEqual(res.body.error.code, code);
		}
		return res;
	};

	const notFound = async (param: Request): Promise<SimpleGetResponse> => {
		return await notOk({
			...param,
			status: 404,
		});
	};

	const metaTag = (res: SimpleGetResponse, key: string, superkey = 'name'): string => {
		return res.body.querySelector('meta[' + superkey + '="' + key + '"]')?.attributes.content;
	};

	const staticNotFound = async (param: Request): Promise<SimpleGetResponse> => {
		const res = await notFound(param);
		assert.strictEqual(res.type, HTML);
		assert.strictEqual(res.body.querySelector('title')?.text, '404');
		assert.ok(res.body.querySelector('main[data-page-status="404"] h1')?.text.trim());
		assert.ok(res.body.querySelector('style')?.text.includes('.mk-not-found'));
		assert.ok(res.body.querySelector('style')?.text.includes('--MI_THEME-bg:'));
		assert.strictEqual(res.body.querySelector('head link[rel="expect"][blocking="render"]')?.getAttribute('href'), '#status-ready');
		assert.ok(res.body.querySelector('body > main + template#status-ready'));
		assert.ok(res.body.querySelector('head > script[data-document-theme]')?.text.trim());
		assert.strictEqual(res.body.querySelector('script[src], script:not([data-document-theme]), link[rel="stylesheet"], #splash-template, #splash'), null);
		return res;
	};

	test('访客门禁先于路由匹配，开放浏览时才向游客返回静态 404', async () => {
		const previous = (await api('admin/meta', {}, alice)).body.loginRequired;
		try {
			for (const loginRequired of [false, true]) {
				assert.strictEqual((await api('admin/update-meta', { loginRequired }, alice)).status, 204);
				const path = '/timeline1/?tab=details';
				if (loginRequired) {
					const home = await ok({ path: '/' });
					const siteName = metaTag(home, 'og:site_name', 'property');
					for (const [address, label] of [['/', '首页'], ['/timeline', '时间线']]) {
						const response = await ok({ path: address });
						assert.strictEqual(response.body.querySelector('title')?.getAttribute('data-member-title'), `${label} - ${siteName}`);
					}
					for (const restricted of [path, '/welcome', '/admin/nonexistent', '/notes/missing']) {
						const response = await ok({ path: restricted, accept: PREFER_HTML });
						assert.strictEqual(response.body.querySelector('title')?.text, home.body.querySelector('title')?.text);
						assert.ok(response.body.querySelector('#splash-template'));
						assert.strictEqual(response.body.querySelector('#misskey_clientCtx, [data-page-status]'), null);
					}
					for (const allowed of ['/terms-of-service', '/privacy-policy', '/about']) {
						assert.notStrictEqual((await ok({ path: allowed })).body.querySelector('title')?.text, home.body.querySelector('title')?.text);
					}
				} else {
					const missing = await staticNotFound({ path, accept: PREFER_HTML });
					assert.match(missing.body.querySelector('main img').getAttribute('src'), /^data:image\/png;base64,/);
					await staticNotFound({ path: '/welcome' });
				}
				const { headers } = await relativeFetch(path, { method: 'HEAD' });
				assert.strictEqual(headers.get('x-misskey-error-page'), loginRequired ? null : 'unknown-route');
				assert.strictEqual(headers.get('cache-control'), 'private, no-store');
				assert.match(headers.get('vary') ?? '', /\bCookie\b/i);

				const note = await ok({ path: `/notes/${alicesPost.id}`, accept: PREFER_HTML });
				assert.ok(note.body.querySelector('#splash-template'));
				assert.strictEqual(metaTag(note, 'misskey:note-id'), loginRequired ? undefined : alicesPost.id);
			}
		} finally {
			assert.strictEqual((await api('admin/update-meta', { loginRequired: previous }, alice)).status, 204);
		}
	});

	test('uses the same site suffix in the first HTML response for standalone tools and embeds', async () => {
		const home = await ok({ path: '/', accept: PREFER_HTML });
		const site = metaTag(home, 'og:site_name', 'property');
		assert.ok(site);
		const cases = [
			['/api-doc', 'API'],
			['/_info_card_', '服务器信息'],
			['/bios', '修复工具'],
			['/cli', '命令行工具'],
			['/flush', '清除缓存'],
			['/embed/notes/' + alicesPost.id, '帖子详情'],
		];
		for (const [path, title] of cases) {
			const res = await simpleGet(path, PREFER_HTML);
			assert.strictEqual(res.body.querySelector('title')?.text, `${title} - ${site}`, path);
		}
	});

	beforeAll(async () => {
		alice = await signup({ username: 'alice' });
		await api('admin/update-meta', { federation: 'all' }, alice as misskey.entities.SignupResponse);
		aliceUploadedFile = (await uploadFile(alice)).body;
		alicesPost = await post(alice, {
			text: 'test',
		});
		alicePage = await page(alice, {});
		alicePlay = await play(alice, {});
		aliceClip = await clip(alice, {});
		aliceGalleryPost = await galleryPost(alice, {
			fileIds: [aliceUploadedFile!.id],
		});
		aliceChannel = await channel(alice, {});

		bob = await signup({ username: 'bob' });
	}, 1000 * 60 * 2);

	describe.each([
		{ path: '/', type: HTML },
		{ path: '/api-doc', type: HTML },
		{ path: '/api.json', type: JSON_UTF8 },
		{ path: '/api-console', type: HTML },
		{ path: '/_info_card_', type: HTML },
		{ path: '/bios', type: HTML },
		{ path: '/cli', type: HTML },
		{ path: '/flush', type: HTML },
		{ path: '/robots.txt', type: 'text/plain; charset=UTF-8' },
		{ path: '/favicon.ico', type: 'image/vnd.microsoft.icon' },
		{ path: '/opensearch.xml', type: 'application/opensearchdescription+xml' },
		{ path: '/apple-touch-icon.png', type: 'image/png' },
		{ path: '/twemoji/2764.svg', type: 'image/svg+xml' },
		{ path: '/twemoji/2764-fe0f-200d-1f525.svg', type: 'image/svg+xml' },
		{ path: '/twemoji-badge/2764.png', type: 'image/png' },
		{ path: '/twemoji-badge/2764-fe0f-200d-1f525.png', type: 'image/png' },
		{ path: '/fluent-emoji/2764.png', type: 'image/png' },
		{ path: '/fluent-emoji/2764-fe0f-200d-1f525.png', type: 'image/png' },
	])('$path', (p) => {
		test('がGETできる。', async () => await ok({ ...p }));
	});

	test('旧文档地址返回静态 404', async () => await staticNotFound({ path: '/docs/ja-JP/about' }));

	describe.each([
		{ path: '/twemoji/2764.png' },
		{ path: '/twemoji/2764-fe0f-200d-1f525.png' },
		{ path: '/twemoji-badge/2764.svg' },
		{ path: '/twemoji-badge/2764-fe0f-200d-1f525.svg' },
		{ path: '/fluent-emoji/2764.svg' },
		{ path: '/fluent-emoji/2764-fe0f-200d-1f525.svg' },
	])('$path', ({ path }) => {
		test('はGETできない。', async () => await notFound({ path }));
	});

	describe.each([
		{ ext: 'rss', type: 'application/rss+xml; charset=utf-8' },
		{ ext: 'atom', type: 'application/atom+xml; charset=utf-8' },
		{ ext: 'json', type: 'application/json; charset=utf-8' },
	])('/@:username.$ext', ({ ext, type }) => {
		const path = (username: string): string => `/@${username}.${ext}`;

		test('がGETできる。', async () => await ok({
			path: path(alice.username),
			type,
		}));

		test('がGETできる。(ノートが存在しない場合でも。)', async () => await ok({
			path: path(bob.username),
			type,
		}));

		test('は存在しないユーザーはGETできない。', async () => await notOk({
			path: path('nonexisting'),
			status: 404,
		}));

		describe(' has entry such ', () => {
			beforeEach(() => {
				post(alice, { text: '**a**' });
			});

			test('MFMを含まない。', async () => {
				const content = await simpleGet(path(alice.username), '*/*', undefined, res => res.text());
				const _body: unknown = content.body;
				// JSONフィードのときは改めて文字列化する
				const body: string = typeof (_body) === 'object' ? JSON.stringify(_body) : _body as string;

				if (body.includes('**a**')) {
					throw new Error('MFM shouldn\'t be included');
				}
			});
		});
	});

	describe.each([{ path: '/api/foo' }])('$path', ({ path }) => {
		test('はGETできない。', async () => await notOk({
			path,
			status: 404,
			code: 'UNKNOWN_API_ENDPOINT',
		}));
	});

	describe.each([{ path: '/streaming' }])('$path', ({ path }) => {
		test('はGETできない。', async () => await notOk({
			path,
			status: 503,
		}));
	});

	describe('/@:username', () => {
		const path = (username: string): string => `/@${username}`;

		describe.each([
			{ accept: PREFER_HTML },
			{ accept: UNSPECIFIED },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('はHTMLとしてGETできる。', async () => {
				const res = await ok({
					path: path(alice.username),
					accept,
					type: HTML,
				});
				assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
				assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);

				// TODO ogタグの検証
				// TODO profile.noCrawleの検証
				// TODO twitter:creatorの検証
				// TODO <link rel="me" ...>の検証
			});
			test('不存在的用户返回静态 404', async () => await staticNotFound({
				path: path('xxxxxxxxxx'),
				accept,
			}));
			test.todo('HTMLとしてGETできる。(リモートユーザーでもリダイレクトせず)');
		});

		describe.each([
			{ accept: ONLY_AP },
			{ accept: PREFER_AP },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('はActivityPubとしてGETできる。', async () => {
				const res = await ok({
					path: path(alice.username),
					accept,
					type: AP,
				});
				assert.strictEqual(res.body.type, 'Person');
			});

			test('は存在しないIDのときActivityPubとしてGETできない。', async () => await notFound({
				path: path('xxxxxxxxxx'),
				accept,
			}));
			test.todo('はオリジナルにリダイレクトされる。(リモートユーザー)');
		});
	});

	describe.each([
		// 実際のハンドルはフロントエンド(index.vue)で行われる
		{ sub: 'home' },
		{ sub: 'notes' },
		{ sub: 'activity' },
		{ sub: 'achievements' },
		{ sub: 'reactions' },
		{ sub: 'clips' },
		{ sub: 'pages' },
		{ sub: 'gallery' },
	])('/@:username/$sub', ({ sub }) => {
		const path = (username: string): string => `/@${username}/${sub}`;

		test('はHTMLとしてGETできる。', async () => {
			const res = await ok({
				path: path(alice.username),
			});
			assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
			assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);
		});
	});

	describe('/@:user/pages/:page', () => {
		const path = (username: string, pagename: string): string => `/@${username}/pages/${pagename}`;

		test('はHTMLとしてGETできる。', async () => {
			const res = await ok({
				path: path(alice.username, alicePage.name),
			});
			assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
			assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);
			assert.strictEqual(metaTag(res, 'misskey:page-id'), alicePage.id);

			// TODO ogタグの検証
			// TODO profile.noCrawleの検証
			// TODO twitter:creatorの検証
		});

		test('不存在的 Page 返回静态 404', async () => await staticNotFound({
			path: path(alice.username, 'xxxxxxxxxx'),
		}));
	});

	describe('/users/:id', () => {
		const path = (id: string): string => `/users/${id}`;

		describe.each([
			{ accept: PREFER_HTML },
			{ accept: UNSPECIFIED },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('は/@:usernameにリダイレクトする', async () => {
				const res = await simpleGet(path(alice.id), accept);
				assert.strictEqual(res.status, 302);
				assert.strictEqual(res.location, `/@${alice.username}`);
			});

			test('は存在しないユーザーはGETできない。', async () => await notFound({
				path: path('xxxxxxxx'),
			}));
		});

		describe.each([
			{ accept: ONLY_AP },
			{ accept: PREFER_AP },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('はActivityPubとしてGETできる。', async () => {
				const res = await ok({
					path: path(alice.id),
					accept,
					type: AP,
				});
				assert.strictEqual(res.body.type, 'Person');
			});

			test('は存在しないIDのときActivityPubとしてGETできない。', async () => await notOk({
				path: path('xxxxxxxx'),
				accept,
				status: 404,
			}));
		});
	});

	describe('/users/inbox', () => {
		test('仅接收 POST 的 inbox 没有网页', async () => await staticNotFound({
			path: '/inbox',
		}));

		// test.todo('POSTできる？');
	});

	describe('/users/:id/inbox', () => {
		const path = (id: string): string => `/users/${id}/inbox`;

		test('仅接收 POST 的用户 inbox 没有网页', async () => await staticNotFound({
			path: path(alice.id),
		}));

		// test.todo('POSTできる？');
	});

	describe('/users/:id/outbox', () => {
		const path = (id: string): string => `/users/${id}/outbox`;

		test('がGETできる。', async () => {
			const res = await ok({
				path: path(alice.id),
				type: AP,
			});
			assert.strictEqual(res.body.type, 'OrderedCollection');
		});
	});

	describe('/notes/:id', () => {
		const path = (noteId: string): string => `/notes/${noteId}`;

		describe.each([
			{ accept: PREFER_HTML },
			{ accept: UNSPECIFIED },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('はHTMLとしてGETできる。', async () => {
				const res = await ok({
					path: path(alicesPost.id),
					accept,
					type: HTML,
				});
				assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
				assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);
				assert.strictEqual(metaTag(res, 'misskey:note-id'), alicesPost.id);
				assert.strictEqual(res.body.querySelector('title').text, `帖子详情 - ${metaTag(res, 'og:site_name', 'property')}`);
				assert.ok(metaTag(res, 'og:title', 'property').includes(`@${alice.username}`));

				// TODO ogタグの検証
				// TODO profile.noCrawleの検証
				// TODO twitter:creatorの検証
			});

			test('不存在的帖子地址返回 HTML 404', async () => {
				const res = await staticNotFound({ path: path('xxxxxxxxxx'), accept });
				assert.strictEqual(res.body.querySelector('title').text, '404');
				assert.strictEqual(metaTag(res, 'robots'), 'noindex');
			});

			test('已删除的帖子地址返回 HTML 404', async () => {
				const note = await post(alice, { text: 'deleted resource' });
				assert.strictEqual((await api('notes/delete', { noteId: note.id }, alice)).status, 204);
				const res = await notFound({ path: path(note.id), accept });
				assert.strictEqual(res.type, HTML);
				assert.strictEqual(metaTag(res, 'robots'), 'noindex');
				assert.strictEqual(metaTag(res, 'misskey:note-id'), undefined);
			});

			test.each(['followers', 'specified'] as const)('现存 %s 帖子保留应用入口且不输出匿名预览', async visibility => {
				const note = await post(alice, { text: 'private resource', visibility, visibleUserIds: [bob.id] });
				const res = await ok({ path: path(note.id), accept });
				assert.strictEqual(res.body.querySelector('title').text, `帖子详情 - ${metaTag(res, 'og:site_name', 'property')}`);
				assert.strictEqual(metaTag(res, 'misskey:note-id'), undefined);
				assert.strictEqual(res.body.textContent.includes(note.text), false);
			});
		});

		test('需登录查看的现存帖子保留应用入口且不输出匿名预览', async () => {
			const note = await post(bob, { text: 'signin resource' });
			assert.strictEqual((await api('i/update', { requireSigninToViewContents: true }, bob)).status, 200);
			try {
				const res = await ok({ path: path(note.id), accept: PREFER_HTML });
				assert.strictEqual(metaTag(res, 'misskey:note-id'), undefined);
				assert.strictEqual(res.body.textContent.includes(note.text), false);
			} finally {
				assert.strictEqual((await api('i/update', { requireSigninToViewContents: false }, bob)).status, 200);
			}
		});

		describe.each([
			{ accept: ONLY_AP },
			{ accept: PREFER_AP },
		])('(Acceptヘッダ: $accept)', ({ accept }) => {
			test('はActivityPubとしてGETできる。', async () => {
				const res = await ok({
					path: path(alicesPost.id),
					accept,
					type: AP,
				});
				assert.strictEqual(res.body.type, 'Note');
			});

			test('は存在しないIDのときActivityPubとしてGETできない。', async () => await notFound({
				path: path('xxxxxxxxxx'),
				accept,
			}));
		});
	});

	describe('/articles/:id', () => {
		test('returns the public article title on refresh and keeps restricted titles out of the HTML', async () => {
			const title = '三餐 & 四季';
			const article = await page(bob, {
				name: 'article-with-title',
				title,
				content: [{ id: 'body', type: 'markdown', text: 'Reading notes' }],
			});
			const articlePath = `/articles/${article.id}`;
			const res = await ok({ path: articlePath, accept: PREFER_HTML });
			const site = metaTag(res, 'og:site_name', 'property');
			assert.strictEqual(res.body.querySelector('title').text, `${title} - ${site}`);
			assert.deepEqual(JSON.parse(res.body.querySelector('#misskey_clientCtx').text).articleTitle, { id: article.id, title });

			assert.strictEqual((await api('i/update', { requireSigninToViewContents: true }, bob)).status, 200);
			try {
				const restricted = await ok({ path: articlePath, accept: PREFER_HTML });
				assert.strictEqual(restricted.body.querySelector('title').text, `文章 - ${site}`);
				assert.strictEqual(restricted.body.querySelector('#misskey_clientCtx'), null);
				assert.notStrictEqual(metaTag(restricted, 'og:title', 'property'), title);
				const legacy = await ok({ path: `/@${bob.username}/pages/${article.name}`, accept: PREFER_HTML });
				assert.ok(legacy.body.querySelector('#splash-template'));
				assert.strictEqual(metaTag(legacy, 'misskey:page-id'), undefined);
				assert.notStrictEqual(metaTag(legacy, 'og:title', 'property'), title);
			} finally {
				assert.strictEqual((await api('i/update', { requireSigninToViewContents: false }, bob)).status, 200);
			}
		});
	});

	describe('/play/:id', () => {
		const path = (playid: string): string => `/play/${playid}`;

		test('がGETできる。', async () => {
			const res = await ok({
				path: path(alicePlay.id),
			});
			assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
			assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);
			assert.strictEqual(metaTag(res, 'misskey:flash-id'), alicePlay.id);

			// TODO ogタグの検証
			// TODO profile.noCrawleの検証
			// TODO twitter:creatorの検証
		});

		test('不存在的 Play 返回静态 404', async () => await staticNotFound({
			path: path('xxxxxxxxxx'),
		}));
	});

	describe('/clips/:clip', () => {
		const path = (clip: string): string => `/clips/${clip}`;

		test('がGETできる。', async () => {
			const res = await ok({
				path: path(aliceClip.id),
			});
			assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
			assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);
			assert.strictEqual(metaTag(res, 'misskey:clip-id'), aliceClip.id);

			// TODO ogタグの検証
			// TODO profile.noCrawleの検証
		});

		test('不存在的便签夹返回静态 404', async () => await staticNotFound({
			path: path('xxxxxxxxxx'),
		}));
	});

	describe('/gallery/:post', () => {
		const path = (post: string): string => `/gallery/${post}`;

		test('がGETできる。', async () => {
			const res = await ok({
				path: path(aliceGalleryPost.id),
			});
			assert.strictEqual(metaTag(res, 'misskey:user-username'), alice.username);
			assert.strictEqual(metaTag(res, 'misskey:user-id'), alice.id);

			// FIXME: misskey:gallery-post-idみたいなmetaタグの設定がない
			// TODO profile.noCrawleの検証
			// TODO twitter:creatorの検証
		});

		test('不存在的作品返回静态 404', async () => await staticNotFound({
			path: path('xxxxxxxxxx'),
		}));
	});

	describe('/channels/:channel', () => {
		const path = (channel: string): string => `/channels/${channel}`;

		test('はGETできる。', async () => {
			const res = await ok({
				path: path(aliceChannel.id),
			});

			// FIXME: misskey関連のmetaタグの設定がない
			// TODO ogタグの検証
		});

		test('不存在的频道返回静态 404', async () => await staticNotFound({
			path: path('xxxxxxxxxx'),
		}));
	});
});
