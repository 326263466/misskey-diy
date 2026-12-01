/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { NotesRepository, MiUser } from '@/models/_.js';
import type { QueryService } from '@/core/QueryService.js';
import type { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { MiNoteLike } from '@/models/NoteLike.js';
import { countNoteComments, createNoteCommentsQuery } from '@/misc/note-comments.js';

export async function paginateNoteComments(
	notesRepository: NotesRepository,
	queryService: QueryService,
	noteEntityService: NoteEntityService,
	viewer: MiUser | null,
	options: {
		noteId: string;
		page: number;
		pageSize: number;
		sort: 'newest' | 'oldest' | 'hot';
		recursive?: boolean;
		includeQuotes?: boolean;
		anchorId?: string;
	},
) {
	return notesRepository.manager.transaction('REPEATABLE READ', async manager => {
		const repository = manager.getRepository(notesRepository.target);
		const { query, scope } = createNoteCommentsQuery(repository, queryService, viewer, [options.noteId]);
		const sourceCondition = options.includeQuotes
			? '(candidate."replyId" = :commentSource OR (candidate."renoteId" = :commentSource AND (candidate.text IS NOT NULL OR candidate."fileIds" != \'{}\' OR candidate."hasPoll" = TRUE)))'
			: 'candidate."replyId" = :commentSource';
		scope.setParameters({ commentSource: options.noteId, commentPage: options.page, commentPageSize: options.pageSize, commentAnchor: options.anchorId ?? null });
		const candidates = options.recursive
			? 'SELECT id FROM comment_tree WHERE "sourceId" = :commentSource AND id <> :commentSource'
			: `SELECT candidate.id FROM visible_comments candidate INNER JOIN comment_sources source ON source.id = :commentSource WHERE ${sourceCondition}`;
		// 在可见候选集上排名，定位和翻页复用同一顺序；同一人的多个表情只计一次。
		const hotLikes = options.sort === 'hot'
			? manager.getRepository(MiNoteLike).createQueryBuilder('hotLike').select('COUNT(*)').where('hotLike.noteId = candidate.id')
			: null;
		if (hotLikes && viewer) queryService.generateBlockedUserQuery(hotLikes, viewer, 'hotLike.userId');
		if (hotLikes) scope.setParameters(hotLikes.getParameters());
		const order = hotLikes
			? `((${hotLikes.getQuery()})
				+ (SELECT COUNT(DISTINCT hot_reaction."userId") FROM note_reaction hot_reaction WHERE hot_reaction."noteId" = candidate.id)) DESC, candidate.id DESC`
			: `candidate.id ${options.sort === 'oldest' ? 'ASC' : 'DESC'}`;
		scope.addCommonTableExpression(candidates, 'comment_candidates')
			.addCommonTableExpression(`SELECT candidate.id, ROW_NUMBER() OVER (ORDER BY ${order})::integer AS position FROM comment_candidates candidate`, 'ranked_comments')
			.addCommonTableExpression(`SELECT COUNT(*)::integer AS total,
				LEAST(COALESCE((SELECT CEIL(position::numeric / :commentPageSize)::integer FROM ranked_comments WHERE id = :commentAnchor), :commentPage),
					GREATEST(1, CEIL(COUNT(*)::numeric / :commentPageSize)))::integer AS page FROM ranked_comments`, 'comment_pagination');
		const result = await scope.select('pagination.total', 'total').addSelect('pagination.page', 'page')
			.addSelect('(SELECT COUNT(*)::integer FROM comment_tree WHERE "sourceId" = :commentSource AND id <> :commentSource)', 'commentsCount')
			.addSelect(`COALESCE((SELECT jsonb_agg(id ORDER BY position) FROM ranked_comments
				WHERE position > (pagination.page - 1) * :commentPageSize AND position <= pagination.page * :commentPageSize), '[]'::jsonb)`, 'ids')
			.from('comment_pagination', 'pagination').getRawOne<{ total: number; commentsCount: number; page: number; ids: string[] }>();
		const ids = result!.ids;
		const notes = ids.length ? await query.andWhere('note.id IN (:...commentIds)', { commentIds: ids }).getMany() : [];
		const notesById = new Map(notes.map(note => [note.id, note]));
		// 列表、总数和每条评论的子回复数使用同一事务快照。
		const commentCountIds = new Set(notes.flatMap(note => [note.id, note.replyId, note.renoteId]).filter(id => id != null));
		commentCountIds.delete(options.noteId);
		const commentCounts = await countNoteComments(repository, queryService, viewer, [...commentCountIds]);
		commentCounts.set(options.noteId, result!.commentsCount);
		return {
			items: await noteEntityService.packMany(ids.flatMap(id => notesById.has(id) ? [notesById.get(id)!] : []), viewer, { commentCounts }),
			total: result!.total,
			commentsCount: result!.commentsCount,
			page: result!.page,
			pageSize: options.pageSize,
		};
	});
}
