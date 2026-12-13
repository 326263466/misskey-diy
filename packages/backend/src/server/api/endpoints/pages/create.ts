/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { CONTENT_LIMITS } from 'misskey-js';
import { contentTooLongError } from '@/misc/content-limits.js';
import { commentPolicyParams, invalidCommentSettingsError } from '@/misc/comment-policy.js';
import { Inject, Injectable } from '@nestjs/common';
import type { DriveFilesRepository, MiDriveFile, PagesRepository } from '@/models/_.js';
import { articleCategoryIdSchema, pageNameSchema } from '@/models/Page.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { DI } from '@/di-symbols.js';
import { PageService } from '@/core/PageService.js';
import { MAX_PAGE_BLOCKS } from '@/const.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';
import { newArticleTagsSchema, invalidArticleTagsErrorId } from '@/misc/article-tags.js';
import { ApiError } from '../../error.js';

export const meta = {
	tags: ['pages'],

	requireCredential: true,

	prohibitMoved: true,

	kind: 'write:pages',

	limit: {
		duration: ms('1hour'),
		max: 10,
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'Page',
	},

	errors: {
		invalidCommentSettings: { ...invalidCommentSettingsError, id: '4e52235c-5623-4cfa-81e6-d6a2b15f5778' },
		contentTooLong: { ...contentTooLongError, id: '2b8c3e94-43cc-48f2-bcb0-29bafac9cf14' },
		invalidArticleTags: {
			message: 'Article tags must contain at most three distinct configured tags of up to 10 characters.',
			code: 'INVALID_ARTICLE_TAGS',
			id: '39b70c21-e24c-4bd6-b4c6-799a2a12269d',
		},
		noSuchArticleCategory: {
			message: 'No such article category.',
			code: 'NO_SUCH_ARTICLE_CATEGORY',
			id: '29a99021-9d59-47d5-841a-ad8aa386328b',
		},
		noSuchFile: {
			message: 'No such file.',
			code: 'NO_SUCH_FILE',
			id: 'b7b97489-0f66-4b12-a5ff-b21bd63f6e1c',
		},
		nameAlreadyExists: {
			message: 'Specified name already exists.',
			code: 'NAME_ALREADY_EXISTS',
			id: '4650348e-301c-499a-83c9-6aa988c66bc1',
		},
		tooManyBlocks: {
			message: 'The page has too many blocks or they are nested too deeply.',
			code: 'TOO_MANY_BLOCKS',
			id: '882bec8b-adc7-4e73-898e-ece40be6a00a',
		},
		invalidContent: {
			message: 'The page content is invalid.',
			code: 'INVALID_CONTENT',
			id: 'eb2230d1-2f65-4bdf-9c18-c40b9ede4216',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...commentPolicyParams,
		articleCategoryId: { ...articleCategoryIdSchema, nullable: true },
		articleTags: newArticleTagsSchema,
		title: { type: 'string', maxLength: CONTENT_LIMITS.articleTitle },
		name: { ...pageNameSchema, minLength: 1 },
		summary: { type: 'string', nullable: true, maxLength: CONTENT_LIMITS.articleSummary },
		content: { type: 'array', maxItems: MAX_PAGE_BLOCKS, items: {
			type: 'object', additionalProperties: true,
		} },
		variables: { type: 'array', items: {
			type: 'object', additionalProperties: true,
		} },
		script: { type: 'string' },
		eyeCatchingImageId: { type: 'string', format: 'misskey:id', nullable: true },
		font: { type: 'string', enum: ['serif', 'sans-serif'], default: 'sans-serif' },
		alignCenter: { type: 'boolean', default: false },
		hideTitleWhenPinned: { type: 'boolean', default: false },
	},
	required: ['title', 'name', 'content', 'variables', 'script'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private pageService: PageService,
		private pageEntityService: PageEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			let eyeCatchingImage: MiDriveFile | null = null;
			if (ps.eyeCatchingImageId != null) {
				eyeCatchingImage = await this.driveFilesRepository.findOneBy({
					id: ps.eyeCatchingImageId,
					userId: me.id,
				});

				if (eyeCatchingImage == null) {
					throw new ApiError(meta.errors.noSuchFile);
				}
			}

			await this.pagesRepository.findBy({
				userId: me.id,
				name: ps.name,
			}).then(result => {
				if (result.length > 0) {
					throw new ApiError(meta.errors.nameAlreadyExists);
				}
			});

			try {
				const page = await this.pageService.create(me, {
					...ps,
					eyeCatchingImage,
					summary: ps.summary ?? null,
				});

				return await this.pageEntityService.pack(page);
			} catch (err) {
				if (err instanceof IdentifiableError && err.id === invalidCommentSettingsError.id) throw new ApiError(meta.errors.invalidCommentSettings);
				if (err instanceof IdentifiableError && err.id === contentTooLongError.id) throw new ApiError(meta.errors.contentTooLong);
				if (err instanceof IdentifiableError && err.id === invalidArticleTagsErrorId) {
					throw new ApiError(meta.errors.invalidArticleTags);
				}
				if (err instanceof IdentifiableError && err.id === '8500efe3-a63d-402d-889d-52845f6a2b55') {
					throw new ApiError(meta.errors.noSuchArticleCategory);
				}
				if (err instanceof IdentifiableError && err.id === '1a79e38e-3d83-4423-845b-a9d83ff93b61') {
					throw new ApiError(meta.errors.nameAlreadyExists);
				}
				if (err instanceof IdentifiableError && err.id === '95fdfd37-1495-4d58-818b-eccec274f999') {
					throw new ApiError(meta.errors.tooManyBlocks);
				}
				if (err instanceof IdentifiableError && err.id === 'd5d17424-9781-4cdc-976e-0768d78d1c96') {
					throw new ApiError(meta.errors.invalidContent);
				}
				throw err;
			}
		});
	}
}
