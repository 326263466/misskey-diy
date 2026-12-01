/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class RemoveWelcomePageOptions1795945812348 {
	name = 'RemoveWelcomePageOptions1795945812348';

	async up(queryRunner) {
		await queryRunner.query('ALTER TABLE "meta" RENAME COLUMN "backgroundImageUrl" TO "retiredWelcomeBackgroundImageUrl"');
		await queryRunner.query('ALTER TABLE "meta" DROP COLUMN "clientOptions"');
	}

	async down(queryRunner) {
		if (await queryRunner.hasColumn('meta', 'retiredWelcomeBackgroundImageUrl')) {
			await queryRunner.query('ALTER TABLE "meta" RENAME COLUMN "retiredWelcomeBackgroundImageUrl" TO "backgroundImageUrl"');
		} else {
			await queryRunner.query('ALTER TABLE "meta" ADD COLUMN IF NOT EXISTS "backgroundImageUrl" varchar(1024)');
		}
		await queryRunner.query(`ALTER TABLE "meta" ADD "clientOptions" jsonb NOT NULL DEFAULT '{}'`);
	}
}
