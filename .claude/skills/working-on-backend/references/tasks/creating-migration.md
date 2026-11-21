# 创建 DB migration

在 `packages/backend/migration/` 中新增 TypeORM 迁移的步骤。

## 基本前提 (绝对 NG)

- **不要编辑已经合并 (develop / master) 的迁移文件** ([AGENTS.md](../../../../../AGENTS.md))。修改生产环境历史会造成严重的数据不一致。模式变更 **始终使用新时间戳创建新文件**
- 不要事后修改文件名的时间戳部分 (会破坏顺序)
- 不要修改已合并 migration 的 `up()` / `down()` 主体 (即使是“明显的错误”，也必须通过新 migration 抵消)

---

## 决定使用哪种方式

| 情况 | 方式 |
|---|---|
| 实体 (`packages/backend/src/models/*.ts`) 先通过 `@Column` / `@Index` / `@Entity` 等修改，再从差异自动生成 | `typeorm migration:generate` (本文的 "A. 从差异自动生成") |
| 手写 SQL / 数据迁移 / `CREATE INDEX CONCURRENTLY` 等无法用实体差异表达的变更 | 通过 `typeorm migration:create` 创建空模板 (本文的 "B. 创建空模板") |

不确定时，原则上 **先修改实体 → `migration:generate`**。既有 migration (`packages/backend/migration/*.js`) 几乎全部是 `queryRunner.query(\`SQL...\`)` 形式的 raw SQL，所以 CLI 输出与手写都能保持风格一致。

---

## 公共: 类命名规则

- 文件名: `packages/backend/migration/{unixMs}-{descriptive-name}.js` (扩展名 `.js`)
- 文件名的 `descriptive-name` 在既有历史中混用 (PascalCase / camelCase / kebab-case)，只要是表达变更的单个英文名称即可
- **类名为 PascalCase + 13 位时间戳** (例: `class BirthdayIndex1767169026317`)
- **`name` 属性与类名使用完全相同的字符串** (`name = 'BirthdayIndex1767169026317'`)

```js
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class PascalCaseName1234567890123 {
    name = 'PascalCaseName1234567890123'

    async up(queryRunner) {
        // 正向迁移
    }

    async down(queryRunner) {
        // 完整撤销 up
    }
}
```

---

## A. 从实体差异自动生成

```bash
# 可以从仓库根目录执行。--filter backend exec 会将 cwd 切换到 packages/backend，
# 因此输出路径 migration/<PascalName> 和 -d ormconfig.js 均相对于 packages/backend/ 解析
pnpm --filter backend exec typeorm migration:generate -d ormconfig.js -o --esm migration/<PascalName>
```

