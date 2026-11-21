# 明确请求时更新 CHANGELOG.md 的 Unreleased 章节

仅在用户明确要求编辑 CHANGELOG 时阅读的格式参考。
通常的实现和修复不编辑它。

## 章节结构

`## Unreleased` 下有 **3 个子章节**：

- `### General` — 通用 / 跨领域的变更
- `### Client` — `packages/frontend` 相关
- `### Server` — `packages/backend` 相关

## 条目格式

以 `- <Prefix>: <概要>` 格式添加到对应子章节。Prefix 首字母大写。

```text
- Enhance: 改进帖子详情中的可见范围显示
- Fix: 修复通知延迟约 10 秒的问题
- Feat: 添加新功能
```

| Prefix | 用途 |
|---|---|
| `Feat:` | 添加新功能 |
| `Enhance:` | 改进现有功能 |
| `Fix:` | 修复缺陷 |
| `Note:` | 非功能变更，但希望告知用户的事项（设置重置、添加 config 项、不兼容的行为变化等） |

`Note:` 用于传达“更新后用户应了解的注意事项”，而非 Feat / Enhance / Fix 这样的变更本身（例：`- Note: 更新后，声音相关设置将重置`）。放在对应子章节中，格式为 `- Note: ...`。有些版本也会在 `## <version>` 下单独设置 `### Note` 子章节（现有历史记录中两种形式都有）。新增时应遵循附近已有条目的写法。

## 不应修改的范围

- 不修改 `## Unreleased` **以外**的章节（过去版本）
- 保留 `## Unreleased` 标题及 3 个空子章节的骨架（发布脚本依赖此结构）

## 操作步骤（手动填写时）

1. 打开 `CHANGELOG.md`，找到 `## Unreleased` 章节
2. 确认目标子章节（`### General` / `### Client` / `### Server`）的状态
   - **为空（仅有 placeholder）**：标题下只有一行单独的 `-` → 用 `- Feat: ...` 等**替换**
   - **已有条目**：已有 1 行或多行 `- Enhance: ...` / `- Fix: ...` 等 → 在已有条目的 **末尾** **追加**
3. 不调整顺序（便于审查差异）
4. 使用 `git diff CHANGELOG.md` 确认只添加了 1 行

## 示例

| 参数示例 | 结果 |
|---|---|
| server, `Fix: 修复通知延迟的问题` | 在 `### Server` 末尾追加 `- Fix: 修复通知延迟的问题` |
| client, `Enhance: 改进帖子显示` | 在 `### Client` 末尾追加 `- Enhance: 改进帖子显示` |
| general, `Feat: 添加新功能` | 将 `### General` 的 placeholder `-` 替换为 `- Feat: 添加新功能` |

## 与提交消息格式的区别

CHANGELOG 与提交消息的**格式不同**：

- CHANGELOG: `- Enhance: ノートの表示を改善`（首字母大写的英文 Prefix + 冒号 + 日文正文）
- 提交消息: `enhance(frontend): improve note display`（小写 + 作用域 + 冒号 + 英文正文。详情见 [CONTRIBUTING.md](../../../../../CONTRIBUTING.md)）

在同一个 PR 中更新两者时，不要混淆。
