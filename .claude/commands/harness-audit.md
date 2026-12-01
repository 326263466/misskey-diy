---
description: 按 7 个类别对 Misskey 的 .claude/ 工具配置 (skills/agents/commands) 进行确定性评分检查。
argument-hint: "[repo|skills|commands|agents]"
---

<!--
SPDX-License-Identifier: MIT
SPDX-FileCopyrightText: 2026 Affaan Mustafa and everything-claude-code contributors

来源 (upstream): https://github.com/affaan-m/everything-claude-code (v2.0.0-rc.1)
upstream path: commands/harness-audit.md
upstream license: MIT — https://github.com/affaan-m/everything-claude-code/blob/main/LICENSE
project-level notice: see .claude/THIRD_PARTY_LICENSES.md (Misskey 内第三方列表 + MIT 全文)

Imported into Misskey .claude/ on 2026-05-10.
The 7-category rubric and output contract are derived from the upstream ECC version (MIT).
The runtime layer was substantially reimplemented for Misskey: the upstream relies on scripts/harness-audit.js to mechanically score, while this version uses repository-native commands and the SPDX checker, and adds Misskey-specific evaluation axes (SPDX coverage / endpoint-list 注册遗漏 / migration 顺序 / zh-CN.yml 与翻译层一致性).

note: 原 ECC 版使用 scripts/harness-audit.js（专用 Node 脚本）进行机械评分，但 Misskey 不依赖 ECC plugin runtime，因此改写为由 Claude 直接读取文件并评分的手动版本。明确纳入 Misskey 专用的重要评价维度（SPDX 覆盖率 / endpoint-list 注册遗漏 / migration 顺序 / zh-CN.yml 与翻译层一致性）。
-->

# /harness-audit — Misskey 工具配置检查

按 7 个类别对 Misskey 仓库的 `.claude/` 配置评分，并给出改进优先级。

## Usage

`/harness-audit [scope]`

- `scope`（可选）: `repo` (default) / `skills` / `commands` / `agents`

## 评价类别（各 0-10 分）

| # | 类别 | 评价维度 |
| --- | --- | --- |
| 1 | Tool Coverage | skill / agent / command 数量、缺失的工作流环节、无重复 |
| 2 | Context Efficiency | frontmatter description 的冗余程度、SKILL.md 的长度分布、重复信息、CLAUDE.md 的膨胀 |
| 3 | Quality Gates | 变更文件 lint、`/quality-gate`、各类变更的 test / typecheck、与 CI gate 的一致性 |
| 4 | Memory Persistence | 评价 `.claude/skills/*/SKILL.md` 和 `references/` 的同步状态。项目不采用 `.claude/memory/`（auto-memory 在用户主目录自动管理），因此不以此为评分起点，而从默认 5/10 开始 |
| 5 | Eval Coverage | `working-on-backend` / `working-on-frontend` 的 testing 参考资料 (backend-testing.md / frontend-testing.md) 覆盖程度、Misskey 专用的 e2e/fed/Storybook/Playwright 应用指南 |
| 6 | Security Guardrails | SPDX checker、migration 不可改写规则、简中源与多语言编辑授权、secrets 检测 |
| 7 | Cost Efficiency | enabledPlugins 的重复和过量、context-budget 的完善、无过量 MCP 注册 |

## Misskey 专用检查项（评分依据命令）

评分时使用实际命令确认以下内容。各项**所属类别**在项目内注明（#1-#3 为 Security Guardrails、#4 为 Tool Coverage、#5 为 Quality Gates）：

