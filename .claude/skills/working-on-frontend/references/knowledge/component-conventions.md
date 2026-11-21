# Vue SFC 规范、模板集 + a11y 检查清单

本页汇总 Misskey 的 Vue 3 SFC 规范，以及新增 `Mk*` 组件 / 编辑现有组件时使用的模板 / 可访问性要求。

## 目录

- [SFC 写法基础](#sfc-写法基础)
- [`<script>` / `<style>` 规范](#script--style-规范)
- [模板集](#模板集)
  - [simple (`<slot>` + 简单 props)](#simple-slot--简单-props)
  - [generic + 2 个 script 块](#generic--2-个-script-块)
  - [`defineModel` 与 v-model 联动](#definemodel-与-v-model-联动)
  - [通过 emit + 具名 slot 从外部接入行为](#通过-emit--具名-slot-从外部接入行为)
- [a11y 检查清单](#a11y-检查清单)

## SFC 写法基础

默认使用 Composition API + `<script setup lang="ts">` (新代码不引入 Options API)。需要放置类型声明或 module 作用域的工具函数时，可以额外放置与 setup 块**配合使用**的 `<script lang="ts">` 块 (例：[MkInput.vue](../../../../../packages/frontend/src/components/MkInput.vue) 先在独立块中声明 `SupportedTypes` 类型，再编写 setup)。SCSS 使用 **CSS Modules** 编写，采用 `<style lang="scss" module>`。

```vue
<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
  <div :class="$style.root">
    <!-- ... -->
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
// ...
</script>

<style lang="scss" module>
.root {
  /* ... */
}
</style>
```

## `<script>` / `<style>` 规范

| 项目 | 规范 | 新代码禁止 |
|---|---|---|
| `<script>` 开始标签 | `<script lang="ts" setup>` 或 `<script setup lang="ts">` (顺序不限) | `<script>` (无 lang) / Options API (`export default { data() {...} }`) |
| Props 定义 | `defineProps<{ ... }>()` (type-only) | runtime object 形式 `defineProps({ name: { type: String } })` |
| Emits 定义 | `defineEmits<{ (ev: 'click'): void }>()` (type-only) | runtime array 形式 `defineEmits(['click'])` |
| 类型泛型 | 通过 `<script setup lang="ts" generic="T extends ...">` 属性传入。需要复杂类型声明时使用 **2 个块的结构** ([generic 模式](#generic--2-个-script-块)) | — |
| `<style>` 开始标签 | `<style lang="scss" module>`，通过 `:class="$style.foo"` 引用 | 新代码不使用 `<style scoped>` (无 module) (legacy 中混用) |
| CSS 值 | 使用 `var(--MI_THEME-...)` (主题) / `var(--MI-...)` (UI 公共常量) | 硬编码 `#fff` / `rgb(...)` / `rgba(...)` ([scss-modules.md](scss-modules.md)) |
| 全局 class | 使用 `_button` / `_panel` / `_selectable` / `_buttonPrimary` 等 global utility class | — |
| 图标 | Tabler icons 类 `<i class="ti ti-info-circle">` | 内联 SVG / 其他图标集 |

## 模板集

### simple (`<slot>` + 简单 props)

下面是展示 `<slot>` + props + `withDefaults` 典型模式的**组合示例** (不是某个文件的副本)。实际的简单组件示例可参考 [MkInfo.vue](../../../../../packages/frontend/src/components/MkInfo.vue) 等。

```vue
<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.warn]: variant === 'warn' }]" class="_selectable">
	<i v-if="variant === 'warn'" class="ti ti-alert-triangle" :class="$style.icon"></i>
	<i v-else class="ti ti-info-circle" :class="$style.icon"></i>
	<div><slot></slot></div>
</div>
</template>

<script lang="ts" setup>
const props = withDefaults(defineProps<{
	variant?: 'info' | 'warn';
}>(), {
	variant: 'info',
});
</script>

<style lang="scss" module>
.root {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 12px 14px;
	font-size: 90%;
	background: var(--MI_THEME-infoBg);
	color: var(--MI_THEME-infoFg);
	border-radius: var(--MI-radius);

	&.warn {
		background: var(--MI_THEME-infoWarnBg);
		color: var(--MI_THEME-infoWarnFg);
	}
}

.icon {
	margin-right: 4px;
}
</style>
```

要点：

- 需要默认值时，使用 `withDefaults(defineProps<{...}>(), { ... })` (保持 type-only 即可传入默认值)
- `_selectable` 是允许选择正文的 global utility class (参考 [scss-modules.md](scss-modules.md))
- `<i class="ti ti-...">` 使用 Tabler icons。通过 `v-if` 切换不同 variant 的图标是常用模式

### generic + 2 个 script 块

参考：[MkInput.vue](../../../../../packages/frontend/src/components/MkInput.vue)

需要接收类型泛型，又不希望在 setup 块中编写类型计算或 `type` 别名声明时，可以采用**并列放置类型声明用 `<script lang="ts">` 和 setup 用 `<script lang="ts" setup>` 两个块**的结构。

```vue
<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<button
		v-for="item in items"
		:key="String(item.value)"
		class="_button"
		:class="[$style.item, { [$style.active]: item.value === modelValue }]"
		@click="select(item.value)"
	>
		{{ item.label }}
	</button>
</div>
</template>

<script lang="ts">
// module scope：只放类型 / 常量 / 纯函数。setup 内可以访问。
export type ChoiceItem<T> = {
	value: T;
	label: string;
};
</script>

<script lang="ts" setup generic="T extends string | number">
const props = defineProps<{
	modelValue: T;
	items: ChoiceItem<T>[];
}>();

const emit = defineEmits<{
	(ev: 'update:modelValue', value: T): void;
}>();

function select(value: T) {
	emit('update:modelValue', value);
}
</script>
```

要点：

- 添加 `generic="T extends string | number"` 约束，可将 `v-model` 传入的类型限定为 `string` / `number`
- 使用两个块的结构，是因为 **setup 块内不能编写 `export type`**
- 这种写法常用于 `MkSelect.vue` 等导出复杂类型的组件

### `defineModel` 与 v-model 联动

参考：[MkSelect.vue](../../../../../packages/frontend/src/components/MkSelect.vue), [MkRadios.vue](../../../../../packages/frontend/src/components/MkRadios.vue)

使用 `defineModel` 可以将 `props.modelValue` + `emit('update:modelValue', v)` 两行合并为一行。

```vue
<template>
<label :class="[$style.root, { [$style.disabled]: disabled }]">
	<input
		v-model="checked"
		type="checkbox"
		:class="$style.input"
		:disabled="disabled"
	>
	<span :class="$style.label"><slot></slot></span>
</label>
</template>

<script lang="ts" setup>
const checked = defineModel<boolean>({ required: true });

const props = defineProps<{
	disabled?: boolean;
}>();
</script>
```

要点：

- `defineModel<boolean>()` 会**自动生成 `props.modelValue` 和 `emit('update:modelValue', v)`**。返回值是 `Ref`，因此修改 `checked.value = ...` 就会触发 emit
- 传入 `defineModel('foo')` 这类参数，可建立 `v-model:foo` (`props.foo` + `emit('update:foo', v)`) 联动
- 新文件的 v-model 联动原则上使用 `defineModel` (手写 `props.modelValue` + `emit` 只在现有代码中保留)

### 通过 emit + 具名 slot 从外部接入行为

下面是展示 emit + 具名 slot 典型模式的**组合示例** (不是某个文件的副本)。它将点击时的处理交给调用方 (确认 UI 等)。[MkButton.vue](../../../../../packages/frontend/src/components/MkButton.vue) 本身是只 emit `(ev: 'click', payload: PointerEvent)` 的单一功能按钮，结构与此组合示例不同。

```vue
<template>
<div :class="$style.root" class="_panel">
	<div :class="$style.header">
		<slot name="header">{{ i18n.ts.confirm }}</slot>
	</div>
	<div :class="$style.body">
		<slot></slot>
	</div>
	<div :class="$style.footer">
		<button class="_button" :class="$style.cancel" @click="emit('cancel')">
			{{ i18n.ts.cancel }}
		</button>
		<button class="_button _buttonPrimary" :class="$style.ok" @click="emit('ok')">
			{{ i18n.ts.ok }}
		</button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

const emit = defineEmits<{
	(ev: 'ok'): void;
	(ev: 'cancel'): void;
}>();
</script>
```

要点：

- 可以同时使用具名 slot (`<slot name="header">`) 和无名 slot (`<slot></slot>`)
- `_panel` / `_button` / `_buttonPrimary` 是 global utility class，不要自行编写相同样式
- `emit('ok')` 等简单 emit 只负责转发，`os.confirm` 等实际确认 UI 的启动由调用方负责 (以便测试和替换)

## a11y 检查清单

以下汇总 Misskey PR review 中常见的 a11y 问题。新增 / 编辑现有组件时，应满足下列要求。

### 可点击元素

#### 首选：`<button class="_button">`

```vue
<button class="_button" :class="$style.action" :disabled="disabled" @click="onClick">
	{{ i18n.ts.save }}
</button>
```

- `_button` global class 是去除按钮装饰的重置样式 (无背景/边框 + `cursor: pointer` + disabled cursor)。它**不提供** focus ring 或 ripple — 需要 ripple 按钮时，使用 `MkButton.vue` 组件
- `<button>` 默认具有 `tabindex` / Enter / Space / `aria-disabled` 行为和浏览器标准的 focus ring，因此无需额外编写 ARIA
- 若不希望 form 中的按钮意外 submit，请显式设置 `type="button"` (省略时按 `type="submit"` 处理)

#### 不得不使用 `<div @click>` 时

若因装饰或布局限制无法使用 `<button>`，务必补齐**四项配套能力**。

```vue
<div
	role="button"
	tabindex="0"
	:aria-disabled="disabled"
	:class="$style.fakeButton"
	@click="onClick"
	@keydown.enter="onClick"
	@keydown.space.prevent="onClick"
>
	<slot></slot>
</div>
```

| 属性 / 处理函数 | 为什么需要 |
|---|---|
| `role="button"` | 让屏幕阅读器将其读作按钮 |
| `tabindex="0"` | 允许键盘聚焦 |
| `@keydown.enter` | 按 Enter 触发 (模拟原生 `<button>` 行为) |
| `@keydown.space.prevent` | 按 Space 触发 + 防止页面滚动 |
| `:aria-disabled` | 除了 disabled 样式，也传达状态 |

最常见的错误是只添加 click，忘记 `@keydown.enter`。

#### 原则上禁止用 `<a>` 代替按钮

不跳转 URL 的 `<a href="#" @click.prevent>` 在 a11y / SEO 两方面都不合适。链接使用 `<MkA>` ([MkA.vue](../../../../../packages/frontend/src/components/global/MkA.vue))，操作使用 `<button>`。

### 表单元素

#### 关联 `<label>`

```vue
<!-- ✅ 用 for / id 关联 -->
<label :for="id">{{ i18n.ts.username }}</label>
<input :id="id" v-model="username" type="text">

<!-- ✅ 用 label 包裹 (无需 id) -->
<label>
	{{ i18n.ts.username }}
	<input v-model="username" type="text">
</label>
```

使用通过 slot 接收 label 的公共组件 ([MkInput.vue](../../../../../packages/frontend/src/components/MkInput.vue), [MkSwitch.vue](../../../../../packages/frontend/src/components/MkSwitch.vue))，即可自然满足此规范。

#### 用 `aria-label` 替代

不希望显示 slot 或 label (例如纯图标按钮) 时，使用 `aria-label`：

```vue
<button class="_button" :aria-label="i18n.ts.close" @click="emit('close')">
	<i class="ti ti-x"></i>
</button>
```

`aria-label` 的值也必须经过 i18n (禁止直接写英文)。

**实际情况：** 当前代码中 `aria-label` 用例本身很少 (图标的 hover 提示使用 `:title="i18n.ts..."`，但 `title` 是 tooltip，不能替代面向屏幕阅读器的标签)。因此，此处将 aria-label 作为 a11y 最佳实践推荐，而非已确立的惯例。新增纯图标按钮时，建议添加。

### 保持 `:disabled` 与 `aria-disabled` 一致

- 原生 `<button :disabled>` 会由浏览器阻止 click，但 `<div role="button">` 不会。除了设置 `aria-disabled`，**处理函数也必须提前 return**：

```ts
function onClick() {
	if (props.disabled) return; // ← 缺少此判断，disabled 时也会触发
	// ...
}
```

### 键盘操作

- Tab 应能到达所有可操作元素 (不要随意添加 `tabindex="-1"`)
- 打开模态框 / popup 后，应考虑 focus trap ([MkModal.vue](../../../../../packages/frontend/src/components/MkModal.vue) 等现有组件内部已处理)
- 列表项也应考虑方向键操作。通过 Space / Enter 打开或确认的 UI，可参考 `MkSelect.vue` 的 `@keydown.space.enter` (打开菜单) 模式

### 现有实现参考

| 模式 | 现有组件 |
|---|---|
| 标准按钮 | [MkButton.vue](../../../../../packages/frontend/src/components/MkButton.vue) |
| 自定义 UI 也满足 a11y | [MkSwitch.vue](../../../../../packages/frontend/src/components/MkSwitch.vue) |
| input + label slot | [MkInput.vue](../../../../../packages/frontend/src/components/MkInput.vue) |
| 支持键盘操作的选择 UI | [MkSelect.vue](../../../../../packages/frontend/src/components/MkSelect.vue) |

### 常见 PR review 问题

- `<div @click>` 缺少 role / tabindex / keydown
- 纯图标按钮缺少 `aria-label` (Tabler icon 本身不含语义信息)
- 只有 `disabled` 样式，缺少 `aria-disabled` / 处理函数拦截
- 去除 focus ring (`:focus-visible` / `outline`) 后，用 `outline: none` 放任不管
