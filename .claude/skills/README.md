# `.claude/skills/` — 项目自定义技能

将 Misskey 常见任务的**自定义技能**放在 `.claude/skills/<name>/SKILL.md`，便于 Claude 执行。

frontmatter (`name` + `description`) 是 Claude **判断是否自动调用技能**的唯一线索。`description` 应具体且全面地说明用途，并使用 pushy 的触发词（例："Use whenever ..."、"Must be consulted before any ..."），让技能更容易被发现。

本文不维护手写技能列表，以免过时；各 `SKILL.md` 的 frontmatter 负责自我说明。

## 结构原则

遵循 Anthropic 官方的 [Agent Skills 最佳实践](https://platform.claude.com/docs/ja/agents-and-tools/agent-skills/best-practices)，采用以下结构：

- **SKILL.md 不超过 500 行**，最好是 30～80 行的索引。
- 详细内容分为 `references/tasks/`（步骤）和 `references/knowledge/`（规范、背景知识）(progressive disclosure)
- 链接原则上只保留**指向 references 的 1 层链接**（例外：允许链接到其他 skill / agent）
- 文件系统中的 references 在读取前不占上下文。

包含来自 ECC (everything-claude-code) 的 MIT 技能时，应在文件开头的 SPDX 头以及 [.claude/THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md) §1 注明来源。

## 新增技能

- 创建 `.claude/skills/<name>/SKILL.md`，包含 YAML frontmatter（`name`、`description`）和 Markdown 正文。
- description 使用**第三人称的 "Use when ..." 形式**，涵盖主要关键词。加入 pushy 的触发词 ("Must be consulted before ...")
- 不要设置 `disable-model-invocation: true`（以便 auto-invoke）
- 主要参考文件的链接使用相对于各 markdown 文件的路径，例如 `../../../../packages/backend/...`。不要使用绝对路径，因为它依赖 contributor 的主目录
- 拆分详细内容时，按 `references/tasks/`（步骤）和 `references/knowledge/`（知识）组织。
- 建议通过 `/skill-creator`（官方 skill-creator 技能）的指南创建技能

## 相关说明

- 由于设计上会通过各技能的 description 自动索引，因此本文件和 `AGENTS.md` 都不维护已实现技能的手写索引（列表）（手写索引会过时，故以 frontmatter 的 description 作为唯一索引）
- 可用 [/harness-audit](../commands/harness-audit.md) 评估技能配置是否合理。
