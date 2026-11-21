/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

const noteSearchFields = ['text', 'userId', 'userHost', 'channelId', 'visibility', 'visibleUserIds', 'threadId', 'deletedBy', 'repliesCount', 'renoteCount', 'reactions'];

export class RemoveContentWarning1794315158854 {
	name = 'RemoveContentWarning1794315158854';

	async replaceTriggers(queryRunner, legacy) {
		// The drive-file lifecycle was removed by a later migration. Do not reinstall it.
		const [functions] = await queryRunner.query(`SELECT
			to_regprocedure('drive_file_source_trigger()') IS NOT NULL AS drive,
			to_regprocedure('public.misskey_enqueue_search_index()') IS NOT NULL AS search`);
		for (const table of ['note', 'note_draft']) {
			await queryRunner.query(`DROP TRIGGER IF EXISTS drive_file_source_write ON "${table}"`);
			await queryRunner.query(`DROP TRIGGER IF EXISTS drive_file_source_delete ON "${table}"`);
			if (functions.drive) {
				const fields = ['fileIds', 'text', ...(legacy ? ['cw'] : [])];
				await queryRunner.query(`CREATE TRIGGER drive_file_source_write AFTER INSERT OR UPDATE OF "id", ${fields.map(field => `"${field}"`).join(', ')} ON "${table}"
					FOR EACH ROW EXECUTE FUNCTION drive_file_source_trigger('id', '${fields.join(',')}')`);
				await queryRunner.query(`CREATE TRIGGER drive_file_source_delete AFTER DELETE ON "${table}"
					FOR EACH ROW EXECUTE FUNCTION drive_file_source_trigger('id', '${fields.join(',')}')`);
			}
		}
		await queryRunner.query('DROP TRIGGER IF EXISTS search_index_change ON "note"');
		if (functions.search) {
			const fields = [...noteSearchFields, ...(legacy ? ['cw'] : [])];
			await queryRunner.query(`CREATE TRIGGER search_index_change AFTER INSERT OR DELETE OR UPDATE OF ${fields.map(field => `"${field}"`).join(', ')} ON "note"
				FOR EACH ROW EXECUTE FUNCTION public.misskey_enqueue_search_index('notes', 'id')`);
		}
	}

	async up(queryRunner) {
		// Stabilize the content snapshot until both column removals commit.
		await queryRunner.query('LOCK TABLE "note", "note_draft" IN ACCESS EXCLUSIVE MODE');
		// Keep only affected rows for rollback. Cascades honor subsequent note/draft deletion.
		for (const table of ['note', 'note_draft']) {
			await queryRunner.query(`CREATE TABLE "migration_1794315158854_${table}" (
				"id" character varying(32) PRIMARY KEY REFERENCES "${table}"("id") ON DELETE CASCADE,
				"originalWarning" character varying(512) NOT NULL,
				"originalText" text,
				"mergedText" text NOT NULL
			)`);
			await queryRunner.query(`INSERT INTO "migration_1794315158854_${table}" ("id", "originalWarning", "originalText", "mergedText")
				SELECT "id", "cw", "text", CASE
					WHEN "cw" = '' THEN COALESCE("text", '')
					WHEN "text" IS NULL OR "text" = '' THEN "cw"
					ELSE "cw" || chr(10) || chr(10) || "text"
				END FROM "${table}" WHERE "cw" IS NOT NULL`);
		}
		// Replace UPDATE OF dependencies before dropping the columns. Keeping the triggers
		// active during conversion refreshes attachment references and the search outbox.
		await this.replaceTriggers(queryRunner, false);
		for (const table of ['note', 'note_draft']) {
			await queryRunner.query(`UPDATE "${table}" AS source SET "text" = saved."mergedText"
				FROM "migration_1794315158854_${table}" AS saved WHERE source."id" = saved."id"`);
			await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "cw"`);
		}
	}

	async down(queryRunner) {
		for (const table of ['note', 'note_draft']) {
			await queryRunner.query(`ALTER TABLE "${table}" ADD "cw" character varying(512)`);
		}
		await this.replaceTriggers(queryRunner, true);
		for (const table of ['note', 'note_draft']) {
			// Do not overwrite content edited after the migration. Such rows remain visible
			// ordinary text, while untouched rows recover the exact original field values.
			await queryRunner.query(`UPDATE "${table}" AS source SET "text" = saved."originalText", "cw" = saved."originalWarning"
				FROM "migration_1794315158854_${table}" AS saved
				WHERE source."id" = saved."id" AND source."text" IS NOT DISTINCT FROM saved."mergedText"`);
			await queryRunner.query(`DROP TABLE "migration_1794315158854_${table}"`);
		}
	}
}
