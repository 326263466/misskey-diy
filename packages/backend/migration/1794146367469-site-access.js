/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class SiteAccess1794146367469 {
    name = 'SiteAccess1794146367469';

    async up(queryRunner) {
        await queryRunner.query('ALTER TABLE "meta" ADD "loginRequired" boolean NOT NULL DEFAULT false');
        await queryRunner.query('UPDATE "meta" SET "loginRequired" = ("ugcVisibilityForVisitor" = \'none\')');
        await queryRunner.query('ALTER TABLE "meta" DROP COLUMN "ugcVisibilityForVisitor"');
    }

    async down(queryRunner) {
        await queryRunner.query('ALTER TABLE "meta" ADD "ugcVisibilityForVisitor" character varying(128) NOT NULL DEFAULT \'local\'');
        // all/local 已合并，回滚后公开站点使用 all，无法还原旧 local 值。
        await queryRunner.query('UPDATE "meta" SET "ugcVisibilityForVisitor" = CASE WHEN "loginRequired" THEN \'none\' ELSE \'all\' END');
        await queryRunner.query('ALTER TABLE "meta" DROP COLUMN "loginRequired"');
    }
}
