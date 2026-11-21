# Third-Party Licenses (`.claude/`)

本文汇总 `.claude/` 中第三方组件的许可证和来源。Misskey 主体使用 AGPL-3.0-only，但本目录包含 MIT 许可文件。各文件开头也注明了 `SPDX-License-Identifier` 和来源。

最后更新：2026-05-11

---

## 1. everything-claude-code (ECC)

- 上游仓库：<https://github.com/affaan-m/everything-claude-code>
- 引入版本：v2.0.0-rc.1
- 许可证：**MIT**
- Copyright: Copyright (c) 2026 Affaan Mustafa

### 引入的文件

| `.claude/` 内路径 | 上游路径 | 来源 | Misskey 中的修改 |
|---|---|---|---|
| `skills/context-budget/SKILL.md` | `skills/context-budget/SKILL.md` | ECC | 将 description 译为日文，并追加 Misskey 专用说明 |
| `commands/harness-audit.md` | `commands/harness-audit.md` | ECC | 将依赖 scripts 的自动评分改写为通过 repository-native command 和 SPDX checker 评分的版本。纳入 Misskey 专用评价维度 (SPDX / endpoint-list / migration / locales) |
| `commands/quality-gate.md` | `commands/quality-gate.md` | ECC | 移除语言自动判断，改为 Misskey 固定 pipeline（`pnpm` + tsc + ESLint + Vitest）。删除 Prettier/Biome 阶段 |

### MIT License (full text)

```
MIT License

Copyright (c) 2026 Affaan Mustafa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 上游 LICENSE 文件

<https://github.com/affaan-m/everything-claude-code/blob/main/LICENSE>

---

## 2. 与 AGPL 代码库的兼容性

Misskey 主体以 **AGPL-3.0-only** 发布，`.claude/` 中的 MIT 许可文件继续保留 MIT 许可。

- MIT 是 permissive 许可证，**允许纳入和再分发于**包括 AGPL 在内的 copyleft 许可证项目
- MIT 要求的条件（保留 copyright notice + license text），已通过本文件 + 各文件开头的 SPDX/来源注释满足
- Misskey 整体发行物按 AGPL-3.0-only 处理，但 `.claude/` 中的 MIT 文件仍可单独识别为 MIT 许可文件

`.ts` / `.js` / `.vue` / `.scss` 的 SPDX 强制要求（[AGENTS.md](../AGENTS.md) 的“绝对禁止的事项”§代码与数据）面向 Misskey 主体代码，不适用于 `.claude/` 下的 `.md` / `.sh`。

---

## 3. 引入新文件的步骤

向 `.claude/` 引入第三方文件时：

1. 核对许可证（兼容性：MIT / Apache-2.0 / BSD 为 OK，GPL/AGPL 需要讨论）
2. 在文件开头添加 SPDX 头和来源注释。
3. 在本文件 §1 的表格中添加 1 行
4. 如有需要，新建章节收录许可证全文。
5. 确认能到达本文件的链接（`.claude/skills/README.md` / `.claude/commands/README.md` 等各份 README 均链接到本文件）。此外，[CLAUDE.md](../CLAUDE.md) 已将 `.claude/` 下的全部内容介绍为“Claude Code 专用的辅助内容”，本文件也包含在内。CLAUDE.md 只负责引入 `@AGENTS.md`，因此无需单独向 AGENTS.md 追加说明
