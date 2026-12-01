---
name: shipping-misskey-change
description: Use at every finish moment of a Misskey change, before committing, opening a PR, merging, or handing work back. Selects proportional validation, runs changed-file lint and repository safety checks, and records PASS/FAIL/BASELINE/SKIPPED without chasing unrelated failures.
---

# shipping-misskey-change

这是在 Misskey 变更即将 commit / PR / merge，或将未 commit 工作交还用户前使用的交付入口。
规范以 [AGENTS.md](../../../AGENTS.md) 为准，本文只说明执行方法。

## 1. 验证级别

| 级别 | 条件 | 执行 |
| --- | --- | --- |
| 1（必需） | 修改 package 内 ESLint 适用文件 | 最后对仍存在的变更文件运行 1 次 `eslint --quiet` |
| 2 | 修改实现或行为 | 运行最相关的 unit test；涉及类型、生成物或 DB 时，执行专用检查 |
| 3（按需） | 用户明确要求、范围广或排查所需 | package / repo 全体 lint、build 及更大范围 test |

docs-only 等没有适用文件时，第 1 级记为 `SKIPPED`。
第 3 级的既有失败不能算通过，应记为 `BASELINE`，说明与本次变更的关系。

### 自动检查

在 repo root 运行 1 次：

```bash
node scripts/check-shipping.mjs
```

需要指定集成基线时，使用 `--base <ref>` 或 `MISSKEY_BASE_REF`。
用户明确要求多语言文案修改时，使用 `--allow-translation-edits` 标记此次授权。该选项先执行 `pnpm --filter i18n build`，再执行 `pnpm --filter i18n verify`，确保验证最新语言包；常规变更不使用该选项。
script 执行以下操作，将独立检查全部执行完毕，再汇总为 exit 0（合格）/ 1（违规）/ 2（无法检查）。

- 以 NUL-safe 方式列举已 commit、未 commit 和 untracked 的变更集合，从 package root 仅对变更文件执行 `eslint --quiet`
- SPDX 检查失败时，只用 `check-spdx.mjs --fix` 补齐本地变更中的缺失，再重新检查。
- 无论 SPDX 结果如何，都检查简中以外的 locale YAML 是否被修改；已授权的多语言调整构建并验证受支持语言的键、占位符和回退结果。未列入运行时支持列表的 YAML 需另行检查解析与变更完整性。

返回 `SPDX: OK` 后不再进行额外确认。
其他常规要求遵循 AGENTS.md。

## 2. 专用检查

- backend API 的 `meta` / `paramDef` / `res`：运行 `pnpm build-misskey-js-with-types`。
  步骤见 [regenerate-misskey-js.md](references/tasks/regenerate-misskey-js.md)。
- entity / migration: `pnpm --filter backend check-migrations`。
  新 migration 必须同时实现 `up()` / `down()`，已合并的既有 migration 不得有差异
- backend API endpoint：运行 [misskey-api-reviewer](../../agents/misskey-api-reviewer.md)。
- frontend `.vue`：运行 [vue-component-reviewer](../../agents/vue-component-reviewer.md)。

## 3. 交接

简要列出检查项及 `PASS / FAIL / BASELINE / SKIPPED`。
失败时说明与本次变更的关系，未执行时说明原因。
不执行用户未要求的 commit / PR / 外部发送。
