# TypeORM / migration 模式

Misskey backend 使用 TypeORM 1 + PostgreSQL。本文汇总实体定义与 migration 的关系，以及 migration 中可能遇到的复杂情况。

## 模型 / Repository

- 实体: `packages/backend/src/models/<Name>.ts` (`@Entity` + `@Column`)
- 通过经 DI 注入的 Repository 访问 (`@Inject(DI.notesRepository)` 等) → [nestjs-di.md](nestjs-di.md)

实体中的 `@Column` / `@Entity` / `@Index` 变更必须与 migration 的 DDL 一致。`pnpm --filter backend check-migrations` 会检测实体与 migration 的不一致 ([scripts/check_migrations_clean.js](../../../../../packages/backend/scripts/check_migrations_clean.js))。

## migration 文件结构

每个 `packages/backend/migration/{unixMs}-{descriptive-name}.js` 文件都使用 ESM JS。最小形式:

```js
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class PascalCaseName1234567890123 {
    name = 'PascalCaseName1234567890123'

    async up(queryRunner) {
        await queryRunner.query(`...`);
    }

    async down(queryRunner) {
        await queryRunner.query(`...`);  // 完整撤销 up
    }
}
```

详细步骤参阅 [tasks/creating-migration.md](../tasks/creating-migration.md)。**绝对禁止编辑已合并的 migration**。

## CONCURRENTLY (CREATE INDEX CONCURRENTLY) 的处理

对大型表执行 `CREATE INDEX` 可能在生产环境造成长时间锁定。使用 `CONCURRENTLY` 执行时，必须在 migration class 中 **指示“此 migration 不开启 transaction”**。因为 PostgreSQL 不允许在 transaction 中执行 `CREATE INDEX CONCURRENTLY`。

参考实现: [migration/1745378064470-composite-note-index.js](../../../../../packages/backend/migration/1745378064470-composite-note-index.js)

```js
const isConcurrentIndexMigrationEnabled = process.env.MISSKEY_MIGRATION_CREATE_INDEX_CONCURRENTLY === '1';

export class CompositeNoteIndex1745378064470 {
    name = 'CompositeNoteIndex1745378064470';
    transaction = isConcurrentIndexMigrationEnabled ? false : undefined;

    async up(queryRunner) {
        const concurrently = isConcurrentIndexMigrationEnabled;
        if (concurrently) {
            // CREATE INDEX CONCURRENTLY ...
        } else {
            // CREATE INDEX ...
        }
    }

    async down(queryRunner) {
        // 同样通过环境变量判断分支
    }
}
```

要点:

- **`transaction = isConcurrentIndexMigrationEnabled ? false : undefined;`** 是必需的。未设置时，`CREATE INDEX CONCURRENTLY` 会在 transaction 中执行，并因 `ERROR: CREATE INDEX CONCURRENTLY cannot run inside a transaction block` 失败
- 环境变量 `MISSKEY_MIGRATION_CREATE_INDEX_CONCURRENTLY=1` 默认 OFF。OFF 时必须采用普通 `CREATE INDEX` (在 transaction 中)。`up`/`down` 都必须通过环境变量判断分支
- `ormconfig.js` 的 `migrationsTransactionMode` **通过环境变量切换**: 仅在 `MISSKEY_MIGRATION_CREATE_INDEX_CONCURRENTLY=1` 时为 `'each'`，未设置时为 `'all'` (将全部 migration 包裹在 1 个 transaction 中) ([ormconfig.js](../../../../../packages/backend/ormconfig.js) 的 `migrationsTransactionMode`)。通常以 `'all'` 为前提

## migration 复杂情况汇总

将 `migration:generate` / 手写时都容易出错的模式按“**为什么危险 → up 形式 → down 策略 → 参考实现**”整理。

共同原则: `down()` 是对 `up()` 的 **完整撤销**。以下许多情况无法通过“简单的反向 SQL”恢复。

### 1. 新增 NOT NULL 列

