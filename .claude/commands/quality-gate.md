---
description: 按顺序运行 Misskey 的 lint / typecheck / 快速测试，用于可选的更大范围质量检查。
argument-hint: "[repo|backend|frontend|<path/to/file.ts>]"
---

<!--
SPDX-License-Identifier: MIT
SPDX-FileCopyrightText: 2026 Affaan Mustafa and everything-claude-code contributors

来源 (upstream): https://github.com/affaan-m/everything-claude-code (v2.0.0-rc.1)
upstream path: commands/quality-gate.md
upstream license: MIT — https://github.com/affaan-m/everything-claude-code/blob/main/LICENSE
project-level notice: see .claude/THIRD_PARTY_LICENSES.md (Misskey 内第三方列表 + MIT 全文)

Imported into Misskey .claude/ on 2026-05-10. Pipeline 概念 (lint → typecheck → test) 借自 upstream ECC 版 (MIT)。实际命令层固定为 Misskey 的 pnpm + tsc + ESLint + Vitest，删除了 formatter (Prettier/Biome) 阶段。

note: 原 ECC 版为语言自动判断 + format/lint/type 的通用版本，但此版针对 Misskey 固定为 pnpm + tsc + ESLint + Vitest 的组合。
不包含较慢的 test:e2e / test:fed，按变更内容或明确请求单独执行。
-->

# /quality-gate — Misskey 更大范围质量检查

`/quality-gate [scope]`

需要了解整个 package 或 repo 的状态时，可选择使用。
交付必需的变更文件 lint 由 [shipping-misskey-change](../skills/shipping-misskey-change/SKILL.md) 负责。

## Scope

- `repo` (default) — 所有 workspace 的 lint + backend / frontend 的 unit test
- `backend`：仅 `packages/backend`。
- `frontend`：仅 `packages/frontend`。
- `path/to/file.ts`：仅对单文件执行 ESLint `--quiet`。

## Pipeline

### Repo scope

各包的 `lint` 脚本实际执行 `pnpm typecheck && pnpm eslint`（[packages/backend/package.json](../../packages/backend/package.json), [packages/frontend/package.json](../../packages/frontend/package.json)）。
根目录 `pnpm lint` 为 `pnpm --no-bail -r lint && pnpm check-dts`，因此直接运行时，workspace lint 失败会导致 `check-dts` 不执行。
以下 4 条命令分别通过独立的 Bash 调用执行，无论前一项是否失败，都收集全部结果：

```bash
pnpm --no-bail -r lint
pnpm check-dts
pnpm --filter backend test
pnpm --filter frontend test
```

#### 仅在需要分开查看详细结果时 (optional)

如果 lint 整体失败，而只想单独查看 typecheck 结果，则分别运行以下命令。**通常不需要**（阅读 lint 输出即可）：

```bash
pnpm --filter backend typecheck    # 单独运行 tsc
pnpm --filter frontend typecheck   # 单独运行 vue-tsc（查看 Vue SFC 的类型）
```

### Backend scope

`pnpm --filter backend lint` 内部执行 `pnpm typecheck && pnpm eslint`（[packages/backend/package.json](../../packages/backend/package.json)），因此运行 `lint` 后也完成了 typecheck。
更大范围检查中，为避免重复运行 typecheck，只运行 `lint` + `test`：

```bash
pnpm --filter backend lint
pnpm --filter backend test
```

仅在需要单独查看 `tsc` 输出时，作为 optional 检查额外运行 `pnpm --filter backend typecheck`。

### Frontend scope

`pnpm --filter frontend lint` 也在内部执行 `pnpm typecheck && pnpm eslint`（[packages/frontend/package.json](../../packages/frontend/package.json)），因此更大范围检查与 Backend 一样，只运行 `lint` + `test`：

```bash
pnpm --filter frontend lint
pnpm --filter frontend test
```

仅在需要单独查看 `vue-tsc` 输出时，作为 optional 检查额外运行 `pnpm --filter frontend typecheck`。

### Single file scope

将 repo-relative path 转换为 package-relative path，在对应的 package root 执行。

```bash
(cd packages/backend && pnpm exec eslint --quiet -- src/path/to/file.ts)
(cd packages/frontend && pnpm exec eslint --quiet -- src/path/to/component.vue)
```

## Output

保留各命令退出码，按 `PASS / FAIL / BASELINE / SKIPPED` 汇总。
仅在 base 中也能复现相同失败、并确认与本次变更无关时使用 `BASELINE`。

```text
Quality Gate (repo):

Lint:        PASS
Backend ut:  BASELINE (base 中也存在相同的既有失败)
Frontend ut: PASS
Other tests: SKIPPED (不属于 repo scope)
```

某项失败后，仍继续其他独立检查。
不将 `BASELINE` 显示为 `PASS`，未执行项标为 `SKIPPED` 并说明原因。

## 相关 skill / 命令

- [`shipping-misskey-change` 技能](../skills/shipping-misskey-change/SKILL.md) — commit / PR 前的最终检查清单
- [`shipping-misskey-change/references/tasks/regenerate-misskey-js.md`](../skills/shipping-misskey-change/references/tasks/regenerate-misskey-js.md) — API 变更时运行 `pnpm build-misskey-js-with-types` 的步骤
- [.github/copilot-instructions.md §Validation 命令](../../.github/copilot-instructions.md) — pnpm 命令列表（为 Copilot / Codex 重列）

## 与 ECC 原版的区别

- 移除通用的语言自动判断，改为 Misskey 固定 pipeline。
- 无 formatter 阶段（变更文件 lint 使用 ESLint `--quiet`）。
- 不将 e2e / federation / Playwright 自动加入 scope，而根据变更内容或明确请求单独执行。