```bash
# 1. [Security Guardrails] SPDX 范围、CI 判定、HTML 注释格式
node scripts/check-spdx.mjs
# → exit 0 (`SPDX: OK`) 时得满分。不做额外目视判断

# 2. [Security Guardrails] 最近是否编辑了 zh-CN.yml 以外的 locales
#    使用 --pretty=format: 隐藏提交头行，只保留文件名行后再用 grep 筛选。
#    Crowdin 自动同步 commit 也会更新其他语言的 yml，因此输出很少为 0 行。
#    有输出时，检查 author / commit message 和任务授权，判断来自 Crowdin 还是已授权的多语言编辑：
#    git log --since='30 days ago' --pretty=format:'%h %an %s' -- locales/<file>.yml
git log --since='30 days ago' --pretty=format: --name-only -- 'locales/*.yml' \
  | grep -v '^$' | grep -v '^locales/zh-CN.yml$' | sort -u
# → 无输出、来自 Crowdin，或有明确用户授权且已通过 i18n build / verify 时得满分

# 3. [Security Guardrails] migration 的 pending DDL 检查 (TypeORM schema builder)
pnpm --filter backend check-migrations
# → 0 errors (= "All migrations are clean.") 时得满分

# 4. [Tool Coverage] endpoint-list.ts 注册遗漏（新 endpoint 不在列表中时）
#    endpoints/ 为递归结构（notes/create.ts、admin/announcements/create.ts 等），有 400+ 个文件，
#    endpoint-list.ts 也按 `export * as '<category>/<name>' from './endpoints/<category>/<name>.js';` 的形式
#    为每个文件注册 1 行。以“递归 .ts 数量”和“export * as 行数”比较两者行数。
#    e2e / 单元测试不是 endpoint，因此排除 *.test.ts。
endpoint_files=$(find packages/backend/src/server/api/endpoints -type f -name '*.ts' ! -name '*.test.ts' | wc -l)
list_entries=$(grep -cE "^export \* as " packages/backend/src/server/api/endpoint-list.ts)
echo "endpoints (recursive): $endpoint_files / endpoint-list.ts entries: $list_entries"
# 差值为 0 时得满分。有差值时，具体确定注册遗漏：
comm -23 \
  <(find packages/backend/src/server/api/endpoints -type f -name '*.ts' ! -name '*.test.ts' \
    | sed -E 's|.*/endpoints/||;s|\.ts$||' | sort -u) \
  <(grep -oE "^export \* as '[^']+'" packages/backend/src/server/api/endpoint-list.ts \
    | sed -E "s/^export \* as '([^']+)'/\1/" | sort -u)
# 输出行是注册遗漏的 endpoint。0 行时得满分。

# 5. [Quality Gates] 混入 console.log
grep -rn 'console\.\(log\|debug\)' packages/backend/src packages/frontend/src 2>/dev/null \
  | grep -v 'node_modules\|test\|.spec\.\|.test\.' | wc -l
# → 0 为理想结果
```

## 输出约定

返回以下信息：

1. `overall_score` / `max_score`（repo 满分为 70）
2. 每个类别的分数 + 具体依据
3. 失败的检查项和对应文件路径
4. Top 3 改进措施
5. 建议接下来采用的 skill / 步骤

## 输出示例

```text
Harness Audit (repo): 52/70

Tool Coverage:        9/10   (skills 5, agents 2, commands 5 — 无偏重)
Context Efficiency:   8/10   (description 平均 3-5 行、无膨胀)
Quality Gates:        7/10   (有变更文件 lint / `/quality-gate`、更大范围 gate 可选)
Memory Persistence:   5/10   (项目不采用 memory/ = 默认值)
Eval Coverage:        7/10   (backend/frontend testing 参考资料完整、部分 Storybook 遗漏)
Security Guardrails:   8/10  (SPDX 缺失 1 项、locales OK、migrations clean)
Cost Efficiency:      8/10   (已引入 context-budget / MCP 0)

Failed Checks:
- packages/frontend/src/.../X.vue 缺少 SPDX (Security Guardrails)
- backend 中存在 3 处 console.log (Quality Gates)

Top 3 Actions:
1) [Security Guardrails] 修复 1 个文件的 SPDX 缺失：
   packages/frontend/src/.../X.vue
2) [Quality Gates] 将 backend 的 3 处 console.log 替换为 logger。
   git grep "console\.log" packages/backend/src
3) [Cost Efficiency] 从 enabledPlugins 移除未使用的内容。
   对照 `.claude/settings.json` 的 `enabledPlugins` 和项目的实际使用情况。

Suggested next skills to apply:
- 完成前通过 /quality-gate 运行 lint + unit test
- 通过 context-budget 确认 plugin 产生的 overhead
```

## 评分可靠性

- 确定性：同一 commit / 同一 `.claude/` 配置得到相同分数
- 启发式：对“description 冗余程度”等主观项目，也用同一标准进行机械判断
- 无需专用 audit script：使用 repository 的 `pnpm` / `git` 命令和 SPDX checker

## 参考：与 ECC 原版的差异

- ECC 版直接运行 `node scripts/harness-audit.js`，评分完全限定在 ECC 仓库中。
- Misskey 版将 **Misskey 的规范 (SPDX/migration/locales/endpoint-list)** 纳入 Security 评分，重新设计为通过 repository-native command 获取依据的方式。
- 因此对 ECC 的依赖为零。
