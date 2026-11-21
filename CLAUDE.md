# Misskey – Claude Code Guide

规则正文见 [AGENTS.md](AGENTS.md)（与 Codex / Copilot 共用的唯一来源）。本文件是 Claude Code 的简单包装，通过 `@AGENTS.md` 语法在会话开始时将正文规范载入上下文。

Claude Code 专用的辅助内容 (skills / agents / slash commands / docs) 已提交在 `.claude/` 下。个人本地配置放在 `.claude/settings.local.json`，MCP 认证信息放在 `.claude/.credentials.json`（两者均已加入 `.gitignore`）。

@AGENTS.md
