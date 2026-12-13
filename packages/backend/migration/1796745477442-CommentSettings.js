/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class CommentSettings1796745477442 {
	name = 'CommentSettings1796745477442';

	async up(queryRunner) {
		for (const table of ['note', 'page', 'note_draft']) {
			await queryRunner.query(`ALTER TABLE "${table}"
				ADD "commentPolicy" character varying(16) NOT NULL DEFAULT 'everyone',
				ADD "commentMinFollowDays" smallint NOT NULL DEFAULT 0,
				ADD CONSTRAINT "CHK_${table}_comment_settings" CHECK (
					"commentPolicy" IN ('everyone', 'followers', 'mutuals', 'closed')
					AND "commentMinFollowDays" BETWEEN 0 AND 365
					AND ("commentPolicy" = 'followers' OR "commentMinFollowDays" = 0)
				)`);
		}
	}

	async down(queryRunner) {
		for (const table of ['note_draft', 'page', 'note']) {
			await queryRunner.query(`ALTER TABLE "${table}"
				DROP CONSTRAINT "CHK_${table}_comment_settings",
				DROP COLUMN "commentMinFollowDays", DROP COLUMN "commentPolicy"`);
		}
	}
}