**为什么危险**: 对已有记录的表新增 `NOT NULL` 列但不带 `DEFAULT` 时，无法填充既有记录，导致 `ALTER TABLE` 失败。

- **可以使用默认值时** — 添加 `DEFAULT` 后只需 1 条语句。这是最常见的方式

  ```js
  // up
  await queryRunner.query(`ALTER TABLE "note_draft" ADD "isActuallyScheduled" boolean NOT NULL DEFAULT false`);
  // down
  await queryRunner.query(`ALTER TABLE "note_draft" DROP COLUMN "isActuallyScheduled"`);
  ```

  参考: [migration/1758677617888-scheduled-post.js](../../../../../packages/backend/migration/1758677617888-scheduled-post.js)

- **需要填入逐行计算的值 / 之后移除默认值时** — 分为 3 步: ①以 nullable 新增 → ②通过 `UPDATE` 回填 (参阅情况 3) → ③`ALTER COLUMN ... SET NOT NULL`。`down` 使用 `DROP COLUMN` 即可。注意大型表的第 ② 步 `UPDATE` 和第 ③ 步 `SET NOT NULL` (扫描全部记录) 都可能造成长时间锁定

**补充:** 实体中添加 `@Column({ default: ... })` 后，`migration:generate` 会生成带 `DEFAULT` 的 DDL。如果应用运行时总会填入值，不需要 DB 默认值，也可以在生成后手动移除 `DEFAULT` 子句 (既有 migration 中两种风格都有)。

### 2. 新增・修改 enum 类型的值

**为什么危险**: PostgreSQL 的 enum **无法删除值** (`ALTER TYPE ... DROP VALUE` 不存在)，因此无法直接撤销 `ADD VALUE` 变更。此外，Misskey 默认将全部 migration 放入 1 个事务 (`migrationsTransactionMode: 'all'`)，因此在同一事务中使用 `ADD VALUE` 新增的值也会报错。为此，TypeORM `migration:generate` 会生成 **“rename 旧类型 → CREATE 新类型 → ALTER 列为新类型 (USING 转换) → DROP 旧类型”** 的可撤销流程。手写时也要遵循此形式。

```js
// up: 新增值 'app' 的示例 (切换到包含新值的类型)
await queryRunner.query(`ALTER TYPE "public"."notification_type_enum" RENAME TO "notification_type_enum_old"`);
await queryRunner.query(`CREATE TYPE "public"."notification_type_enum" AS ENUM('follow', 'mention', /* ... */ 'app')`);
await queryRunner.query(`ALTER TABLE "notification" ALTER COLUMN "type" TYPE "public"."notification_type_enum" USING "type"::"text"::"public"."notification_type_enum"`);
await queryRunner.query(`DROP TYPE "public"."notification_type_enum_old"`);
```

```js
// down: 通过相同步骤恢复为不包含新值的旧值集合
await queryRunner.query(`ALTER TYPE "public"."notification_type_enum" RENAME TO "notification_type_enum_old"`);
await queryRunner.query(`CREATE TYPE "public"."notification_type_enum" AS ENUM('follow', 'mention', /* ... 不包含 'app' ... */)`);
await queryRunner.query(`ALTER TABLE "notification" ALTER COLUMN "type" TYPE "public"."notification_type_enum" USING "type"::"text"::"public"."notification_type_enum"`);
await queryRunner.query(`DROP TYPE "public"."notification_type_enum_old"`);
```

要点: ①列有默认值时，在 ALTER 前插入 `DROP DEFAULT`，ALTER 后插入 `SET DEFAULT`。②数组列 (`mutingNotificationTypes` 等) 使用 `TYPE "..."[] USING "col"::"text"::"..."[]` 进行数组转换。③**`down` 的陷阱**: 既有记录使用了待删除值时，`USING` 转换会因“该 enum 中不存在此值”失败。仅新增值后立即撤销是安全的，但运行后再撤销已被使用的值本质上有风险 — 这种情况下，应在 down 中先通过 `UPDATE ... SET "type" = '<代替値>' WHERE "type" = '<消す値>'` 替换这些值后再转换。

