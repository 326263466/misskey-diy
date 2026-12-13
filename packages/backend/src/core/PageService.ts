/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import { CONTENT_LIMITS } from 'misskey-js';
import { DataSource, In, Not } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { DI } from '@/di-symbols.js';
import {
	type NotesRepository,
	MiPage,
	type PagesRepository,
	MiDriveFile,
	type UsersRepository,
	MiNote,
} from '@/models/_.js';
import { bindThis } from '@/decorators.js';
import { MAX_PAGE_BLOCK_DEPTH, MAX_PAGE_BLOCKS } from '@/const.js';
import { RoleService } from '@/core/RoleService.js';
import { IdService } from '@/core/IdService.js';
import type { MiUser } from '@/models/User.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';
import { ModerationLogService } from '@/core/ModerationLogService.js';
import { MiMeta } from '@/models/Meta.js';
import { assertArticleTagsAvailable, getArticleTags, withArticleTags } from '@/misc/article-tags.js';
import { assertContentLength, assertPageTextLength, iteratePageBlocks } from '@/misc/content-limits.js';
import { isArticle } from '@/misc/article-access.js';
import { invalidCommentSettingsError, resolveCommentSettings } from '@/misc/comment-policy.js';
import type { CommentSettings } from '@/misc/comment-policy.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';

export type PageContentCheckResult = 'ok' | 'invalid' | 'tooManyBlocks';

export function checkPageContent(content: unknown[]): PageContentCheckResult {
	let count = 0;
	const walk = (blocks: unknown[], depth: number): PageContentCheckResult => {
		if (depth > MAX_PAGE_BLOCK_DEPTH) return 'tooManyBlocks';
		for (const block of blocks) {
			count++;
			if (count > MAX_PAGE_BLOCKS) return 'tooManyBlocks';
			if (typeof block !== 'object' || block === null || Array.isArray(block)) return 'invalid';
			// 最も深い位置のセクションは見出しがh7になってしまう
			if ('type' in block && block.type === 'section' && depth >= MAX_PAGE_BLOCK_DEPTH) return 'tooManyBlocks';
			if (!('children' in block) || block.children == null) continue;
			if (!Array.isArray(block.children)) return 'invalid';
			const result = walk(block.children, depth + 1);
			if (result !== 'ok') return result;
		}
		return 'ok';
	};
	return walk(content, 1);
}

function assertValidPageContent(content: unknown[]): void {
	const result = checkPageContent(content);
	if (result === 'invalid') throw new IdentifiableError('d5d17424-9781-4cdc-976e-0768d78d1c96');
	if (result === 'tooManyBlocks') throw new IdentifiableError('95fdfd37-1495-4d58-818b-eccec274f999');
}

export interface PageBody extends Partial<CommentSettings> {
	title: string;
	name: string;
	summary: string | null;
	articleCategoryId?: string | null;
	articleTags?: string[];
	content: Array<Record<string, any>>;
	variables: Array<Record<string, any>>;
	script: string;
	eyeCatchingImage?: MiDriveFile | null;
	font: 'serif' | 'sans-serif';
	alignCenter: boolean;
	hideTitleWhenPinned: boolean;
}

@Injectable()
export class PageService {
	constructor(
		@Inject(DI.db)
		private db: DataSource,

		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,

		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		private roleService: RoleService,
		private moderationLogService: ModerationLogService,
		private idService: IdService,
		private globalEventService: GlobalEventService,
	) {
	}

	@bindThis
	public async create(
		me: MiUser,
		body: PageBody,
	): Promise<MiPage> {
		const commentSettings = resolveCommentSettings(body);
		if (!commentSettings) throw new IdentifiableError(invalidCommentSettingsError.id);
		assertValidPageContent(body.content);
		assertContentLength(body.title, CONTENT_LIMITS.articleTitle);
		assertContentLength(body.summary, CONTENT_LIMITS.articleSummary);
		assertPageTextLength(body.content, CONTENT_LIMITS.articleText);
		await this.pagesRepository.findBy({
			userId: me.id,
			name: body.name,
		}).then(result => {
			if (result.length > 0) {
				throw new IdentifiableError('1a79e38e-3d83-4423-845b-a9d83ff93b61');
			}
		});

		const page = await this.db.transaction(async transaction => {
			await this.validateArticleCategory(transaction, body.articleCategoryId);
			const content = withArticleTags(body.content, body.articleTags);
			await assertArticleTagsAvailable(getArticleTags(content), transaction.getRepository(MiMeta));
			return await transaction.withRepository(this.pagesRepository).insertOne(new MiPage({
				id: this.idService.gen(),
				updatedAt: new Date(),
				title: body.title,
				name: body.name,
				summary: body.summary,
				articleCategoryId: body.articleCategoryId ?? null,
				...commentSettings,
				content,
				variables: body.variables,
				script: body.script,
				eyeCatchingImageId: body.eyeCatchingImage ? body.eyeCatchingImage.id : null,
				userId: me.id,
				visibility: 'public',
				alignCenter: body.alignCenter,
				hideTitleWhenPinned: body.hideTitleWhenPinned,
				font: body.font,
			}));
		});

		const referencedNotes = this.collectReferencedNotes(page.content);
		if (referencedNotes.length > 0) {
			await this.notesRepository.increment({ id: In(referencedNotes) }, 'pageCount', 1);
		}

		if (isArticle(page)) this.globalEventService.publishArticle(page.id);
		return page;
	}

