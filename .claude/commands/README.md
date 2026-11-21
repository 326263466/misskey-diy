# `.claude/commands/` — 项目专用斜杠命令

为便于通过 `/command-name` 调用 Misskey 开发中反复使用的工作流，将其以 `.claude/commands/<name>.md` 的形式放置。

本文件不维护已实现命令的列表（因为会过时）。各 `<name>.md` 的 frontmatter (`description`) 负责自我说明。

目前只保留来自 ECC ([everything-claude-code](https://github.com/affaan-m/everything-claude-code)) 的 MIT 许可命令；Misskey 专用斜杠命令已废止，并整合到 `.claude/skills/` 下的技能中。MIT 来源见 [.claude/THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md)。

## 设计原则

- Misskey 专用工作流原则上整合到 `.claude/skills/`（因为 description 会自动索引。命令只有在用户输入 `/name` 时才启动）
- 如果 `superpowers`、`pr-review-toolkit` 等插件已有合适命令，就不要重复新增。

## 新增命令（仅在技能无法表达时）

- frontmatter 至少指定 `description`。需要参数时指定 `argument-hint`，并尽可能设置 `allowed-tools`（尽量减少 permission prompt）
- 含有长时间构建（超过 2 分钟）的命令，不使用内联 `` !`<cmd>` ``，而是在正文中指明调用 `Bash` 工具时的 `timeout`
- 主要参考文件的链接使用相对于各命令 markdown 的路径。不要使用绝对路径，因为它依赖 contributor 的主目录
