# SCSS Modules / CSS 变量 / utility class

本页汇总 Misskey 的 SCSS 规范：`<style lang="scss" module>` 的写法、`--MI_THEME-*` / `--MI-*` CSS 变量的区别，以及全局 utility class 列表。

## CSS 变量的区别

Misskey 主题系统由两类 CSS 变量组成。新样式**必须通过变量设置**。直接硬编码 `#fff` / `rgb()` / `rgba()` 会被 vue-component-reviewer 记为 Major 问题。

### `--MI_THEME-*` (依赖主题)

颜色随用户选择的主题 (light / dark / 自定义主题) 变化。定义位于 `packages/frontend-shared/themes/_dark.json5` 等文件。

| 变量 | 用途 |
|---|---|
| `--MI_THEME-bg` | 页面背景 |
| `--MI_THEME-panel` | 卡片 / 面板背景 |
| `--MI_THEME-panelHighlight` | 高亮面板 |
| `--MI_THEME-fg` | 正文文字颜色 |
| `--MI_THEME-fgHighlighted` | 高亮文字颜色 |
| `--MI_THEME-fgOnPanel` | 面板上的文字 |
| `--MI_THEME-fgOnAccent` | accent 色背景上的文字 (≒白色系) |
| `--MI_THEME-accent` | 主强调色 (链接、active state) |
| `--MI_THEME-accentedBg` | accent 系的浅色背景 |
| `--MI_THEME-divider` | 分隔线 |
| `--MI_THEME-error` | 错误色 |
| `--MI_THEME-warn` / `--MI_THEME-infoWarnBg` / `--MI_THEME-infoWarnFg` | 警告样式 |
| `--MI_THEME-infoBg` / `--MI_THEME-infoFg` | 信息提示样式 |
| `--MI_THEME-buttonBg` / `--MI_THEME-buttonHoverBg` | 按钮背景 |
| `--MI_THEME-inputBorder` / `--MI_THEME-inputBorderHover` | 表单边框 |
| `--MI_THEME-focus` | focus ring 颜色 |
| `--MI_THEME-link` | 链接颜色 |
| `--MI_THEME-mention` / `--MI_THEME-hashtag` | 提及 / 话题标签 |

需要完整列表时，直接阅读 `packages/frontend-shared/themes/_light.json5` 更快 (JSON5 包含全部键)。

### `--MI-*` (UI 公共常量，与主题无关)

| 变量 | 用途 |
|---|---|
| `--MI-radius` | 标准圆角 (`12px`) |
| `--MI-margin` | 标准间距 (大，`16px` / 移动端为 `10px`) |
| `--MI-marginHalf` | 标准间距的一半 |
| `--MI-modalBgFilter` | 模态背景 (backdrop) 滤镜 |

使用 `var(--MI-radius)` 可统一整个应用的圆角大小。若直接写 `border-radius: 12px;`，后续需要修改圆角时，就要逐处修改。

### 硬编码的例外

原则上禁止硬编码颜色，但以下情况可以接受：

- `transparent` / `currentColor` / `none` 等 CSS 关键字
- 只需动态调整 alpha → 使用 `color-mix(in srgb, var(--MI_THEME-fg) 50%, transparent)` 等方式合成
- 图标大小等尚未定义 CSS 变量的数值常量 (`font-size: 14px;` 等为 OK)

## 全局 utility class

这些全局 class 定义在 `packages/frontend/src/style.scss`。与 `<style module>` 中的类**同时使用** (不是 `:class="[$style.root, '_button']"`，而是直接写 HTML 的 `class="_button"` 属性)。

下表只列出**常用代表例**，并不完整 (class 会随时增减，因此此列表容易过时)。需要核对 class 是否存在 / 查看实现时，直接阅读作为准确基准的 [packages/frontend/src/style.scss](../../../../../packages/frontend/src/style.scss) (可用 `grep -nE '^\._' packages/frontend/src/style.scss` 列出已定义 class)。

| class | 含义 |
|---|---|
| `_button` | 可点击的无装饰基础样式 (仅重置 `appearance:none` + `cursor:pointer` + disabled cursor。**不包含** focus ring 或 ripple — 需要 ripple 时使用 `MkButton.vue`)。添加到 `<button>` 或 `<a>` 上 |
| `_buttonPrimary` | `_button` + accent 色背景 (确认操作) |
| `_buttonGradate` | `_button` + 渐变背景 |
| `_panel` | 卡片 / 面板外框 (背景 + 圆角 + `overflow:clip`，不包含 shadow) |
| `_selectable` | 允许选择文字 (Misskey 默认限制正文以外的文字选择) |
| `_selectableAtomic` | 将子元素作为一个整体选择 |
| `_noSelect` | 禁止选择文字 |
| `_nowrap` | `white-space: nowrap;` |
| `_help` | accent 色 + `cursor: help` (用于帮助图标) |
| `_textButton` | accent 色文字按钮 (hover 时显示下划线) |
| `_link` | 强调文字链接 |
| `_gaps` | 纵向 flex (`display: flex; flex-direction: column; gap: var(--MI-margin);`) |
| `_gaps_m` / `_gaps_s` | 同样为纵向 flex，gap 固定 (`21px` / `10px`) |
| `_margin` | 标准 margin (= `--MI-margin`) |
| `_shadow` | 标准 shadow (`box-shadow`) |
| `_popup` | 用于 popup / dropdown (背景 + 圆角 + `contain`，不包含 shadow) |
| `_acrylic` | 半透明 + backdrop blur (亚克力风格) |

用法：

```vue
<template>
<button class="_button _buttonPrimary" :class="$style.action" @click="onClick">
	{{ i18n.ts.save }}
</button>
</template>

<style lang="scss" module>
.action {
	padding: 8px 24px;
	/* _buttonPrimary 提供背景色和 focus ring，因此不在这里编写 */
}
</style>
```

## `<style lang="scss" module>` 的特殊语法

### 用 `:global(...)` 退出 module 作用域

`<style lang="scss" module>` 中的类名会在构建时被哈希化，其他组件无法引用。只有需要有意绕过此隔离 (为子组件中的特定类或外部库的类设置样式) 时，才使用 `:global(...)`：

```scss
.root {
	:global(.someThirdPartyClass) {
		color: var(--MI_THEME-fg);
	}
}
```

通常很少使用。

### 用 `:deep(...)` 设置子组件内部样式

```scss
.root :deep(.child-internal-class) {
	color: var(--MI_THEME-accent);
}
```

这也不宜频繁使用 (直接修改子组件通常更合适)。

## 命名

- module class 通常使用 **camelCase** (`root` / `inputCore` / `headerText`)
- 不使用 BEM 风格的 `block__element--modifier` (CSS Modules 已哈希化，无需担心名称冲突)
- 状态 modifier 通过 `&.active` / `&.disabled` 等形式嵌套

## 常见 review 问题

- 硬编码 `#fff` / `#000` / `rgba(0, 0, 0, 0.5)` → 改用 `var(--MI_THEME-fg)` / `var(--MI_THEME-bg)` / `color-mix(...)` 等
- 使用 `<style scoped>` (不是 module) → 改为 `<style lang="scss" module>`，并通过 `:class="$style.foo"` 引用
- 自行编写 `border-radius: 8px; padding: 14px;` → 使用 `_panel` global class 即可避免
- 自行编写 button styling → 以 `_button` global class 作为 base
