/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class UserRemarks1794828133834 {
    name = 'UserRemarks1794828133834'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "user_remark" ("id" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "targetUserId" character varying(32) NOT NULL, "remarkName" character varying(64) NOT NULL, CONSTRAINT "PK_6a30bd90899a29acf760ee87703" PRIMARY KEY ("id")); COMMENT ON COLUMN "user_remark"."userId" IS 'The ID of author.'; COMMENT ON COLUMN "user_remark"."targetUserId" IS 'The ID of target user.'; COMMENT ON COLUMN "user_remark"."remarkName" IS 'Private short name for the target user.'`);
        await queryRunner.query(`CREATE INDEX "IDX_18f4b8a9624cf6ac5e067fa84c" ON "user_remark" ("userId", "id")`);
        await queryRunner.query(`CREATE INDEX "IDX_95eb3edf60f9268672dd1d5ccd" ON "user_remark" ("targetUserId")`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_eb3ebbf247b8951a901f7be785" ON "user_remark" ("userId", "targetUserId")`);
        await queryRunner.query(`ALTER TABLE "user_remark" ADD CONSTRAINT "FK_996942457682c1e0b191d67883a" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_remark" ADD CONSTRAINT "FK_95eb3edf60f9268672dd1d5ccda" FOREIGN KEY ("targetUserId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "user_remark"`);
    }
}
