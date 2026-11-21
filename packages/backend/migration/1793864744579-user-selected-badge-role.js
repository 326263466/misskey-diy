/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class UserSelectedBadgeRole1793864744579 {
    name = 'UserSelectedBadgeRole1793864744579';

    async up(queryRunner) {
        await queryRunner.query('ALTER TABLE "user_profile" ADD "selectedBadgeRoleId" character varying(32)');
        await queryRunner.query('ALTER TABLE "user_profile" ADD "badgeRoleSelectionMade" boolean NOT NULL DEFAULT false');
    }

    async down(queryRunner) {
        await queryRunner.query('ALTER TABLE "user_profile" DROP COLUMN "badgeRoleSelectionMade"');
        await queryRunner.query('ALTER TABLE "user_profile" DROP COLUMN "selectedBadgeRoleId"');
    }
}
