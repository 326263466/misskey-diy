/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class AddPromotionBannerMeta1796734289206 {
	name = 'AddPromotionBannerMeta1796734289206';

	async up(queryRunner) {
		await queryRunner.query(`ALTER TABLE "meta" ADD "appDownloadUrl" character varying(1024)`);
		await queryRunner.query(`ALTER TABLE "meta" ADD "communityGroupChatRoomId" character varying(128)`);
	}

	async down(queryRunner) {
		await queryRunner.query(`ALTER TABLE "meta" DROP COLUMN "communityGroupChatRoomId"`);
		await queryRunner.query(`ALTER TABLE "meta" DROP COLUMN "appDownloadUrl"`);
	}
}
