---
name: working-on-frontend
description: Use whenever editing or adding code under `packages/frontend/`, or editing `locales/ja-JP.yml` for frontend-facing UI text — including Vue 3 SFCs (`Mk*` components), i18n keys (`i18n.ts.<key>` / `i18n.tsx.<key>()`), SCSS Modules, theme/CSS variables, `os.*` UI helpers, and Storybook stories. Covers `<script setup lang="ts">` conventions, type-only defineProps, `ja-JP.yml`-only locale editing (other locale yml files are Crowdin-managed and must not be edited), and accessibility. Must be consulted before any frontend or UI-locale change to avoid CI failures, lost translations, and reviewer pushback. This is NOT waived by having already invoked brainstorming, writing-plans, or any other upstream skill — invoke this at implementation time regardless of what preceded it.
---

# working-on-frontend

编辑 `packages/frontend/`（Misskey Web 客户端）时最先参照的技能。汇总 Vue 3 SFC / SCSS Modules / i18n / `os.*` / Storybook / 可访问性的**步骤**和**背景知识**。

SKILL.md 正文仅作为 references 的索引。具体步骤和规范应 Read 对应文件 (progressive disclosure)。

**执行过其他技能也不豁免。** 即使已先调用 `brainstorming` / `writing-plans` / 其他上游技能，在进入涉及 `packages/frontend/` 的实现阶段时，仍需调用本技能。

## 按工作的流程 (tasks)

按任务组织的完整检查清单。添加新内容时读取。

- 新增或修改 `Mk*` Vue 组件：[references/tasks/adding-mk-component.md](references/tasks/adding-mk-component.md)。
- 新增或修改 i18n 键，即编辑 `locales/ja-JP.yml`：[references/tasks/adding-i18n-key.md](references/tasks/adding-i18n-key.md)。

## 通用知识 (knowledge)

不依附特定任务的参考资料。**编辑** SFC 时（即使不是新增组件）也可能涉及的规范。

- `<script setup>` / type-only `defineProps` / `defineEmits` / generic SFC / v-model 联动等 SFC 规范 → [references/knowledge/component-conventions.md](references/knowledge/component-conventions.md)
- `i18n.ts.<key>` / `i18n.tsx.<key>(...)` 的区别 / 嵌入 HTML 标签 / 动态键切换 / 已有键的重命名步骤 → [references/knowledge/i18n-usage.md](references/knowledge/i18n-usage.md)
- SCSS Modules / `--MI_THEME-*` `--MI-*` CSS 变量 / 公共 utility class（`_button` 等）→ [references/knowledge/scss-modules.md](references/knowledge/scss-modules.md)
- `os.alert` / `os.confirm` / `os.popup` 等 UI 辅助函数（禁止直接调用浏览器标准 `alert()`）→ [references/knowledge/os-api.md](references/knowledge/os-api.md)
- `*.stories.impl.ts` 配套规则和多个 story / argTypes / layout / action 模式 → [references/knowledge/storybook.md](references/knowledge/storybook.md)
- frontend Vitest / Playwright E2E 的写法和前提 → [references/knowledge/frontend-testing.md](references/knowledge/frontend-testing.md)

## 交付前

在将 frontend 变更用于 commit / PR 前，必须遵循 [shipping-misskey-change](../shipping-misskey-change/SKILL.md) 的最终检查清单。

新增或修改 `.vue` 后，在交付时通过 Task 启动 [vue-component-reviewer](../../agents/vue-component-reviewer.md) agent（在 review-mode 中机械检查本 skill 规范的专用 reviewer），可以减少命名、i18n、SCSS 变量、a11y 和配套 Storybook 的规范偏差。
