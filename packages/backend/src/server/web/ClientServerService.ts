/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import ms from 'ms';
import sharp from 'sharp';
import { IsNull } from 'typeorm';
import fastifyStatic from '@fastify/static';
import vary from 'vary';
import { locales } from 'i18n';
import { getPageTitle } from 'i18n/const';
import type { Config } from '@/config.js';
import { DI } from '@/di-symbols.js';
import * as Acct from '@/misc/acct.js';
import { canReadArticle, isArticle } from '@/misc/article-access.js';
import { isDeletedReply } from '@/misc/is-reply.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { GalleryPostEntityService } from '@/core/entities/GalleryPostEntityService.js';
import { ClipEntityService } from '@/core/entities/ClipEntityService.js';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import type {
	AnnouncementsRepository,
	ChannelsRepository,
	ClipsRepository,
	FlashsRepository,
	GalleryPostsRepository,
	MiMeta,
	NotesRepository,
	PagesRepository,
	ReversiGamesRepository,
	UserProfilesRepository,
	UsersRepository,
} from '@/models/_.js';
import { handleRequestRedirectToOmitSearch } from '@/misc/fastify-hook-handlers.js';
import { htmlSafeJsonStringify } from '@/misc/json-stringify-html-safe.js';
import { bindThis } from '@/decorators.js';
import { FlashEntityService } from '@/core/entities/FlashEntityService.js';
import { ReversiGameEntityService } from '@/core/entities/ReversiGameEntityService.js';
import { AnnouncementEntityService } from '@/core/entities/AnnouncementEntityService.js';
import { AuthenticateService } from '@/server/api/AuthenticateService.js';
import { authenticateSiteRequest, requireSiteLogin } from '@/server/site-access.js';
import { FeedService } from './FeedService.js';
import { UrlPreviewService } from './UrlPreviewService.js';
import { ClientLoggerService } from './ClientLoggerService.js';
import { HtmlTemplateService } from './HtmlTemplateService.js';

import { BasePage } from './views/base.js';
import { htmlToPlainText } from '@/misc/html-to-plain-text.js';
import { UserPage } from './views/user.js';
import { NotePage } from './views/note.js';
import { PagePage } from './views/page.js';
import { ClipPage } from './views/clip.js';
import { FlashPage } from './views/flash.js';
import { GalleryPostPage } from './views/gallery-post.js';
import { ChannelPage } from './views/channel.js';
import { ReversiGamePage } from './views/reversi-game.js';
import { AnnouncementPage } from './views/announcement.js';
import { BaseEmbed } from './views/base-embed.js';
import { InfoCardPage } from './views/info-card.js';
import { BiosPage } from './views/bios.js';
import { CliPage } from './views/cli.js';
import { FlushPage } from './views/flush.js';
import { ErrorPage } from './views/error.js';

import type { FastifyError, FastifyInstance, FastifyPluginOptions, FastifyReply } from 'fastify';

