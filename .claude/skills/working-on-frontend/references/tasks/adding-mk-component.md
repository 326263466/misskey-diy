# 新增 / 修改 `Mk*` Vue 组件

本页说明在 `packages/frontend/src/components/` 下新增公共 Vue 3 SFC，或对现有组件进行较大修改时的步骤。从 review 角度检查同一套规范的 agent 是 [.claude/agents/vue-component-reviewer.md](../../../../agents/vue-component-reviewer.md)。

## 前提 (直接导致事故 / Critical)

1. **SPDX 头** — `.vue` 使用 HTML 注释 `<!-- ... -->`，`.stories.impl.ts` 使用 TS 注释 `/* ... */`。缺失会导致 CI (`spdx` job) 失败
2. **必须有 `Mk` 前缀** — 公共组件应像 `MkButton.vue` / `global/MkAvatar.vue` 一样，以 `Mk` 开头。页面专用 UI 不加 `Mk`，放在 `pages/` 下
3. **简体中文优先** — 新键添加到 `locales/zh-CN.yml` 或 `packages/i18n/src/zh-cn.ts`。其他 YAML 是 Crowdin 分发目标，只有用户明确要求多语言修改时才直接编辑，保留键、参数及功能含义。详情见 [tasks/adding-i18n-key.md](adding-i18n-key.md)
4. **禁止直接写字符串字面量** — template / JS 中面向用户的文案必须通过 `i18n.ts.<key>` 或 `i18n.tsx.<key>(...)` 引用 → [knowledge/i18n-usage.md](../knowledge/i18n-usage.md)
5. **不要直接调用浏览器标准 UI** — 禁止 `alert()` / `confirm()` / `window.prompt()`，必须使用 `os.alert` / `os.confirm` / `os.popup` → [knowledge/os-api.md](../knowledge/os-api.md)

## 文件位置

| 位置 | 用途 | 命名 |
|---|---|---|
| `packages/frontend/src/components/Mk<Name>.vue` | 普通公共 UI 组件 | `Mk<Name>.vue` |
| `packages/frontend/src/components/global/Mk<Name>.vue` | 由 `components/index.ts` 注册为 Vue 全局组件 (`app.component`)，所有 template 无需 import 即可使用的基础部件 (`MkA` / `MkAvatar` / `MkAcct` 等) | `Mk<Name>.vue` (子目录内也必须有 `Mk` prefix) |
| `packages/frontend/src/components/grid/Mk<Name>.vue` | 表格/网格类部件集 | 同上 |
| `packages/frontend/src/pages/<Name>.vue` | 单个页面专用 UI (不复用) | `Mk` prefix **不需要** |

拿不准时，以“是否可能被其他 `Mk*.vue` import？”判断。Yes 放在 `components/`，No 放在 `pages/`。

需要 story (= 几乎总是需要) 时，也在同一目录创建 `Mk<Name>.stories.impl.ts` → [knowledge/storybook.md](../knowledge/storybook.md)。

## SPDX 头

### `.vue` 文件 (HTML 注释)

```html
<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->
```

`/* ... */` (TS / JS 形式) **不要使用**。现有 `.vue` 文件都采用 HTML 注释形式，为保持适合 SFC 开头的统一格式，应继续使用此形式。

### `.stories.impl.ts` 文件 (TS 注释)

```ts
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
```

## 最小模板

下面是展示简单显示组件最小形式的**组合示例** (不是某个文件的副本)。实际的简单组件示例可参考 [MkInfo.vue](../../../../../packages/frontend/src/components/MkInfo.vue) 等：

```vue
<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, $style[`variant_${variant}`]]">
	<slot></slot>
	<button
		v-if="closable"
		class="_button"
		:class="$style.close"
		:aria-label="i18n.ts.close"
		@click="emit('close')"
	>
		<i class="ti ti-x"></i>
	</button>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	variant?: 'info' | 'warn' | 'danger';
	closable?: boolean;
}>(), {
	variant: 'info',
});

const emit = defineEmits<{
	(ev: 'close'): void;
}>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 14px;
	border-radius: var(--MI-radius);
}

.variant_info {
	background: var(--MI_THEME-infoBg);
	color: var(--MI_THEME-infoFg);
}

.variant_warn {
	background: var(--MI_THEME-infoWarnBg);
	color: var(--MI_THEME-infoWarnFg);
}

.variant_danger {
	background: var(--MI_THEME-error);
	color: var(--MI_THEME-fgOnAccent);
}

.close {
	margin-left: auto;
}
</style>
```

更复杂的情况 (类型泛型 / 2 个 script 块 / `v-model` 联动 / 具名 slot) 见 → [knowledge/component-conventions.md §模板集](../knowledge/component-conventions.md)。

## `<script>` / `<style>` 规范概要