	@bindThis
	public async update(
		me: MiUser,
		pageId: MiPage['id'],
		body: Partial<PageBody>,
	): Promise<void> {
		await this.db.transaction(async (transaction) => {
			// 分类配置和文章始终按同一顺序加锁，避免删除分类时遗留失效关联。
			await this.validateArticleCategory(transaction, body.articleCategoryId);
			const page = await transaction.findOne(MiPage, {
				where: {
					id: pageId,
				},
				lock: { mode: 'for_no_key_update' },
			});

			if (page == null) {
				throw new IdentifiableError('66aefd3c-fdb2-4a71-85ae-cc18bea85d3f');
			}
			if (page.userId !== me.id) {
				throw new IdentifiableError('d0017699-8256-46f1-aed4-bc03bed73616');
			}
			const commentSettings = resolveCommentSettings(body, page);
			if (!commentSettings) throw new IdentifiableError(invalidCommentSettingsError.id);
			assertContentLength(body.title, CONTENT_LIMITS.articleTitle, page.title);
			assertContentLength(body.summary, CONTENT_LIMITS.articleSummary, page.summary);

			if (body.name != null) {
				await transaction.findBy(MiPage, {
					id: Not(pageId),
					userId: me.id,
					name: body.name,
				}).then(result => {
					if (result.length > 0) {
						throw new IdentifiableError('d05bfe24-24b6-4ea2-a3ec-87cc9bf4daa4');
					}
				});
			}

			let content = body.content !== undefined || body.articleTags !== undefined
				? withArticleTags(body.content ?? page.content, body.articleTags, page.content) : undefined;
			if (content !== undefined && isDeepStrictEqual(content, page.content)) content = undefined;
			if (content !== undefined) {
				assertValidPageContent(content);
				assertPageTextLength(content, CONTENT_LIMITS.articleText, page.content);
				await assertArticleTagsAvailable(getArticleTags(content), transaction.getRepository(MiMeta), getArticleTags(page.content));
			}
			await transaction.update(MiPage, page.id, {
				updatedAt: new Date(),
				title: body.title,
				name: body.name,
				summary: body.summary === undefined ? page.summary : body.summary,
				articleCategoryId: body.articleCategoryId,
				...commentSettings,
				content,
				variables: body.variables,
				script: body.script,
				alignCenter: body.alignCenter,
				hideTitleWhenPinned: body.hideTitleWhenPinned,
				font: body.font,
				eyeCatchingImageId: body.eyeCatchingImage === undefined ? undefined : (body.eyeCatchingImage?.id ?? null),
			});

			if (content != null) {
				const beforeReferencedNotes = this.collectReferencedNotes(page.content);
				const afterReferencedNotes = this.collectReferencedNotes(content);

				const removedNotes = beforeReferencedNotes.filter(noteId => !afterReferencedNotes.includes(noteId));
				const addedNotes = afterReferencedNotes.filter(noteId => !beforeReferencedNotes.includes(noteId));

				if (removedNotes.length > 0) {
					await transaction.decrement(MiNote, { id: In(removedNotes) }, 'pageCount', 1);
				}
				if (addedNotes.length > 0) {
					await transaction.increment(MiNote, { id: In(addedNotes) }, 'pageCount', 1);
				}
			}
		});
		this.globalEventService.publishArticleUpdated(pageId);
	}

	@bindThis
	public async delete(me: MiUser, pageId: MiPage['id']): Promise<void> {
		// 文件引用尚未完整登记，删除内容时保留上传，避免破坏未登记的复用。
		await this.db.transaction(async (transaction) => {
			const page = await transaction.findOne(MiPage, {
				where: {
					id: pageId,
				},
				lock: { mode: 'pessimistic_write' }, // same lock level as DELETE
			});

			if (page == null) {
				throw new IdentifiableError('66aefd3c-fdb2-4a71-85ae-cc18bea85d3f');
			}

			if (!await this.roleService.isModerator(me) && page.userId !== me.id) {
				throw new IdentifiableError('d0017699-8256-46f1-aed4-bc03bed73616');
			}

			await transaction.delete(MiPage, page.id);

			if (page.userId !== me.id) {
				const user = await this.usersRepository.findOneByOrFail({ id: page.userId });
				this.moderationLogService.log(me, 'deletePage', {
					pageId: page.id,
					pageUserId: page.userId,
					pageUserUsername: user.username,
					page,
				});
			}

			const referencedNotes = this.collectReferencedNotes(page.content);
			if (referencedNotes.length > 0) {
				await transaction.decrement(MiNote, { id: In(referencedNotes) }, 'pageCount', 1);
			}
		});
		this.globalEventService.publishArticleUpdated(pageId);
	}

	private async validateArticleCategory(transaction: EntityManager, categoryId: string | null | undefined): Promise<void> {
		if (categoryId == null) return;

		const meta = await transaction.findOne(MiMeta, {
			where: {},
			order: { id: 'DESC' },
			lock: { mode: 'pessimistic_read' },
		});
		if (!meta?.articleCategories.some(category => category.id === categoryId)) {
			throw new IdentifiableError('8500efe3-a63d-402d-889d-52845f6a2b55');
		}
	}

	collectReferencedNotes(content: MiPage['content']): string[] {
		const referencingNotes = new Set<string>();
		for (const block of iteratePageBlocks(content, block => block.type === 'section')) {
			if (block.type === 'note' && typeof block.note === 'string') referencingNotes.add(block.note);
		}
		return [...referencingNotes];
	}
}
