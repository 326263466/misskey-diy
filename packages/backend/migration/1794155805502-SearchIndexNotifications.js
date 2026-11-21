/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class SearchIndexNotifications1794155805502 {
	name = 'SearchIndexNotifications1794155805502';

	async up(queryRunner) {
		await queryRunner.query(`CREATE FUNCTION public.misskey_notify_search_index() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN
			PERFORM pg_notify('misskey_search_index', '');
			RETURN NULL;
		END $$`);
		// 通知在事务提交后发送，同一事务的重复通知由 PostgreSQL 合并。
		await queryRunner.query(`CREATE TRIGGER search_index_wakeup AFTER INSERT OR UPDATE ON search_index_job
			FOR EACH STATEMENT EXECUTE FUNCTION public.misskey_notify_search_index()`);
	}

	async down(queryRunner) {
		await queryRunner.query('DROP TRIGGER search_index_wakeup ON search_index_job');
		await queryRunner.query('DROP FUNCTION public.misskey_notify_search_index()');
	}
}
