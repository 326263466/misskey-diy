/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class RemoveProductUnit1793710104618 {
    name = 'RemoveProductUnit1793710104618';

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "unit"`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "product" ADD "unit" character varying(8) NOT NULL DEFAULT '份'`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "unit" DROP DEFAULT`);
    }
}
