# Storybook (`*.stories.impl.ts`) 规范

公共 `Mk*` 组件通常将 `Mk<Name>.stories.impl.ts` 放在**同一目录**中。

## 位置与命名

- **文件名固定为 `.stories.impl.ts`** (`.stories.ts` 是 `packages/frontend/.storybook/generate.tsx` 的生成物，不可手动编辑或提交)
- 放在同一目录中 (`components/MkButton.stories.impl.ts`、`components/global/MkAvatar.stories.impl.ts` 等)
- 文件开头必须有 TS 注释形式的 SPDX 头

## 基础：单个 story (仅 Default)

简单组件采用此形式即可。(下面的 `MkColoredTag` 是用于说明的**虚构组件名**，并不存在。实际模式请参考 `MkButton.stories.impl.ts`。)

```ts
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkColoredTag from './MkColoredTag.vue';

export const Default = {
	render(args) {
		return {
			components: { MkColoredTag },
			setup() {
				return { args };
			},
			template: '<MkColoredTag v-bind="args">タグ</MkColoredTag>',
		};
	},
	args: {
		variant: 'info',
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkColoredTag>;
```

要点：

- 上述两个 `eslint-disable` 是 Storybook 惯例，必须添加 (render 函数未显式声明 return type / 不是 `default export`)
- 缺少 `satisfies StoryObj<typeof MkColoredTag>` 时，`args` 的类型补全不会生效

## 多个 story (按 variant 区分)

参考：[MkButton.stories.impl.ts](../../../../../packages/frontend/src/components/MkButton.stories.impl.ts)

存在 variant / size / 状态等不同形式时，以 `Default` 为 base，用 spread 派生更简洁。

```ts
export const Default = {
	render(args) {
		return {
			components: { MkColoredTag },
			setup() {
				return { args };
			},
			template: '<MkColoredTag v-bind="args">タグ</MkColoredTag>',
		};
	},
	args: {
		variant: 'info',
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkColoredTag>;

export const Warn = {
	...Default,
	args: { ...Default.args, variant: 'warn' },
} satisfies StoryObj<typeof MkColoredTag>;

export const Danger = {
	...Default,
	args: { ...Default.args, variant: 'danger' },
} satisfies StoryObj<typeof MkColoredTag>;

export const Disabled = {
	...Default,
	args: { ...Default.args, disabled: true },
} satisfies StoryObj<typeof MkColoredTag>;
```

## 显示事件 (`action()`)

需要在 Storybook 的 Actions panel 中查看点击等 emit 时，使用 `storybook/actions` 的 `action()`。

```ts
import { action } from 'storybook/actions';
// ...
export const Default = {
	render(args) {
		return {
			components: { MkColoredTag },
			setup() {
				return { args };
			},
			computed: {
				props() {
					return { ...this.args };
				},
				events() {
					return {
						click: action('click'),
						close: action('close'),
					};
				},
			},
			template: '<MkColoredTag v-bind="props" v-on="events">タグ</MkColoredTag>',
		};
	},
	args: {},
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkColoredTag>;
```

`MkButton.stories.impl.ts` 使用此模式。

## 用 `argTypes` 细化 controls

将 string union 改为 radio / number 改为 range，可便于 review。(这是标准 Storybook 功能。目前仓库中的 `.stories.impl.ts` 实际上未使用，因此并非必需。)

```ts
export const Default = {
	render(args) { /* ... */ },
	args: { variant: 'info' },
	argTypes: {
		variant: {
			control: 'inline-radio',
			options: ['info', 'warn', 'danger'],
		},
		disabled: {
			control: 'boolean',
		},
	},
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkColoredTag>;
```

## `parameters.layout` 的区别

| 值 | 使用场景 |
|---|---|
| `'centered'` | 单独显示 (按钮、标签、图标等小部件) |
| `'fullscreen'` | 页面级显示，或需要显示整个面板时 |
| `'padded'` (默认) | 周围需要留白的中等大小部件 |

仅修改 `layout` 就会明显改变 Storybook 中的外观。依赖布局的组件 (sticky header 等) 应选择 `'fullscreen'`。

## 让 slot 内容可变

在 `args` 中添加 slot 用的字符串字段，在 template 中通过 `{{ args.label }}` 等方式展开。

```ts
export const Default = {
	render(args) {
		return {
			components: { MkColoredTag },
			setup() {
				return { args };
			},
			template: '<MkColoredTag v-bind="args">{{ args.label }}</MkColoredTag>',
		};
	},
	args: {
		label: 'タグ',
		variant: 'info',
	},
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkColoredTag>;
```

但不要将 `label` 变成 component 的 props (若采用 slot 接收，就保持 slot)。将其作为只在 Storybook 中使用的显示字符串。

## 检查方法

```bash
pnpm --filter frontend storybook-dev    # http://localhost:6006
pnpm --filter frontend build-storybook  # 静态构建
```

新组件的 stories 未出现在 Sidebar 中时，通常是因为不在 [generate.tsx](../../../../../packages/frontend/.storybook/generate.tsx) 的生成目标 **allowlist** 中。`src/{components,pages,...}/**/*.vue` 的全量 glob 已被注释，目标通过 `globSync('src/components/global/Mk*.vue')` / `globSync('src/components/Mk[B-E]*.vue')` 等**显式列举**。仅在组件旁放置 `.stories.impl.ts` 不一定会自动出现；若不在目标中，就在 generate.tsx 添加一行。同时，检查文件名 (`.stories.impl.ts`) 是否正确，以及 SPDX 头之后是否存在语法错误。

也会通过 Chromatic (`pnpm --filter frontend chromatic`) 检查视觉回归。
