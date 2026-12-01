/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChannelMembership1795454854931 {
	name = 'ChannelMembership1795454854931';

	async up(queryRunner) {
		await queryRunner.query('ALTER TABLE "channel" ADD "admissionPrice" integer');
		await queryRunner.query(`CREATE TABLE "channel_membership" (
			"channelId" varchar(32) NOT NULL,
			"userId" varchar(32) NOT NULL,
			"listingType" varchar(16) NOT NULL,
			CONSTRAINT "PK_channel_membership" PRIMARY KEY ("channelId", "userId", "listingType"),
			CONSTRAINT "CHK_channel_membership_type" CHECK ("listingType" IN ('exclusive', 'paid')),
			CONSTRAINT "FK_channel_membership_channel" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE,
			CONSTRAINT "FK_channel_membership_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE
		)`);
		await queryRunner.query('CREATE INDEX "IDX_channel_membership_user" ON "channel_membership" ("userId")');
	}

	async down(queryRunner) {
		await queryRunner.query('DROP TABLE "channel_membership"');
		await queryRunner.query('ALTER TABLE "channel" DROP COLUMN "admissionPrice"');
	}
}