| 项目 | 规范 | 新代码禁止 |
|---|---|---|
| `<script>` 开始标签 | `<script lang="ts" setup>` 或 `<script setup lang="ts">` | `<script>` (无 lang) / Options API |
| Props 定义 | `defineProps<{ ... }>()` (type-only) | runtime object 形式 |
| Emits 定义 | `defineEmits<{ (ev: 'click'): void }>()` (type-only) | runtime array 形式 |
| `<style>` 开始标签 | `<style lang="scss" module>`，通过 `:class="$style.foo"` 引用 | `<style scoped>` (无 module) |
| CSS 值 | `var(--MI_THEME-...)` / `var(--MI-...)` | 硬编码 `#fff` / `rgb(...)` |
| 全局 class | 使用 `_button` / `_panel` / `_selectable` 等 | — |
| 图标 | Tabler icons 类 `<i class="ti ti-info-circle">` | 内联 SVG / 其他图标集 |

详情和模板集见 → [knowledge/component-conventions.md](../knowledge/component-conventions.md) / [knowledge/scss-modules.md](../knowledge/scss-modules.md)。

## i18n 用法区别

无参数 → `i18n.ts.<key>` / 有参数 → `i18n.tsx.<key>(...)`。详情见 → [knowledge/i18n-usage.md](../knowledge/i18n-usage.md)。

需要新增键时 → [tasks/adding-i18n-key.md](adding-i18n-key.md)。

## `os.*` 辅助函数

`os.alert` / `os.confirm` / `os.popup` / `os.toast` / `os.popupMenu` 等。详情见 → [knowledge/os-api.md](../knowledge/os-api.md)。

## 可访问性最低要求

1. **可点击元素首选 `<button class="_button">`**。不得不使用 `<div @click>` 时，必须补齐 `role="button"` + `tabindex="0"` + `@keydown.enter` / `@keydown.space.prevent` 四项
2. **表单元素 (`<input>` / `<select>` / `<textarea>`) 需关联 `<label>` 或使用 `aria-label`**
3. **保持 `:disabled` 绑定与 `aria-disabled` 一致**。处理函数中也要提前 return
4. 确认能否**仅通过键盘完成操作** (Tab 移动 focus / Enter 确认)
5. ARIA 属性保持最少

详细检查清单与现有示例 (`MkButton.vue` / `MkSwitch.vue`) 见 → [knowledge/component-conventions.md §a11y](../knowledge/component-conventions.md)。

## 同时放置 Storybook

公共 `Mk*` 组件需将 `Mk<Name>.stories.impl.ts` 放在**同一目录** (包括子目录)。详情见 → [knowledge/storybook.md](../knowledge/storybook.md)。

## 验证流程

```bash
# 类型检查 (vue-tsc)
pnpm --filter frontend typecheck

# ESLint (全部规范)
pnpm --filter frontend eslint

# 对单个文件运行 ESLint --fix
pnpm exec eslint --fix packages/frontend/src/components/Mk<Name>.vue

# 在 Storybook 中目视检查
pnpm --filter frontend storybook-dev    # localhost:6006

# Vitest unit test (若有 component spec)
pnpm --filter frontend test
```

## 与现有组件保持一致

- 阅读 1-2 个用途相似的现有 `Mk*`，统一 props 命名 (`primary` / `danger` / `small` 等形容词，不使用 `onClose` 而采用 `emit('close')` 等)
- 使用全局 utility class (`_button` / `_panel` / `_selectable` / `_gaps_m`) 可避免编写独立样式 → [knowledge/scss-modules.md](../knowledge/scss-modules.md)
- 较大功能应在 Storybook 中覆盖所有形式 (variant / size / disabled / loading)

## 参考代码

- [MkInfo.vue](../../../../../packages/frontend/src/components/MkInfo.vue) — simple SFC 示例
- [MkButton.vue](../../../../../packages/frontend/src/components/MkButton.vue) — 通用按钮 (a11y / `_button` global class)
- [MkInput.vue](../../../../../packages/frontend/src/components/MkInput.vue) — generic + 2 个 script 块示例
- [MkSelect.vue](../../../../../packages/frontend/src/components/MkSelect.vue) — `defineModel` + 具名 slot 示例
- [MkSwitch.vue](../../../../../packages/frontend/src/components/MkSwitch.vue) — 包含 a11y 的自定义 UI
- [MkButton.stories.impl.ts](../../../../../packages/frontend/src/components/MkButton.stories.impl.ts) — 多 story 的 Storybook 模板
- [packages/frontend/src/os.ts](../../../../../packages/frontend/src/os.ts) — UI 操作 API 列表
- [packages/frontend/src/i18n.ts](../../../../../packages/frontend/src/i18n.ts) — `i18n.ts` / `i18n.tsx` 实现
