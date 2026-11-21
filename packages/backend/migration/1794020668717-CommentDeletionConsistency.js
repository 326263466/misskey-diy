/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class CommentDeletionConsistency1794020668717 {
	name = 'CommentDeletionConsistency1794020668717';

	async up(queryRunner) {
		await queryRunner.query('LOCK TABLE note, article_comment IN SHARE ROW EXCLUSIVE MODE');
		// 清理已经标记删除的旧评论及其全部后代，不把子评论重新挂到顶层。
		await queryRunner.query(`WITH RECURSIVE deleted_comments AS (
			SELECT id FROM article_comment WHERE "isDeleted" = TRUE
			UNION SELECT child.id FROM article_comment child INNER JOIN deleted_comments parent ON child."replyId" = parent.id
		) DELETE FROM article_comment WHERE id IN (SELECT id FROM deleted_comments)`);
		await queryRunner.query('ALTER TABLE article_comment DROP CONSTRAINT "FK_article_comment_reply"');
		await queryRunner.query('ALTER TABLE article_comment ADD CONSTRAINT "FK_article_comment_reply" FOREIGN KEY ("replyId") REFERENCES article_comment(id) ON DELETE CASCADE ON UPDATE NO ACTION');

		const deletedNotes = await queryRunner.query(`WITH RECURSIVE deleted_notes AS (
			SELECT id FROM note WHERE "deletedBy" IS NOT NULL OR "threadId" LIKE 'reply-hidden:deleted:%'
			UNION SELECT child.id FROM note child INNER JOIN deleted_notes parent ON child."replyId" = parent.id
		), removed AS (
			DELETE FROM note WHERE id IN (SELECT id FROM deleted_notes) RETURNING "userId", "renoteId"
		) SELECT "userId", "renoteId" FROM removed`);
		if (deletedNotes.length > 0) {
			const authorIds = [...new Set(deletedNotes.map(note => note.userId))];
			const renoteIds = [...new Set(deletedNotes.flatMap(note => note.renoteId == null ? [] : [note.renoteId]))];
			await queryRunner.query(`UPDATE "user" u SET "notesCount" = (
				SELECT COUNT(*) FROM note n WHERE n."userId" = u.id
			) WHERE u.id = ANY($1::varchar[])`, [authorIds]);
			if (renoteIds.length > 0) {
				await queryRunner.query(`UPDATE note original SET "renoteCount" = (
					SELECT COUNT(*) FROM note n INNER JOIN "user" author ON author.id = n."userId"
					WHERE n."renoteId" = original.id AND n."renoteUserId" IS DISTINCT FROM n."userId" AND NOT author."isBot"
				) WHERE original.id = ANY($1::varchar[])`, [renoteIds]);
			}
		}
		// 旧计数可能只包含直接回复，也可能仍计入删除占位；按幸存完整子树重算。
		await queryRunner.query(`WITH RECURSIVE replies AS (
			SELECT "replyId" AS ancestor, id FROM note WHERE "replyId" IS NOT NULL
			UNION SELECT parent.ancestor, child.id FROM note child INNER JOIN replies parent ON child."replyId" = parent.id
		), totals AS (
			SELECT ancestor, COUNT(*)::integer AS total FROM replies WHERE id <> ancestor GROUP BY ancestor
		), counts AS (
			SELECT n.id, COALESCE(t.total, 0) AS total FROM note n LEFT JOIN totals t ON t.ancestor = n.id
		) UPDATE note n SET "repliesCount" = counts.total FROM counts
		WHERE n.id = counts.id AND n."repliesCount" <> counts.total`);
	}

	async down(queryRunner) {
		// 已删除的正文与互动不恢复，回滚只恢复外键规则，避免重新暴露删除内容。
		await queryRunner.query('ALTER TABLE article_comment DROP CONSTRAINT "FK_article_comment_reply"');
		await queryRunner.query('ALTER TABLE article_comment ADD CONSTRAINT "FK_article_comment_reply" FOREIGN KEY ("replyId") REFERENCES article_comment(id) ON DELETE SET NULL ON UPDATE NO ACTION');
	}
}
