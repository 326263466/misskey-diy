# Misskey – AI Agent Guide

本文件是一个索引，汇总在 Misskey 仓库工作的 AI 编程代理（Claude Code / OpenAI Codex / GitHub Copilot 等）共同参照的**绝对禁止事项和最低限度检查**。通过以下 3 条路径参照和读取：

- **Claude Code**：根目录 `CLAUDE.md` 通过 `@AGENTS.md` 引入；详细步骤和规范位于 `.claude/skills/`，由 description 自动索引。
- **OpenAI Codex**：直接读取根目录 `AGENTS.md`（skill 入口在 `.agents/skills/`，正文指向 `.claude/skills/`）
- **GitHub Copilot**：通过 `.github/copilot-instructions.md` 读取（该文件为 Copilot code review 重列本文件规范）

面向人工 contributor 的一般规范（Issue / PR 的提交方式、ActivityPub 扩展等）见 [CONTRIBUTING.md](CONTRIBUTING.md)。本文件只聚焦于 AI 在**编写、修复和交付代码**时不应逾越的事项。

---

## 绝对禁止的事项

违反这些要求会导致 CI 失败、生产事故或共享环境受损，请遵守。

### 代码与数据

1. **不得在缺少 SPDX 头的情况下向 AGPL 管辖目录新增文件**
   - 适用于新建 `.ts` / `.js` / `.cjs` / `.mjs` / `.vue` / `.scss` / `.html` 文件。
   - 范围和判定由 [scripts/check-spdx.mjs](scripts/check-spdx.mjs) 统一管理。
   - 运行一次 `node scripts/check-spdx.mjs`，缺失时使用 `--fix` 补齐。
     返回 `SPDX: OK` 后不再进行额外目视确认。
   - `packages/misskey-js` 使用 MIT 许可，不统一添加 AGPL 头；遵循子包的 `package.json`、`LICENSE` 和既有文件头。

2. **不得手动修改 `locales/ja-JP.yml` 以外的 locale YAML**
   - 其他语言文件（`en-US.yml` 等除 `ja-JP.yml` 外的全部文件）是 Crowdin 的自动分发目标。手动编辑会在下次同步时被覆盖丢失
   - 依据：[locales/README.md](locales/README.md) 和 [crowdin.yml](crowdin.yml)（`ja-JP.yml` → `locales/%locale%.yml` 的同步配置）

3. **不得编辑已合并的 migration 文件**
   - 适用于 `packages/backend/migration/{unixMs}-{name}.js` 中已合并到 `develop` / `master` 的文件。
   - 改写生产环境迁移历史会造成严重的数据不一致。
   - 修改结构时，**使用新时间戳创建新文件**；运行 `node -e "console.log(Date.now())"` 获取时间戳。
   - 新 migration 必须实现 `up()` 和 `down()`，并通过 `pnpm --filter backend check-migrations`（由 TypeORM schema builder 检测 pending DDL）

### Git 与仓库操作

4. **不得将 `git push --force` / `--force-with-lease` 用于 `main` / `develop` / `master`**（可能抹掉他人的工作）
5. **不得使用 `git commit --no-verify` 跳过 hook。**
6. **不得用 `git commit --amend` 改写已合并或已推送的提交**，以免破坏历史一致性。
7. **不得用 `git reset --hard` 或 `git branch -D` 破坏他人分支。**
8. **未经用户同意，不得修改 `git config`**，尤其是 `user.name` / `user.email` / `commit.gpgsign`。

### Issue、PR 与外部发送

9. **未经用户明确指示，不得对 PR 执行 merge / close / force-push**
10. **未经用户明确指示，不得向 external service（GitHub comments / Slack / 邮件等）发送内容**
11. **不得将 secrets / 认证信息提交到仓库**（`.config/*.yml` 的生产值、`.env` 文件、API token、private key 等）
12. **不得通过普通 Issue / PR 报告漏洞**；请参阅 `creating-issues-and-prs` 技能中的漏洞报告规则。

### 使用技能

以下要求不因已执行上游技能、事先具备相关知识或 memory 内容而豁免。

13. **未阅读 `working-on-backend` 技能，不得编辑或新增 `packages/backend/` 下的文件。**
14. **未阅读 `working-on-frontend` 技能，不得编辑或新增 `packages/frontend/` 下的文件。**
15. **未阅读 `shipping-misskey-change` 技能，不得进行 commit / 创建 PR / 将工作交还用户**
16. **未阅读 `creating-issues-and-prs` 技能，不得创建 Issue / PR**，包括漏洞报告规则。

---

## 交付前的最低检查

各代理应参阅 [shipping-misskey-change 技能](.claude/skills/shipping-misskey-change/SKILL.md)。即使技能不可用，也必须完成以下检查：

1. **lint / test**：最后从 package root 对 ESLint 适用的变更文件运行 1 次 `eslint --quiet`；实现变更选择最相关的 test 运行。
   package / repo 全体 lint 和更大范围 test 按需执行
2. **backend API 变更时**：运行 `pnpm build-misskey-js-with-types`，将 `packages/misskey-js/src/autogen/` 的差异一并纳入 commit
3. **entity / migration 变更时**：`pnpm --filter backend check-migrations` 应以 pending DDL 0 项通过 / 新 migration 必须同时实现 `up()` 和 `down()`
4. **SPDX**：确认 `node scripts/check-spdx.mjs` 返回 `SPDX: OK`。
5. **locale safety**：确认已 commit、未 commit 和 untracked 的全部变更集合中不存在除 `locales/ja-JP.yml` 外的 locale YAML
6. **[CHANGELOG](.claude/skills/shipping-misskey-change/references/tasks/changelog-update.md)**：除用户明确要求外不进行编辑。
   如果变更影响用户，只在交接信息中提供一行候选内容。

### Validation commands

各项检查使用的 pnpm 命令如下。按情况选择最相关的命令进行验证。

| 用途 | 命令 |
| --- | --- |
| 全仓 lint（可选） | `pnpm lint` |
| Backend unit test | `pnpm --filter backend test` |
| Backend e2e test | `pnpm --filter backend test:e2e` |
| Backend federation test | `pnpm --filter backend test:fed` |
| Frontend unit test | `pnpm --filter frontend test` |
| Migration 差异检查 (pending DDL) | `pnpm --filter backend check-migrations` |
| `misskey-js` 重新生成（API 变更后必须） | `pnpm build-misskey-js-with-types` |
| 全量构建 | `pnpm build` |
| 开发服务器 (backend + frontend watch) | `pnpm dev` |

**注意：** 运行 backend 测试（`test` / `test:e2e` / `test:fed`）前需要 `.config/test.yml`；可使用 `ncp .github/misskey/test.yml .config/test.yml` 或 `cp .github/misskey/test.yml .config/test.yml` 创建。
