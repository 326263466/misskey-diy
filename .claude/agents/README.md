# `.claude/agents/` — 项目专用子代理

将专注于 Misskey 特定领域的审查或调查代理放在 `.claude/agents/<name>.md`。

frontmatter (`name` + `description` + `tools`) 是 Claude **判断是否自动调用代理**的唯一线索。`description` 应**仅围绕影响调用判断的领域、路径、文件类型和专用检查简洁地书写**（动词 + 对象 + 触发条件）。不要穷举正文 checklist 的所有项目，而应选择能够与其他 reviewer 区分、信息明确的关键词。

本文不手工维护代理列表，以免过时；各 `<name>.md` 的 frontmatter 负责自我说明。

## 与其他审查方式的分工

为避免增加过多审查环节，按以下方式分工：

- **这 `.claude/agents/` 中的 2 个代理**：对 backend endpoint / Vue SFC 进行 **Misskey 专用的机械检查**（endpoint-list 注册遗漏、misskey-js 重新生成遗漏、简中源与已授权的多语言编辑、配套 Storybook 等）。
  只用于值得在独立上下文中检查差异的领域。
- **`pr-review-toolkit` 插件 (code-reviewer / silent-failure-hunter 等)**：不依赖语言的通用代码质量、缺陷和设计审查。不检查 Misskey 专用规范
- **`working-on-*` skill 的 checklist**：**写代码时**的自查（是实现指南，而非专用于审查）

Misskey 专用规范的机械检查由本 agent 负责，通用质量由 pr-review-toolkit 负责，实现中的指导由 skill 负责，彼此分工。

## 设计原则

- `tools` 限制为**无编辑权限**（不提供 Edit/Write），自动从相对于 PR baseline（`git merge-base origin/develop HEAD`）的差异中确定审查范围
- 提取差异以 `git merge-base origin/develop HEAD` 作为 baseline（覆盖整个 PR / 分支）。不要只用 `git diff HEAD`，因为它**只能提取未提交差异，已提交的 PR 会被误判为空**
- `description` 既是调用判断的线索，也会在每次启动 Task 工具时持续加载（即使未调用该代理）。**仅保留其他描述无法替代、信息明确的触发词，保持简洁**（与通用 reviewer 重复的用词和冗长列举，只会增加 context-budget 的 overhead，无助于被发现）。可通过 [/harness-audit](../commands/harness-audit.md) / [context-budget skill](../skills/context-budget/SKILL.md) 检查合理性
- 规范的**正本位于 `.claude/skills/*/references/`**。agent 的 checklist 是其**派生副本**（为使 subagent 无需读取 skill 也能工作，内容保持自足）。修改规范时，先修改 references，再同步 agent——两者不一致说明同步遗漏，应以 references 为准

## 新增代理

- 创建 `.claude/agents/<name>.md`，包含 YAML frontmatter（`name` / `description` / `tools`）和 Markdown 正文。
- `description` 用于调用判断，应列出目标领域、主要检查项和触发条件。但由于会持续加载，**应只保留信息明确的关键词，保持简洁**（见构成方针中的对应项目）
- 专用于审查时，将工具限制为 `tools: Read, Grep, Glob, Bash`（不给 Edit/Write）。**注意：`Bash` 能执行任意 shell 命令，是强大的权限**；审查时对 `git diff` / `git ls-files` / `grep` / `sed` 等命令**仅限只读使用**。正文中的示例和指令不应包含写入、删除或网络发送操作（代理正文承担约束作用）
- 主要参考文件的链接使用相对于各代理 markdown 的路径，例如 `../../packages/backend/...`。不要使用绝对路径，因为它依赖 contributor 的主目录