@Injectable()
export class ClientServerService {
	private readonly staticAssets: string;
	private readonly clientAssets: string;
	private readonly assets: string;
	private readonly swAssets: string;
	private readonly fluentEmojiDir: string;
	private readonly twemojiDir: string;
	private readonly frontendViteOut: string;
	private readonly frontendEmbedViteOut: string;
	private readonly tarball: string;

	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.meta)
		private meta: MiMeta,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.userProfilesRepository)
		private userProfilesRepository: UserProfilesRepository,

		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.galleryPostsRepository)
		private galleryPostsRepository: GalleryPostsRepository,

		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,

		@Inject(DI.clipsRepository)
		private clipsRepository: ClipsRepository,

		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,

		@Inject(DI.flashsRepository)
		private flashsRepository: FlashsRepository,

		@Inject(DI.reversiGamesRepository)
		private reversiGamesRepository: ReversiGamesRepository,

		@Inject(DI.announcementsRepository)
		private announcementsRepository: AnnouncementsRepository,

		private flashEntityService: FlashEntityService,
		private userEntityService: UserEntityService,
		private noteEntityService: NoteEntityService,
		private pageEntityService: PageEntityService,
		private galleryPostEntityService: GalleryPostEntityService,
		private clipEntityService: ClipEntityService,
		private channelEntityService: ChannelEntityService,
		private reversiGameEntityService: ReversiGameEntityService,
		private announcementEntityService: AnnouncementEntityService,
		private urlPreviewService: UrlPreviewService,
		private feedService: FeedService,
		private htmlTemplateService: HtmlTemplateService,
		private clientLoggerService: ClientLoggerService,
		private authenticateService: AuthenticateService,
	) {
		//this.createServer = this.createServer.bind(this);
		const backendRootdir = resolve(this.config.rootDir, 'packages/backend');
		const frontendRootdir = resolve(this.config.rootDir, 'packages/frontend');
		this.staticAssets = resolve(backendRootdir, 'assets');
		this.clientAssets = resolve(frontendRootdir, 'assets');
		this.assets = resolve(this.config.rootDir, 'built/_frontend_dist_');
		this.swAssets = resolve(this.config.rootDir, 'built/_sw_dist_');
		this.fluentEmojiDir = resolve(backendRootdir, 'node_modules/@misskey-dev/emoji-assets/built/fluent-emoji');
		this.twemojiDir = resolve(backendRootdir, 'node_modules/@misskey-dev/emoji-assets/built/twemoji');
		this.frontendViteOut = resolve(this.config.rootDir, 'built/_frontend_vite_');
		this.frontendEmbedViteOut = resolve(this.config.rootDir, 'built/_frontend_embed_vite_');
		this.tarball = resolve(this.config.rootDir, 'built/tarball');
	}

	@bindThis
	private async manifestHandler(reply: FastifyReply) {
		let manifest = {
			// 空文字列の場合右辺を使いたいため
			// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
			'short_name': this.meta.shortName || this.meta.name || this.config.host,
			// 空文字列の場合右辺を使いたいため
			// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
			'name': this.meta.name || this.config.host,
			'start_url': '/',
			'display': 'standalone',
			'background_color': '#313a42',
			// 空文字列の場合右辺を使いたいため
			// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
			'theme_color': this.meta.themeColor || '#86b300',
			'icons': [{
				// 空文字列の場合右辺を使いたいため
				// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
				'src': this.meta.app192IconUrl || '/static-assets/icons/192.png',
				'sizes': '192x192',
				'type': 'image/png',
				'purpose': 'maskable',
			}, {
				// 空文字列の場合右辺を使いたいため
				// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
				'src': this.meta.app512IconUrl || '/static-assets/icons/512.png',
				'sizes': '512x512',
				'type': 'image/png',
				'purpose': 'maskable',
			}, {
				'src': '/static-assets/splash.png',
				'sizes': '300x300',
				'type': 'image/png',
				'purpose': 'any',
			}],
			'share_target': {
				'action': '/share/',
				'method': 'GET',
				'enctype': 'application/x-www-form-urlencoded',
				'params': {
					'title': 'title',
					'text': 'text',
					'url': 'url',
				},
			},
			'shortcuts': [{
				'name': 'Safemode',
				'url': '/?safemode=true',
			}],
		};

		manifest = {
			...manifest,
			...JSON.parse(this.meta.manifestJsonOverride === '' ? '{}' : this.meta.manifestJsonOverride),
		};

		reply.header('Cache-Control', 'max-age=300');
		return (manifest);
	}

	@bindThis
	public createServer(fastify: FastifyInstance, options: FastifyPluginOptions, done: (err?: Error) => void) {
		const configUrl = new URL(this.config.url);

		fastify.addHook('onRequest', (request, reply, done) => {
			// クリックジャッキング防止のためiFrameの中に入れられないようにする
			reply.header('X-Frame-Options', 'DENY');
			done();
		});

		//#region vite assets
		const urlOriginWithoutPort = configUrl.origin.replace(/:\d+$/, '');
		for (const asset of [
			{ built: this.config.frontendManifestExists, root: this.frontendViteOut, prefix: '/vite', port: process.env.VITE_PORT ?? '5173' },
			{ built: this.config.frontendEmbedManifestExists, root: this.frontendEmbedViteOut, prefix: '/embed_vite', port: process.env.EMBED_VITE_PORT ?? '5174' },
		]) {
			if (asset.built) {
				this.clientLoggerService.logger.info(`[ClientServerService] Using built frontend vite assets. ${asset.root}`);
				fastify.register((fastify, options, done) => {
					fastify.register(fastifyStatic, {
						root: asset.root,
						prefix: `${asset.prefix}/`,
						maxAge: ms('30 days'),
						immutable: true,
						decorateReply: false,
					});
					fastify.addHook('onRequest', handleRequestRedirectToOmitSearch);
					done();
				});
			} else {
				this.clientLoggerService.logger.info(`[ClientServerService] Proxying ${asset.prefix} to Vite dev server.`);
				const fastifyProxy = import('@fastify/http-proxy');
				fastify.register(fastifyProxy, {
					upstream: `${urlOriginWithoutPort}:${asset.port}`,
					prefix: asset.prefix,
					rewritePrefix: asset.prefix,
				});
			}
		}
		//#endregion

		//#region static assets

		fastify.register(fastifyStatic, {
			root: this.staticAssets,
			prefix: '/static-assets/',
			maxAge: ms('7 days'),
			decorateReply: false,
		});

		fastify.register(fastifyStatic, {
			root: this.clientAssets,
			prefix: '/client-assets/',
			maxAge: ms('7 days'),
			decorateReply: false,
		});

		fastify.register(fastifyStatic, {
			root: this.assets,
			prefix: '/assets/',
			maxAge: ms('7 days'),
			decorateReply: false,
		});

		fastify.register((fastify, options, done) => {
			fastify.register(fastifyStatic, {
				root: this.tarball,
				prefix: '/tarball/',
				maxAge: ms('30 days'),
				immutable: true,
				decorateReply: false,
			});
			fastify.addHook('onRequest', handleRequestRedirectToOmitSearch);
			done();
		});

		fastify.get('/favicon.ico', async (request, reply) => {
			return reply.sendFile('/favicon.ico', this.staticAssets);
		});

		fastify.get('/apple-touch-icon.png', async (request, reply) => {
			return reply.sendFile('/apple-touch-icon.png', this.staticAssets);
		});

		fastify.get<{ Params: { path: string } }>('/fluent-emoji/:path(.*)', async (request, reply) => {
			const path = request.params.path;

			if (!path.match(/^[0-9a-f-]+\.png$/)) {
				reply.code(404);
				return;
			}

			reply.header('Content-Security-Policy', 'default-src \'none\'; style-src \'unsafe-inline\'');

			return reply.sendFile(path, this.fluentEmojiDir, {
				maxAge: ms('30 days'),
			});
		});

		fastify.get<{ Params: { path: string } }>('/twemoji/:path(.*)', async (request, reply) => {
			const path = request.params.path;

			if (!path.match(/^[0-9a-f-]+\.svg$/)) {
				reply.code(404);
				return;
			}

			reply.header('Content-Security-Policy', 'default-src \'none\'; style-src \'unsafe-inline\'');

			return reply.sendFile(path, this.twemojiDir, {
				maxAge: ms('30 days'),
			});
		});

		fastify.get<{ Params: { path: string } }>('/twemoji-badge/:path(.*)', async (request, reply) => {
			const path = request.params.path;

			if (!path.match(/^[0-9a-f-]+\.png$/)) {
				reply.code(404);
				return;
			}

			const mask = await sharp(
				`${this.twemojiDir}/${path.replace('.png', '')}.svg`,
				{ density: 1000 },
			)
				.resize(488, 488)
				.greyscale()
				.normalise()
				.linear(1.75, -(128 * 1.75) + 128) // 1.75x contrast
				.flatten({ background: '#000' })
				.extend({
					top: 12,
					bottom: 12,
					left: 12,
					right: 12,
					background: '#000',
				})
				.toColorspace('b-w')
				.png()
				.toBuffer();

			const buffer = await sharp({
				create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
			})
				.pipelineColorspace('b-w')
				.boolean(mask, 'eor')
				.resize(96, 96)
				.png()
				.toBuffer();

			reply.header('Content-Security-Policy', 'default-src \'none\'; style-src \'unsafe-inline\'');
			reply.header('Cache-Control', 'max-age=2592000');
			reply.header('Content-Type', 'image/png');
			return buffer;
		});

		// ServiceWorker
		fastify.get('/sw.js', async (request, reply) => {
			return await reply.sendFile('/sw.js', this.swAssets, {
				maxAge: ms('10 minutes'),
			});
		});

		// Manifest
		fastify.get('/manifest.json', async (request, reply) => await this.manifestHandler(reply));

		// Embed Javascript
		fastify.get('/embed.js', async (request, reply) => {
			return await reply.sendFile('/embed.js', this.staticAssets, {
				maxAge: ms('1 day'),
			});
		});

		fastify.get('/robots.txt', async (request, reply) => {
			if (this.meta.loginRequired) {
				return await reply.header('Cache-Control', 'private, no-store')
					.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /\n');
			}
			const disallowedPaths = [
				'/settings',
				'/admin',
				'/custom-emojis-manager',
				'/avatar-decorations',
				'/share',
				'/my',
				'/api',
				'/inbox',
				'/oauth',
				'/proxy',
				'/url',
			];

			let content = `User-agent: *\n`;
			content += disallowedPaths.map((path) => `Disallow: ${path}`).join('\n') + '\n';
			content += 'Allow: /\n';
			content += '\n# todo: sitemap\n';

			reply.header('Content-Type', 'text/plain; charset=utf-8');
			return await reply.send(content);
		});

		// OpenSearch XML
		fastify.get('/opensearch.xml', async (request, reply) => {
			const name = this.meta.name ?? this.config.host;
			let content = '';
			content += '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/" xmlns:moz="http://www.mozilla.org/2006/browser/search/">';
			content += `<ShortName>${name}</ShortName>`;
			content += `<Description>${name} Search</Description>`;
			content += '<InputEncoding>UTF-8</InputEncoding>';
			content += `<Image width="16" height="16" type="image/x-icon">${this.config.url}/favicon.ico</Image>`;
			content += `<Url type="text/html" template="${this.config.url}/search?q={searchTerms}"/>`;
			content += '</OpenSearchDescription>';

			reply.header('Content-Type', 'application/opensearchdescription+xml');
			return await reply.send(content);
		});

		//#endregion

		const renderBase = async (reply: FastifyReply, data: Partial<Parameters<typeof BasePage>[0]> = {}) => {
			reply.header('Cache-Control', this.meta.loginRequired ? 'private, no-store' : 'public, max-age=30');
			const common = await this.htmlTemplateService.getCommonData();
			return await HtmlTemplateService.replyHtml(reply, BasePage({
				...common,
				img: this.meta.bannerUrl ?? undefined,
				title: getPageTitle(reply.request.url, locales['zh-CN']),
				desc: this.meta.description == null ? undefined : htmlToPlainText(this.meta.description),
				...data,
			}));
		};

		const htmlRoute = { config: { siteAccess: 'html' as const } };
		const contentRoute = { config: { siteAccess: 'content' as const } };
		fastify.decorateRequest('siteUser', null);
		fastify.addHook('onRequest', async (request, reply) => {
			const access = request.routeOptions.config.siteAccess;
			if (!this.meta.loginRequired || !access) return;
			// 网页请求没有前端保存的令牌，只输出外壳，由客户端继续登录或加载内容。
			if (access === 'html') {
				reply.header('X-Robots-Tag', 'noindex, nofollow');
				return await renderBase(reply, { noindex: true });
			}
			request.siteUser = await authenticateSiteRequest(request, this.authenticateService);
			if (request.siteUser) return;
			return requireSiteLogin(reply);
		});
		fastify.addHook('onSend', async (request, reply, payload) => {
			if (this.meta.loginRequired && request.routeOptions.config.siteAccess) {
				reply.header('Cache-Control', 'private, no-store');
			}
			return payload;
		});

		// URL preview endpoint
		fastify.get<{ Querystring: { url: string; lang: string; } }>('/url', contentRoute, (request, reply) => this.urlPreviewService.handle(request, reply));

		const getFeed = async (acct: string) => {
			const { username, host } = Acct.parse(acct);
			const user = await this.usersRepository.findOneBy({
				usernameLower: username.toLowerCase(),
				host: host ?? IsNull(),
				isSuspended: false,
				requireSigninToViewContents: false,
			});

			if (user == null) return null;

			return await this.feedService.packFeed(user);
		};

		// Atom
		fastify.get<{ Params: { user?: string; } }>('/@:user.atom', contentRoute, async (request, reply) => {
			if (request.params.user == null) return await renderBase(reply);

			const feed = await getFeed(request.params.user);

			if (feed) {
				reply.header('Content-Type', 'application/atom+xml; charset=utf-8');
				return feed.atom1();
			} else {
				reply.code(404);
				return;
			}
		});

		// RSS
		fastify.get<{ Params: { user?: string; } }>('/@:user.rss', contentRoute, async (request, reply) => {
			if (request.params.user == null) return await renderBase(reply);

			const feed = await getFeed(request.params.user);

			if (feed) {
				reply.header('Content-Type', 'application/rss+xml; charset=utf-8');
				return feed.rss2();
			} else {
				reply.code(404);
				return;
			}
		});

		// JSON
		fastify.get<{ Params: { user?: string; } }>('/@:user.json', contentRoute, async (request, reply) => {
			if (request.params.user == null) return await renderBase(reply);

			const feed = await getFeed(request.params.user);

			if (feed) {
				reply.header('Content-Type', 'application/json; charset=utf-8');
				return feed.json1();
			} else {
				reply.code(404);
				return;
			}
		});

		//#region SSR
		// User
		fastify.get<{ Params: { user: string; sub?: string; } }>('/@:user/:sub?', htmlRoute, async (request, reply) => {
			const { username, host } = Acct.parse(request.params.user);
			const user = await this.usersRepository.findOneBy({
				usernameLower: username.toLowerCase(),
				host: host ?? IsNull(),
				isSuspended: false,
			});

			vary(reply.raw, 'Accept');

			if (user != null) {
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: user.id });

				reply.header('Cache-Control', 'public, max-age=15');
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}

				const _user = await this.userEntityService.pack(user, null, {
					schema: 'UserDetailed',
					userProfile: profile,
				});

				return await HtmlTemplateService.replyHtml(reply, UserPage({
					user: _user,
					profile,
					sub: request.params.sub,
					...(await this.htmlTemplateService.getCommonData()),
					clientCtxJson: htmlSafeJsonStringify({
						user: _user,
					}),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		fastify.get<{ Params: { user: string; } }>('/users/:user', htmlRoute, async (request, reply) => {
			const user = await this.usersRepository.findOneBy({
				id: request.params.user,
				host: IsNull(),
				isSuspended: false,
			});

			if (user == null) {
				reply.code(404);
				return await renderBase(reply, { title: '404', noindex: true });
			}

			vary(reply.raw, 'Accept');

			reply.redirect(`/@${user.username}${ user.host == null ? '' : '@' + user.host}`);
		});

		// Note
		fastify.get<{ Params: { note: string; } }>('/notes/:note', htmlRoute, async (request, reply) => {
			vary(reply.raw, 'Accept');

			const note = await this.notesRepository.findOne({
				where: {
					id: request.params.note,
				},
				relations: {
					user: true,
					reply: true,
					renote: true,
				},
			});

			if (note == null || isDeletedReply(note)) {
				reply.code(404);
				return await renderBase(reply, {
					title: '404',
					noindex: true,
					clientCtxJson: htmlSafeJsonStringify({
						notFound: { noteId: request.params.note },
					}),
				});
			}

			if (
				(note.visibility === 'public' || note.visibility === 'home') &&
				!note.user!.requireSigninToViewContents
			) {
				const _note = await this.noteEntityService.pack(note);
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: note.userId });
				reply.header('Cache-Control', 'public, max-age=15');
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}
				return await HtmlTemplateService.replyHtml(reply, NotePage({
					note: _note,
					profile,
					...(await this.htmlTemplateService.getCommonData()),
					clientCtxJson: htmlSafeJsonStringify({
						note: _note,
					}),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Page
		fastify.get<{ Params: { user: string; page: string; } }>('/@:user/pages/:page', htmlRoute, async (request, reply) => {
			const { username, host } = Acct.parse(request.params.user);
			const user = await this.usersRepository.findOneBy({
				usernameLower: username.toLowerCase(),
				host: host ?? IsNull(),
			});

			if (user == null) return;

			const page = await this.pagesRepository.findOneBy({
				name: request.params.page,
				userId: user.id,
			});

			if (page) {
				// 文章的旧 Page 地址也必须遵守匿名阅读权限，不能泄露受限预览。
				if (isArticle(page) && !await canReadArticle(page, null, this.pagesRepository.manager)) return await renderBase(reply);
				const _page = await this.pageEntityService.pack(page);
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: page.userId });
				if (['public'].includes(page.visibility)) {
					reply.header('Cache-Control', 'public, max-age=15');
				} else {
					reply.header('Cache-Control', 'private, max-age=0, must-revalidate');
				}
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}
				return await HtmlTemplateService.replyHtml(reply, PagePage({
					page: _page,
					profile,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Article：只为公开文章输出预览信息，避免链接预览泄露受限内容。
		fastify.get<{ Params: { id: string; } }>('/articles/:id', htmlRoute, async (request, reply) => {
			const page = await this.pagesRepository.findOne({
				where: {
					id: request.params.id, visibility: 'public',
					user: { isSuspended: false, isDeleted: false, requireSigninToViewContents: false },
				},
				relations: { user: true },
			});

			if (page == null || !isArticle(page)) return await renderBase(reply);

			const _page = await this.pageEntityService.pack(page);
			const profile = await this.userProfilesRepository.findOneByOrFail({ userId: page.userId });
			reply.header('Cache-Control', 'public, max-age=15');
			if (profile.preventAiLearning) {
				reply.header('X-Robots-Tag', 'noimageai');
				reply.header('X-Robots-Tag', 'noai');
			}
			return await HtmlTemplateService.replyHtml(reply, PagePage({
				page: _page,
				profile,
				url: `${this.config.url}/articles/${page.id}`,
				...(await this.htmlTemplateService.getCommonData()),
				clientCtxJson: htmlSafeJsonStringify({ articleTitle: { id: _page.id, title: _page.title } }),
			}));
		});

		// Flash
		fastify.get<{ Params: { id: string; } }>('/play/:id', htmlRoute, async (request, reply) => {
			const flash = await this.flashsRepository.findOneBy({
				id: request.params.id,
			});

			if (flash) {
				const _flash = await this.flashEntityService.pack(flash);
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: flash.userId });
				reply.header('Cache-Control', 'public, max-age=15');
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}
				return await HtmlTemplateService.replyHtml(reply, FlashPage({
					flash: _flash,
					profile,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Clip
		fastify.get<{ Params: { clip: string; } }>('/clips/:clip', htmlRoute, async (request, reply) => {
			const clip = await this.clipsRepository.findOneBy({
				id: request.params.clip,
			});

			if (clip && clip.isPublic) {
				const _clip = await this.clipEntityService.pack(clip);
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: clip.userId });
				reply.header('Cache-Control', 'public, max-age=15');
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}
				return await HtmlTemplateService.replyHtml(reply, ClipPage({
					clip: _clip,
					profile,
					...(await this.htmlTemplateService.getCommonData()),
					clientCtxJson: htmlSafeJsonStringify({
						clip: _clip,
					}),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Gallery post
		fastify.get<{ Params: { post: string; } }>('/gallery/:post', htmlRoute, async (request, reply) => {
			const post = await this.galleryPostsRepository.findOneBy({ id: request.params.post });

			if (post) {
				const _post = await this.galleryPostEntityService.pack(post);
				const profile = await this.userProfilesRepository.findOneByOrFail({ userId: post.userId });
				reply.header('Cache-Control', 'public, max-age=15');
				if (profile.preventAiLearning) {
					reply.header('X-Robots-Tag', 'noimageai');
					reply.header('X-Robots-Tag', 'noai');
				}
				return await HtmlTemplateService.replyHtml(reply, GalleryPostPage({
					galleryPost: _post,
					profile,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Channel
		fastify.get<{ Params: { channel: string; } }>('/channels/:channel', htmlRoute, async (request, reply) => {
			const channel = await this.channelsRepository.findOneBy({
				id: request.params.channel,
			});

			if (channel) {
				const _channel = await this.channelEntityService.pack(channel);
				reply.header('Cache-Control', 'public, max-age=15');
				return await HtmlTemplateService.replyHtml(reply, ChannelPage({
					channel: _channel,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// Reversi game
		fastify.get<{ Params: { game: string; } }>('/reversi/g/:game', htmlRoute, async (request, reply) => {
			const game = await this.reversiGamesRepository.findOneBy({
				id: request.params.game,
			});

			if (game) {
				const _game = await this.reversiGameEntityService.packDetail(game);
				reply.header('Cache-Control', 'public, max-age=3600');
				return await HtmlTemplateService.replyHtml(reply, ReversiGamePage({
					reversiGame: _game,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});

		// 個別お知らせページ
		fastify.get<{ Params: { announcementId: string; } }>('/announcements/:announcementId', htmlRoute, async (request, reply) => {
			const announcement = await this.announcementsRepository.findOneBy({
				id: request.params.announcementId,
				userId: IsNull(),
			});

			if (announcement) {
				const _announcement = await this.announcementEntityService.pack(announcement);
				reply.header('Cache-Control', 'public, max-age=3600');
				return await HtmlTemplateService.replyHtml(reply, AnnouncementPage({
					announcement: _announcement,
					...(await this.htmlTemplateService.getCommonData()),
				}));
			} else {
				return await renderBase(reply);
			}
		});
		//#endregion

		//#region noindex pages
		// Tags
		fastify.get<{ Params: { clip: string; } }>('/tags/:tag', htmlRoute, async (request, reply) => {
			return await renderBase(reply, { noindex: true });
		});

		// User with Tags
		fastify.get<{ Params: { clip: string; } }>('/user-tags/:tag', htmlRoute, async (request, reply) => {
			return await renderBase(reply, { noindex: true });
		});
		//#endregion

		//#region embed pages
		fastify.get<{ Params: { user: string; } }>('/embed/user-timeline/:user', contentRoute, async (request, reply) => {
			reply.removeHeader('X-Frame-Options');

			const user = await this.usersRepository.findOneBy({
				id: request.params.user,
			});

			if (user == null) return;

			const _user = await this.userEntityService.pack(user, request.siteUser);

			reply.header('Cache-Control', 'public, max-age=3600');
			return await HtmlTemplateService.replyHtml(reply, BaseEmbed({
				title: _user.name ? `${_user.name} (@${_user.username})` : `@${_user.username}`,
				...(await this.htmlTemplateService.getCommonData()),
				embedCtxJson: htmlSafeJsonStringify({
					user: _user,
				}),
			}));
		});

		fastify.get<{ Params: { note: string; } }>('/embed/notes/:note', contentRoute, async (request, reply) => {
			reply.removeHeader('X-Frame-Options');

			const note = await this.notesRepository.findOne({
				where: {
					id: request.params.note,
				},
				relations: {
					user: true,
					reply: true,
					renote: true,
				},
			});

			if (note == null) return;
			if (['specified', 'followers'].includes(note.visibility)) return;

			const _note = await this.noteEntityService.pack(note, request.siteUser, { detail: true });

			reply.header('Cache-Control', 'public, max-age=3600');
			return await HtmlTemplateService.replyHtml(reply, BaseEmbed({
				title: locales['zh-CN'].noteDetails,
				...(await this.htmlTemplateService.getCommonData()),
				embedCtxJson: htmlSafeJsonStringify({
					note: _note,
				}),
			}));
		});

		fastify.get<{ Params: { clip: string; } }>('/embed/clips/:clip', contentRoute, async (request, reply) => {
			reply.removeHeader('X-Frame-Options');

			const clip = await this.clipsRepository.findOneBy({
				id: request.params.clip,
			});

			if (clip == null) return;

			const _clip = await this.clipEntityService.pack(clip, request.siteUser);

			reply.header('Cache-Control', 'public, max-age=3600');
			return await HtmlTemplateService.replyHtml(reply, BaseEmbed({
				title: locales['zh-CN'].clip,
				...(await this.htmlTemplateService.getCommonData()),
				embedCtxJson: htmlSafeJsonStringify({
					clip: _clip,
				}),
			}));
		});

		fastify.get('/embed/*', contentRoute, async (request, reply) => {
			reply.removeHeader('X-Frame-Options');

			reply.header('Cache-Control', 'public, max-age=3600');
			return await HtmlTemplateService.replyHtml(reply, BaseEmbed({
				title: locales['zh-CN'].embed,
				...(await this.htmlTemplateService.getCommonData()),
			}));
		});

		fastify.get('/_info_card_', async (request, reply) => {
			reply.removeHeader('X-Frame-Options');

			return await HtmlTemplateService.replyHtml(reply, InfoCardPage({
				version: this.config.version,
				config: this.config,
				meta: this.meta,
			}));
		});
		//#endregion

		fastify.get('/bios', async (request, reply) => {
			return await HtmlTemplateService.replyHtml(reply, BiosPage({
				instanceName: this.meta.name ?? this.config.host,
				version: this.config.version,
			}));
		});

		fastify.get('/cli', async (request, reply) => {
			return await HtmlTemplateService.replyHtml(reply, CliPage({
				instanceName: this.meta.name ?? this.config.host,
				version: this.config.version,
			}));
		});

		fastify.get('/flush', async (request, reply) => {
			let sendHeader = true;

			if (request.headers['origin']) {
				const originURL = new URL(request.headers['origin']);
				if (originURL.protocol !== 'https:') { // Clear-Site-Data only supports https
					sendHeader = false;
				}
				if (originURL.host !== configUrl.host) {
					sendHeader = false;
				}
			}

			if (sendHeader) {
				reply.header('Clear-Site-Data', '"*"');
			}
			reply.header('Set-Cookie', 'http-flush-failed=1; Path=/flush; Max-Age=60');
			return await HtmlTemplateService.replyHtml(reply, FlushPage({ instanceName: this.meta.name ?? this.config.host }));
		});

		// streamingに非WebSocketリクエストが来た場合にbase htmlをキャシュ付きで返すと、Proxy等でそのパスがキャッシュされておかしくなる
		fastify.get('/streaming', async (request, reply) => {
			reply.code(503);
			reply.header('Cache-Control', 'private, max-age=0');
		});

		// Render base html for all requests
		fastify.get('*', htmlRoute, async (request, reply) => {
			return await renderBase(reply);
		});

		fastify.setErrorHandler<FastifyError>(async (error, request, reply) => {
			const errId = randomUUID();
			this.clientLoggerService.logger.error(`Internal error occurred in ${request.routeOptions.url}: ${error.message}`, {
				path: request.routeOptions.url,
				params: request.params,
				query: request.query,
				code: error.name,
				stack: error.stack,
				id: errId,
			});
			reply.code(500);
			reply.header('Cache-Control', 'max-age=10, must-revalidate');
			return await HtmlTemplateService.replyHtml(reply, ErrorPage({
				instanceName: this.meta.name ?? this.config.host,
				code: error.code,
				id: errId,
			}));
		});

		done();
	}
}
