/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class DropUserCheckinExchange1793893849485 {
	name = 'DropUserCheckinExchange1793893849485';

	async up(queryRunner) {
		await queryRunner.query(`UPDATE "user_checkin_card_batch" SET "source" = 'legacy' WHERE "source" = 'exchange'`);
		// 已扣除的积分仍保留在账本中，只移除兑换业务关联。
		await queryRunner.query(`UPDATE "wallet_transaction"
			SET "type" = 'adminAdjustment', "requestId" = NULL, "relatedId" = NULL, "pointsSpent" = NULL,
				"description" = COALESCE(NULLIF("description", ''), '历史积分支出')
			WHERE "type" = 'checkinMakeupExchange'`);
		await queryRunner.query('DROP TABLE "user_checkin_exchange"');
	}

	async down(queryRunner) {
		// 仅还原空表结构；已清除的兑换记录和关联无法恢复，积分流水及卡片数量保持不变。
		await queryRunner.query(`CREATE TABLE "user_checkin_exchange" (
			"userId" character varying(32) NOT NULL,
			"requestId" uuid NOT NULL,
			"createdAt" TIMESTAMP WITH TIME ZONE NOT NULL,
			"pointsSpent" integer NOT NULL,
			"cardsGranted" integer NOT NULL,
			CONSTRAINT "PK_user_checkin_exchange_user_request" PRIMARY KEY ("userId", "requestId"),
			CONSTRAINT "FK_user_checkin_exchange_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
		)`);
	}
}
