/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChannelListingType1795453048246 {
    name = 'ChannelListingType1795453048246'

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "channel" ADD "listingType" character varying(16) NOT NULL DEFAULT 'free'`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "channel" DROP COLUMN "listingType"`);
    }
}
