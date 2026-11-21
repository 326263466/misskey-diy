/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class EnableTipping1793869927261 {
    name = 'EnableTipping1793869927261';

    async up(queryRunner) {
        await queryRunner.query('ALTER TABLE "user" ADD "enableTipping" boolean NOT NULL DEFAULT true');
    }

    async down(queryRunner) {
        await queryRunner.query('ALTER TABLE "user" DROP COLUMN "enableTipping"');
    }
}