参考: [migration/1674118260469-achievement.js](../../../../../packages/backend/migration/1674118260469-achievement.js) (rename/recreate 的完整 up/down)。新建类型见 [migration/1580276619901-v12-10.js](../../../../../packages/backend/migration/1580276619901-v12-10.js)。

### 3. 数据迁移 (UPDATE 回填)

**为什么危险**: migration 中的 `UPDATE` 可能影响生产环境的全部记录。大量记录可能造成长时间锁定・事务膨胀。

- 只是填入默认值时，使用 `UPDATE ... WHERE col IS NULL` 保持幂等。确保多次执行也安全
- 基本原则是避免更新大型表的全部记录。确有必要时，如同 CONCURRENTLY 一样考虑分批处理或独立运行，并在 PR 中讨论
- 无法通过 `down` 恢复原值的数据迁移 (丢失信息的转换)，必须在 `down` 注释中明确无法恢复，至少撤销模式变更

```js
// up: 新增 nullable → 回填 → 设为 NOT NULL
await queryRunner.query(`ALTER TABLE "user_profile" ADD "github" boolean`);
await queryRunner.query(`UPDATE "user_profile" SET "github" = FALSE WHERE "github" IS NULL`);
await queryRunner.query(`ALTER TABLE "user_profile" ALTER COLUMN "github" SET NOT NULL`);
```

### 4. JSONB / 数组列的默认值

**为什么危险**: 默认值字面量格式错误时，会与 `migration:generate` 输出不一致，造成风格差异。应采用已使用过的格式。

```js
await queryRunner.query(`ALTER TABLE "user_profile" ADD "room" jsonb NOT NULL DEFAULT '{}'`);          // 对象
await queryRunner.query(`ALTER TABLE "bubble_game_record" ADD "logs" jsonb NOT NULL DEFAULT '[]'`);     // 数组(JSON)
await queryRunner.query(`ALTER TABLE "meta" ADD "pinnedUsers" character varying(256) array NOT NULL DEFAULT '{}'::varchar[]`); // PG 数组类型
```

参考: [migration/1565634203341-room.js](../../../../../packages/backend/migration/1565634203341-room.js)、[migration/1704959805077-bubble-game-record.js](../../../../../packages/backend/migration/1704959805077-bubble-game-record.js)、[migration/1557476068003-PinnedUsers.js](../../../../../packages/backend/migration/1557476068003-PinnedUsers.js)。`down` 都使用 `DROP COLUMN`。

### 5. 安全的 DROP 与 COMMENT

- **DROP 的幂等性**: 目标可能因情况不同而不存在的 DROP 应添加 `IF EXISTS` (`DROP INDEX IF EXISTS "..."`)。不过，`migration:generate` 通常会输出不带 `IF EXISTS` 的原始 DDL，因此只有确定“有条件地存在”时才手动添加 (随意添加会掩盖本应检测到的不一致)
- **COMMENT ON COLUMN**: Misskey 惯例会对 denormalize 的列添加 `'[Denormalized]'` 注释。根据实体中的 `@Column({ comment: '[Denormalized]' })`，`migration:generate` 会生成 `COMMENT ON COLUMN`。`up` 中添加后，`down` 也必须对称编写

  ```js
  await queryRunner.query(`COMMENT ON COLUMN "note"."renoteChannelId" IS '[Denormalized]'`);
  ```

  参考: [migration/1761569941833-add-channel-muting.js](../../../../../packages/backend/migration/1761569941833-add-channel-muting.js)

### 6. 列重命名

`migration:generate` 容易将实体属性名变更理解为 **“DROP 旧列 + ADD 新列”**，这会 **删除数据**。若意图是重命名，应舍弃生成 SQL，手动改为 `ALTER TABLE "t" RENAME COLUMN "old" TO "new"` (down 反向执行)。不要盲目使用生成结果。
