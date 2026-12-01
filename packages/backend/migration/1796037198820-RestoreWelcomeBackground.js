/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class RestoreWelcomeBackground1796037198820 {
	name = 'RestoreWelcomeBackground1796037198820';

	async up(queryRunner) {
		if (await queryRunner.hasColumn('meta', 'retiredWelcomeBackgroundImageUrl')) {
			await queryRunner.query('ALTER TABLE "meta" RENAME COLUMN "retiredWelcomeBackgroundImageUrl" TO "backgroundImageUrl"');
		} else {
			await queryRunner.query('ALTER TABLE "meta" ADD COLUMN IF NOT EXISTS "backgroundImageUrl" varchar(1024)');
		}
	}

	async down(queryRunner) {
		await queryRunner.query('ALTER TABLE "meta" RENAME COLUMN "backgroundImageUrl" TO "retiredWelcomeBackgroundImageUrl"');
	}
}
