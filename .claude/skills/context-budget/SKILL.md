---
name: context-budget
description: 按 agents/skills/MCP/rules/CLAUDE.md 展示 Claude Code 会话的上下文窗口消耗，检测膨胀和冗余组件，提出节省建议。通过“展示上下文消耗”“context budget”“context audit”“令牌明细”“还能加入更多 MCP 吗？”等表达触发。
---

<!--
SPDX-License-Identifier: MIT
SPDX-FileCopyrightText: 2026 Affaan Mustafa and everything-claude-code contributors

来源 (upstream): https://github.com/affaan-m/everything-claude-code (v2.0.0-rc.1)
upstream path: skills/context-budget/SKILL.md
upstream origin frontmatter: ECC
upstream license: MIT — https://github.com/affaan-m/everything-claude-code/blob/main/LICENSE
project-level notice: see .claude/THIRD_PARTY_LICENSES.md (Misskey 内第三方列表 + MIT 全文)

Imported into Misskey .claude/ on 2026-05-10 as a standalone copy (no dependency on the ECC plugin runtime). description was rewritten in Japanese and a "Misskey 专用说明" section was appended; body content remains MIT-licensed.

note: Misskey 的 skills/agents 数量较少，因此 MCP / CLAUDE.md / 插件产生的 overhead 容易占据主要部分，请留意。
-->

# Context Budget

分析会话中加载的组件 (agents / skills / rules / MCP servers / CLAUDE.md) 的 token overhead，并提出恢复可用 context 的具体措施。

## 适用场景

- 感觉会话变慢或输出质量下降
- 最近添加了大量 skills / agents / MCP server
- 想了解剩余 context headroom
- 添加组件前想确认可用空间
- 用户通过“context-budget”“token 明细”等关键词明确提出请求时（Misskey 仓库未注册同名斜杠命令——本 skill 预期通过名称 / description 匹配来 auto-invoke。已实现的 slash command 列表见 [.claude/commands/](../../commands/)）

## 工作方式

### Phase 1: Inventory

扫描各组件并估算 token。

**Agents** (`.claude/agents/*.md`)
- 计算行数和令牌数 (`words × 1.3`)
- 提取 frontmatter `description` 的长度
- 标记：超过 200 行（较重）、description 超过 30 word（frontmatter 膨胀）

**Skills** (`.claude/skills/*/SKILL.md`)
- 逐个 SKILL.md 计算 token
- 标记：超过 400 行
- 排除 `.agents/skills/` 等重复副本

**Rules**（仓库根目录的 `AGENTS.md` + 从 `.claude/` 通过 `@-import` 引入的文件）
- 按文件计算 token
- 标记：超过 100 行
- 检测同一语言模块内的内容重复

**MCP Servers**（`.mcp.json` 或有效的 MCP 配置）
- server 数量和 tool 总数
- 按每个工具约 ~500 token 估算 schema overhead
- 标记：超过 20 tool 的服务器、仅简单包装 `gh` / `git` / `npm` 等 CLI 的服务器

**CLAUDE.md** (project + user-level)
- 按文件计算 token
- 标记：合计超过 300 行

### Phase 2: Classify

| 分类               | 判断标准                                                    | 处理                              |
|--------------------|-------------------------------------------------------------|-----------------------------------|
| **Always needed**  | 被 CLAUDE.md 引用 / 支撑有效命令 / 符合当前项目               | 保留                              |
| **Sometimes needed** | 依赖领域（例：语言模式）、未被 CLAUDE.md 引用              | 考虑按需启用                      |
| **Rarely needed**  | 未被命令引用、内容重复、没有明确用途                          | 删除或 lazy-load                  |

### Phase 3: Detect Issues

- **Bloated agent description** — frontmatter description 超过 30 word 时，会在每次启动 Task 工具时加载
- **Heavy agents** — 超过 200 行会增加每次 Task 工具的 context
- **Redundant components** — 重复 agent 逻辑的 skill、与 CLAUDE.md 重复的 rule
- **MCP over-subscription** — 超过 10 server，或可用 CLI 替代的服务器
- **CLAUDE.md bloat** — 冗长说明、旧章节、应移到 rule 的指令

### Phase 4: Report

```
Context Budget Report
═══════════════════════════════════════

Total estimated overhead: ~XX,XXX tokens
Context model: <当前模型名> (<window>K window)   ← 例：Claude Opus 4.7 (1M), Claude Sonnet (200K)
Effective available context: ~XXX,XXX tokens (XX%)

Component Breakdown:
┌─────────────────┬────────┬───────────┐
│ Component       │ Count  │ Tokens    │
├─────────────────┼────────┼───────────┤
│ Agents          │ N      │ ~X,XXX    │
│ Skills          │ N      │ ~X,XXX    │
│ Rules           │ N      │ ~X,XXX    │
│ MCP tools       │ N      │ ~XX,XXX   │
│ CLAUDE.md       │ N      │ ~X,XXX    │
└─────────────────┴────────┴───────────┘

WARNING: Issues Found (N):
[按 token 节省量降序排列]

Top 3 Optimizations:
1. [action] → save ~X,XXX tokens
2. [action] → save ~X,XXX tokens
3. [action] → save ~X,XXX tokens

Potential savings: ~XX,XXX tokens (XX% of current overhead)
```

verbose mode 还会输出各文件的 token 明细、最重文件的逐行明细、重复行对比、MCP tool 列表 + 每个 tool 的 schema 大小估算。

## 示例

**基础检查**
```
User: 展示上下文消耗
Skill: 16 agents (12,400 tokens), 28 skills (6,200), 87 MCP tools (43,500), 2 CLAUDE.md (1,200)
       Flags: 较重的 agent 3 个、可用 CLI 替代的 MCP 3 个
       Top saving: 删除 3 个 MCP → -27,500 tokens（减少 overhead 的 47%）
```

**Verbose**
```
User: 按文件给出令牌明细
Skill: 除上述报告外，给出类似 planner.md (213 lines, 1,840 tokens) 的
       per-file 行明细、每个 MCP tool 的大小、rule 重复行的 side-by-side 对比
```

**添加前检查**
```
User: 想再添加 5 个 MCP server，还有空间吗？
Skill: 当前 33% → 添加 5 server (≈ 50 tools)，增加 +25,000 tokens → 达到 45%
       建议：先移除 2 个可用 CLI 替代的 server，保持在 40% 以下
```

## 最佳实践

- **令牌估算**：prose 使用 `words × 1.3`，以 code 为主的内容使用 `chars / 4`
- **MCP 是最有效的调整点**：每个 tool 约 ~500 token，一个 30-tool server 比所有 skill 加起来还大
- **agent description 持续加载**：即使未调用 agent，description 也会加入每次 Task
- **verbose 用于 debug**：平时不使用
- **变更后检查**：添加 agent/skill/MCP 后立即运行，尽早发现 creep

## Misskey 专用说明

- Misskey 未在项目中明确注册 MCP server（不存在 `.mcp.json`），因此目前 overhead 的主要部分是 CLAUDE.md 和官方插件的 skills / agents description。
- ECC 插件在用户作用域的 `installed_plugins.json` 中存在，因此即使项目未将其加入 `enabledPlugins`，system reminder 中也会出现 200+ skill。它们的 description 较短，单个 overhead 较小，但可使用本 skill 确认总量。