**与 [Backend 指南](../../../../../docs/contributing/backend.md#migration-创建方法) 相同的步骤**: 不使用 `pnpm dlx typeorm ...`。`dlx` 会临时下载包，版本可能与 backend 依赖不一致。`pnpm --filter backend exec typeorm` 使用工作区已安装的 typeorm。

**关于 `-o --esm`**: `-o` (`--outputJs`) 是“输出 JS 而非 TS”的选项，`--esm` 是“以 ESM 格式 (`export class ...`) 输出”的选项。Misskey 的既有 migration 全部是 ESM JS，因此 **两个选项都必需**。省略 `--esm` 会生成 CommonJS 格式的 JS，风格不一致。

### 事先准备 (批量脚本)

`migration:generate` 需要 backend 构建 + 本地 DB。仓库附带一次准备这些条件的脚本 (用 node 编写。pure Windows 也可运行)。从仓库根目录执行:

```bash
node .claude/skills/working-on-backend/scripts/prepare-generate.mjs
```

脚本执行的内容:

- `pnpm build-pre` → 生成 `built/meta.json` (`loadConfig()` 要求)
- `pnpm --filter backend build` → 将实体反映到 `built/` (CLI 读取 `built/`)
- `docker compose -f compose.local-db.yml up -d --wait db` → 启动本地 DB (postgres)。`--wait` 需要 Docker Compose v2.1.1 (2021-11) 或更新版本 (以 v2 的 `docker compose` 为前提。EOL 的 `docker-compose` v1 不适用)

仅使用 `migration:create` (空模板) 时，不需要 DB 或构建，因此不需要此脚本。

---

## B. 创建空模板 (用于手写 SQL / 数据迁移)

```bash
pnpm --filter backend exec typeorm migration:create -o --esm migration/<PascalName>
```

无需启动本地 DB 或构建。只生成空的 `up` / `down`。

**注意:** `-o --esm` **必须添加**。未添加时会生成 `<UnixMs>-<PascalName>.ts` (CommonJS / TS 输出)，但 Misskey 的 `ormconfig.js` 只读取 `migration/*.js`，其他既有 migration 也全部采用 `export class ... { async up(queryRunner) {...} }` 的 ESM JS 格式，因此之后需要手动转换。添加 `-o --esm` 后会直接生成 `.js` ESM。

不过，`migration:create` 的模板 **不会生成 `name = '...'` 属性**，因此除了后续添加 SPDX，还必须手动添加 `name = '<PascalName><ms>'` 并填写 `up`/`down`。模板开头的 `@typedef` / `@implements MigrationInterface` JSDoc 在既有文件中没有，应删除以保持 house style 一致。

### B 的补充: 希望只通过参数完成全部操作时

只需通过参数传入 `<PascalCaseName>` 就能完成“生成空模板 + 添加 SPDX + 执行 check-migrations”的简单封装 (源自旧 `.claude/commands/migrate-new.md`) 已废弃。希望手动完成相同流程时，按上述 `typeorm migration:create` + 添加 SPDX + 添加 `name` 属性 + `check-migrations` 的顺序执行。

---

## 添加 SPDX 头

CLI 输出不包含 SPDX 头。**必须添加到开头** (否则 CI 的 `spdx` 任务会失败)。

```js
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
```

---

## 确认 up / down 一致

- `up()` 的每条语句都应能通过 `down()` 完整撤销
- 新增列 (`ADD COLUMN`) ↔ 删除列 (`DROP COLUMN`)、创建表 ↔ 删除表、新增 FK ↔ 删除 FK、创建索引 ↔ 删除索引，必须成对编写
- 不要将 `down()` 留空。生产环境回滚时会陷入困境

**无法通过简单反向 SQL 撤销的复杂情况** (新增・修改 enum 值 / 新增 NOT NULL 列 / 数据迁移 UPDATE / JSONB・数组默认值 / 列重命名 / 安全的 DROP・COMMENT) 必须参阅 [knowledge/typeorm-patterns.md §migration 复杂情况](../knowledge/typeorm-patterns.md)。尤其是 **enum 变更** 和 **列重命名**，直接使用 `migration:generate` 输出时会无法撤销 / 导致数据丢失，需要注意。

### 新增索引时 (CREATE INDEX CONCURRENTLY)

对大型表执行 `CREATE INDEX` 可能在生产环境造成长时间锁定。使用 `CONCURRENTLY` 执行时，必须在 migration class 中设置 `transaction = false` 等。详情参阅 [knowledge/typeorm-patterns.md §CONCURRENTLY](../knowledge/typeorm-patterns.md)。

参考实现: [packages/backend/migration/1745378064470-composite-note-index.js](../../../../../packages/backend/migration/1745378064470-composite-note-index.js)。

---

## 验证

从根目录执行:

```bash
# 是否存在未反映的差异 (新 migration 是否遗漏应生成的 DDL)
pnpm --filter backend check-migrations

# 应用到本地 DB
pnpm migrate

# 回滚 (down 是否损坏)
pnpm revert

# 重新应用 (再次通过正向流程)
pnpm migrate
```

`check-migrations` 的实现是 [scripts/check_migrations_clean.js](../../../../../packages/backend/scripts/check_migrations_clean.js)。通过 TypeORM 的 `dataSource.driver.createSchemaBuilder().log()` 获取 pending DDL，只要 `upQueries` / `downQueries` 中任一仍有内容，就以非零状态结束。**不是顺序检查**，而是检查“实体与 migration 是否同步”。

---

## 既有文件参考模板

编写新文件时，**必须打开一个变更模式相近的既有文件，对照编写**。风格偏差很大的 PR 容易被退回。

| 模式 | 参考文件 |
|---|---|
| 新增索引 + 函数定义 | [migration/1767169026317-birthday-index.js](../../../../../packages/backend/migration/1767169026317-birthday-index.js) |
| 仅新增列 | [migration/1766652173085-add-category-to-avatar-decorations.js](../../../../../packages/backend/migration/1766652173085-add-category-to-avatar-decorations.js) |
| 新建表 + FK | [migration/1761569941833-add-channel-muting.js](../../../../../packages/backend/migration/1761569941833-add-channel-muting.js) |

---

## 提交前自查清单

完成前从上到下确认以下内容 (可以将每项转为 TodoWrite):

- [ ] 使用 **新时间戳** 创建，完全没有编辑已经合并的 migration 文件 (基本前提)
- [ ] 文件开头有 **SPDX 头**
- [ ] `export class <PascalName><ms>` 与 `name = '<PascalName><ms>'` 的 **字符串完全一致** (PascalCase + 13 位时间戳)
- [ ] `up()` 每条语句的对应撤销操作都在 `down()` 中，且 **`down()` 不为空** (复杂情况已参阅 [knowledge/typeorm-patterns.md](../knowledge/typeorm-patterns.md))
- [ ] `pnpm --filter backend check-migrations` 以 **0 项 (没有 pending DDL)** 通过
- [ ] (如果可以) `pnpm migrate` → `pnpm revert` → `pnpm migrate` 通过
