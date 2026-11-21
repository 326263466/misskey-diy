/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EntityManager, Repository } from 'typeorm';
import { MiNote } from '@/models/Note.js';
import type { MiUser } from '@/models/User.js';
import type { GlobalEventService } from '@/core/GlobalEventService.js';
import type { QueryService } from '@/core/QueryService.js';

export function createNoteCommentsQuery(
	notesRepository: Repository<MiNote>,
	queryService: QueryService,
	viewer: { id: MiUser['id'] } | null | undefined,
	sourceIds: MiNote['id'][],
) {
	const query = notesRepository.createQueryBuilder('note')
		.innerJoinAndSelect('note.user', 'user')
		.leftJoinAndSelect('note.reply', 'reply')
		.leftJoinAndSelect('note.renote', 'renote')
		.leftJoinAndSelect('reply.user', 'replyUser')
		.leftJoinAndSelect('renote.user', 'renoteUser');
	queryService.generateVisibilityQuery(query, viewer);
	queryService.generateBaseNoteFilteringQuery(query, viewer ?? null);
	query.andWhere('note.deletedBy IS NULL');
	queryService.generateContentVisibilityQuery(query, viewer);
	const visible = query.clone().select('note.id', 'id').addSelect('note.replyId', 'replyId')
		.addSelect('note.renoteId', 'renoteId').addSelect('note.text', 'text')
		.addSelect('note.fileIds', 'fileIds').addSelect('note.hasPoll', 'hasPoll');
	const scope = notesRepository.manager.createQueryBuilder()
		.addCommonTableExpression(visible, 'visible_comments', { materialized: false })
		.addCommonTableExpression('SELECT id FROM visible_comments WHERE id IN (:...commentSourceIds)', 'comment_sources')
		.addCommonTableExpression(`SELECT candidate."replyId" AS "sourceId", candidate.id FROM visible_comments candidate
			INNER JOIN comment_sources source ON source.id = candidate."replyId"
			UNION SELECT parent."sourceId", candidate.id FROM visible_comments candidate
			INNER JOIN comment_tree parent ON candidate."replyId" = parent.id`, 'comment_tree', { recursive: true })
		.setParameters({ ...visible.getParameters(), commentSourceIds: sourceIds });
	return { query, scope };
}

export async function countNoteComments(
	notesRepository: Repository<MiNote>,
	queryService: QueryService,
	viewer: { id: MiUser['id'] } | null | undefined,
	sourceIds: MiNote['id'][],
): Promise<Map<MiNote['id'], number>> {
	const counts = new Map(sourceIds.map(id => [id, 0]));
	if (counts.size === 0) return counts;
	const { scope } = createNoteCommentsQuery(notesRepository, queryService, viewer, [...counts.keys()]);
	const rows = await scope.select('tree."sourceId"', 'id').addSelect('COUNT(*)::integer', 'total')
		.from('comment_tree', 'tree').where('tree.id <> tree."sourceId"')
		.groupBy('tree."sourceId"').getRawMany<{ id: string; total: number }>();
	for (const row of rows) counts.set(row.id, Number(row.total));
	return counts;
}

export async function getNoteReplyAncestors(notesRepository: Repository<MiNote>, replyId: string): Promise<MiNote[]> {
	const rows = await notesRepository.query<MiNote[]>(`
		WITH RECURSIVE ancestors AS (
			SELECT id, "replyId" FROM note WHERE id = $1
			UNION
			SELECT n.id, n."replyId" FROM note n INNER JOIN ancestors a ON n.id = a."replyId"
		)
		SELECT n.* FROM note n INNER JOIN ancestors a ON n.id = a.id
	`, [replyId]);
	return rows.map(row => notesRepository.create(row));
}

export async function lockNoteReplyAncestors(transaction: EntityManager, noteId: string): Promise<MiNote[]> {
	const repository = transaction.getRepository(MiNote);
	const ancestors = await getNoteReplyAncestors(repository, noteId);
	if (ancestors.length === 0) return [];
	const byId = new Map(ancestors.map(note => [note.id, note]));
	const orderedIds: string[] = [];
	const visited = new Set<string>();
	let current = byId.get(noteId);
	while (current != null && !visited.has(current.id)) {
		visited.add(current.id);
		orderedIds.push(current.id);
		current = current.replyId == null ? undefined : byId.get(current.replyId);
	}
	orderedIds.reverse();
	// 先锁根再锁子级，远端回复的时间戳早于根帖子时也保持创建与删除的锁顺序。
	const rows = await transaction.query<MiNote[]>('SELECT * FROM note WHERE id = ANY($1::varchar[]) ORDER BY array_position($1::varchar[], id) FOR UPDATE', [orderedIds]);
	return rows.map(row => repository.create(row));
}

export async function notifyNoteReplied(notesRepository: Repository<MiNote>, events: GlobalEventService, note: MiNote): Promise<void> {
	if (note.replyId == null) return;
	for (const ancestor of await getNoteReplyAncestors(notesRepository, note.replyId)) {
		if (ancestor.id !== note.replyId) events.publishNoteStream(ancestor, 'replied', { noteId: note.id });
	}
}
