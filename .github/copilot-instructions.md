# Copilot Instructions for Misskey

本文件用作 GitHub Copilot 的 repository-wide instructions。部分 Copilot code review 环境不会读取 `AGENTS.md`，因此本文件须独立包含 review 和轻量实现决策所需规范。

本仓库是 Misskey 的 pnpm workspace monorepo。主要实现在 `packages/backend` (NestJS / TypeORM) 和 `packages/frontend` (Vue 3) 中。可以参考仓库根目录的 `AGENTS.md` 获取详细指南，但不要省略本文件的要求而只引用该文件。

## 绝对禁止事项

违反这些要求会导致 CI 失败 / 生产事故。

### 代码与数据

- **必须有 SPDX 头**：在 AGPL-3.0-only 管辖且属于 SPDX CI 范围的目录中新增 `.ts` / `.js` / `.cjs` / `.mjs` / `.scss` / `.vue` / `.html` 文件时，务必在开头添加。
  范围判断见 `scripts/check-spdx.mjs`。

  ```text
  /*
   * SPDX-FileCopyrightText: syuilo and misskey-project
   * SPDX-License-Identifier: AGPL-3.0-only
   */
  ```

  新 `.vue` / `.html` 文件采用 HTML 注释：

  ```text
  <!--
  SPDX-FileCopyrightText: syuilo and misskey-project
  SPDX-License-Identifier: AGPL-3.0-only
  -->
  ```

  `packages/misskey-js` 是 MIT 许可的子包，不统一添加此 AGPL 头 (遵循子包自己的 `package.json` / `LICENSE` / 既有文件头)。
  CI 与 skill 通过同一个 `scripts/check-spdx.mjs` 判断 SPDX 是否合格，因此 code review 中不要重复进行目视检查。
  CI 使用 `--ci` 检查 SPDX 行是否存在，默认模式还会检查 `.vue` / `.html` 的注释形式。

- **本分支简体中文优先**：`locales/zh-CN.yml` 是 Crowdin 翻译源，类型和运行时还会合并 `packages/i18n/src/zh-cn.ts`。未经用户明确要求，不编辑其他 locale YAML；用户明确要求多语言调整时，可修改对应译文，保留键、参数和功能含义，并构建、验证 i18n。
- **文案说明操作与结果**：简中按钮优先用“退出账号”“保存修改”“确认选择”等具体动作；其他语言遵循本地表达习惯，自然的 “Cancel”“Save” 等不强行扩写。提示只补充必要的影响与撤销条件，已合适的名称和术语保留。复用已有词条，只有缺少对应含义时才新增。
- **不要编辑已合并 migration**。绝对不要修改 `packages/backend/migration/{timestamp}-*.js` 中已进入 `develop` / `master` 的文件。需要修改 schema 时，用新 timestamp 创建新文件，并实现 `up()` 和 `down()`。
- **不要将 secrets / 认证信息提交到仓库** (`.config/*.yml` 的生产值、`.env` 文件、API token、private key 等)。

### Git / 仓库操作

- 不将 `git push --force` / `--force-with-lease` 用于 `main` / `develop` / `master`
- 不通过 `git commit --no-verify` 跳过 hook
- 不通过 `git commit --amend` 改写已合并 / 已推送 commit
- 不通过 `git reset --hard` / `git branch -D` 破坏他人分支
- 未经用户同意，不修改 `git config` (尤其 `user.name` / `user.email` / `commit.gpgsign`)

### Issue / PR / 外部发送

- 未经用户明确指示，不 merge / close / force-push PR
- 未经用户明确指示，不向 external service (GitHub comments / Slack / 邮件等) 发送内容

## 交付变更前的最低检查

1. 最后从 package root 对 ESLint 适用的变更文件运行 1 次 `eslint --quiet`，实现变更选择最相关的 test 运行。
   package / repo 全量 lint 和广域 test 按需执行
2. backend 中修改了 `meta` / `paramDef` / `res` → 运行 `pnpm build-misskey-js-with-types`，并将 `packages/misskey-js/src/autogen/` 的 diff 一并纳入 commit
3. 修改了 entity / migration → `pnpm --filter backend check-migrations` 通过，pending DDL 为 0 / 新 migration 已实现 `up()` 和 `down()`
4. `node scripts/check-spdx.mjs` 返回 `SPDX: OK`
5. 除非用户明确要求，不编辑 `CHANGELOG.md`。
   影响用户的变更只在交接信息中提供一行候选内容
6. 检查已 commit、未 commit 和 untracked 变更的集合；简中以外的 locale YAML 需要用户明确授权，并通过 i18n 构建、验证。授权的多语言调整使用 `node scripts/check-shipping.mjs --allow-translation-edits`。

## Validation 命令

- 全量构建：`pnpm build`
- 全量 lint / typecheck (按需)：`pnpm lint`
- Backend unit test: `pnpm --filter backend test`
- Backend e2e test: `pnpm --filter backend test:e2e`
- Backend federation test: `pnpm --filter backend test:fed`
- Frontend test: `pnpm --filter frontend test`
- Migration diff 检查：`pnpm --filter backend check-migrations`
- 重新生成 `misskey-js` (API 变更后必需)：`pnpm build-misskey-js-with-types`

**注意：** 运行 backend 测试 (`test` / `test:e2e` / `test:fed`) 前需要 `.config/test.yml`。尚未创建时，先运行 `ncp .github/misskey/test.yml .config/test.yml` (或 `cp .github/misskey/test.yml .config/test.yml`)，再运行测试。

根据变更范围，优先从最相关的命令开始验证，必要时扩大到全量命令。

## Editing hints

- Backend 的 API / migration / TypeORM 变更看 `packages/backend`
- Frontend 的 Vue 组件或页面变更看 `packages/frontend`
- `AGENTS.md` 中的相对链接按仓库根目录解析

**补充：** `AGENTS.md` 是更详细的权威指南 (Codex / Claude Code 会读取)。Copilot code review 以本文件为主要入口。环境中两者都会读取时，可以将 `AGENTS.md` 用作补充信息。
