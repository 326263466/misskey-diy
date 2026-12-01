# Frontend

面向实现和审查前端的贡献者。

[Contribution guide](../../CONTRIBUTING.md)

## 浏览器标签标题

浏览器标签统一显示 `页面标题 - 站点名`，包括 `404 - 站点名`。页面通过已有的 [`definePage`](../../packages/frontend/src/page.ts) 提供内容名称；全局布局和服务端 HTML 模板使用[同一条拼接规则](../../packages/i18n/src/const.ts)。没有页面名称，或名称正好是站点名时，只显示一次站点名。

文章使用实际文章标题，帖子使用「帖子详情」，个人主页使用用户身份，圈子目录使用「圈子」。分享卡片有独立的标题字段。直接打开或刷新详情页时，服务器返回的 HTML 标题应与客户端加载后的标题一致。受权限保护的内容须在确认可见后才显示实际标题，之前使用页面类型。

## Vue
Misskey uses Vue(v3) as its front-end framework.
- Use TypeScript.
- **When creating a new component, please use the Composition API (with [`<script setup>`](https://vuejs.org/api/sfc-script-setup.html), [`ref`](https://vuejs.org/guide/essentials/reactivity-fundamentals.html), and [`computed`](https://vuejs.org/guide/essentials/computed.html)) instead of the Options API.**
	- Some of the existing components are implemented in the Options API, but it is an old implementation. Refactors that migrate those components to the Composition API are also welcome.

## 时间显示按场景选择

统一使用共享格式化组件与站点语言，但由页面的用途选择显示内容；不要将所有时间批量改为相对时间或完整日期。格式遵循用户选择的站点语言，时间点默认换算为浏览器时区。接口的原始时间点不随显示精度改变。

| 场景 | 显示约定 |
| --- | --- |
| 动态列表、评论、通知、会话摘要、首页近期签到 | `MkTime` 默认相对时间，突出新鲜度；相距不足 7 天显示秒/分/时/天，达到 7 天显示包含年份的日期 |
| 帖子详情、公告详情、内容更新时间、成就获得时间、历史聊天搜索 | `mode="absolute" precision="minute"`，直接显示日期和时分；手机端也能读取，不把必要信息只放在悬停提示中 |
| 聊天会话正文 | 日期分组标题 + 本地化时分；首个已加载分组也显示日期；脱离会话的消息与搜索结果须带日期 |
| 邀请码/兑换码有效期、安全记录、交易与审计 | 明确显示日期与时刻；审计和安全记录保留秒，需要强调临近时可用 `detail` 补充相对时间 |
| 出版日期、生日、签到日历、补签日期、日期输入 | 保留纯日历日期语义；不要把 `YYYY-MM-DD` 当作 UTC 时间点解析，造成跨时区偏移一天 |
| 活动倒计时、图表时间桶 | 使用各自的计算与刷新方式；图表采用 UTC 时应明确标注 |

`MkTime` / `EmTime` 的 `precision` 控制可见绝对时间，审计场景用 `second`，阅读内容可用 `minute`。只在可见文字没有完整时间时用 `title` 补充秒级时间；`datetime` 保留 ISO 时间点。仅有日期的内容可显式传入日期形式的 `datetime`。长日期在窄屏可换行或随表格横向滚动，不能通过缩小字号或省略号隐藏有效期。

相对时间共用可见性控制的 10 秒时钟，只刷新文字，不请求服务器；共享时钟不要求所有页面使用同一种显示模式。专用倒计时仍可按秒更新。7 天阈值是本项目对信息密度的选择，不是行业统一标准。

上述取舍参考 [Ant Design 数据格式](https://ant.design/docs/spec/data-format-cn#relative-time)、[Atlassian 日期与时间](https://atlassian.design/foundations/content/date-time/) 和 [GitHub relative-time](https://github.com/github/relative-time-element#threshold-string-default-p30d) 对相对时间用途与阈值的不同设计，并遵循 [CalendarDate](https://react-spectrum.adobe.com/internationalized/date/CalendarDate.html) 对日历日期与时间点的区分。

## 加载与刷新范围

加载状态应跟随请求影响的最小区域。`PageWithHeader` 负责稳定的页面外壳，页头、标签、筛选、说明和新建/发布入口不依赖列表结果时，应先显示。

| 场景 | 显示方式 |
| --- | --- |
| 浏览器整页刷新、应用启动 | 应用及路由代码就绪前可显示启动遮罩；数据请求不延长遮罩 |
| 进入页面、切换列表或筛选，尚无对应数据 | 在列表或详情正文中显示 `MkLoading`；外部导航与固定控件继续显示 |
| 刷新当前数据 | 保留已有内容与表单草稿，在刷新按钮或对应区域反馈忙碌状态；失败在该区域提供重试 |
| 加载更多 | 保留已有列表，只在追加位置显示加载状态 |
| 保存、提交、删除等操作 | 在触发操作的按钮反馈状态，只禁用依赖该操作的控件 |

不要用列表的 `fetching` 隐藏整个页面，也不要为了显示转圈清空已有结果。切换实体、账号或筛选条件时，旧内容不一定适用，不能无条件沿用；已失效或无权访问的内容也不应保留。依赖服务端初始值的编辑表单可以等待数据，但等待不应遮住无关导航。

`data-splash-gate` 仅用于顶层路由组件尚未准备好的占位（`RouterView`、`StackingRouterView`、`_loading_`）。需要参与滚动恢复的内容加载用 `data-content-loading`：它不会阻塞启动遮罩，返回历史页面时仍会等待内容布局。`NestedRouterView` 已有外层布局，其加载也属于内容区。`MkLoading` 的 `page` / `fillHeight` 只控制占位尺寸，不表示需要阻塞整个应用。

只包含转圈的加载状态不额外包裹卡片背景。普通区域、页面占位及独立等待提示使用 24px，紧凑或行内使用 20px，按钮内使用 `em` 跟随按钮字号。尺寸分级参考 [Ant Design Spin](https://ant.design/components/spin/)，独立提示按本站页面采用稍大的尺寸。圆心保持透明，底环使用 20% 不透明度，旋转弧使用 85% 不透明度，让半透明效果仍清晰可见。普通加载使用主题强调色，遮罩上的独立等待提示使用浅色环。弹窗样式不得覆盖调用方为 `em` 加载指定的字号。颜色使用主题变量，并保留读屏状态及减少动画设置。

将异步组件放入适当的局部 `Suspense`，避免其依赖向外层冒泡并替换整个页面。验证时延迟接口响应，检查页头和固定操作是否可用、草稿是否保留、列表成功/失败是否只更新所在区域，并覆盖标签切换和历史滚动恢复。

这些约定结合了 [Vue Suspense 的异步边界与保留旧内容行为](https://vuejs.org/guide/built-ins/suspense.html)、[Carbon Loading 的全页/区域加载区别](https://carbondesignsystem.com/components/loading/usage/) 和 [Carbon Inline loading 的局部操作反馈](https://carbondesignsystem.com/components/inline-loading/usage/)，在本项目中按上述组件职责使用。

## 页面与独立列滚动

普通正文按内容自然增高，由路由视口滚动。需要独立滚动的菜单、侧栏使用 `styles/layout.scss` 的 `pageColumnScroll`，保持原有滚动归属；不要把各列合并到同一个滚动区域。

列的可视范围应到达路由视口底边。底部留白放在滚动内容的末尾，不从视口高度中扣除，避免尚有内容时出现提前截断的固定空白带。背景和圆角由内部自然高度的卡片提供，短内容不拉伸；聊天、编辑器、弹窗等工作区保留自己的尺寸约束。

验证时分别在菜单和正文上滚动，确认另一列的 `scrollTop` 不变，并检查长列表末项可达、卡片圆角、窄屏菜单、页头吸顶及返回位置。此约定依据 [CSS overflow 的滚动容器定义](https://developer.mozilla.org/en-US/docs/Web/CSS/overflow) 和 [border-box 对 padding 的计入方式](https://developer.mozilla.org/en-US/docs/Web/CSS/box-sizing)。

## Tabler Icons
Production Build 时会移除未使用的图标。

**动态设置图标时，请不要使用 `ti-${someVal}` 这样仅动态改变图标名的实现。**
必须包含 `ti-xxx` 这样的完整类名。

## nirax
nirax 是 Misskey 使用的自有前端路由系统。
**它深受 vue-router 影响，因此建议先学习 vue-router。**

### 路由定义
路由定义是由以下形式的对象组成的数组。

```ts
{
	name?: string;
	path: string;
	component: Component;
	query?: Record<string, string>;
	loginRequired?: boolean;
	hash?: string;
	children?: RouteDef[];
}
```

> [!WARNING]
> 目前，路由按定义顺序进行匹配。
> 例如，如果先定义 `/foo/:id` 路由，再定义 `/foo/bar` 路由，后者就不会被匹配。

### 多个路由器
与 vue-router 最大的区别是，nirax 允许存在多个路由器。
因此，应用内窗口可以独立于浏览器进行路由切换。

## Storybook

Misskey uses [Storybook](https://storybook.js.org/) for UI development.

### Setup & Run

#### Setup

```bash
pnpm --filter misskey-js build
```

#### Run

```bash
pnpm --filter frontend storybook-dev
```

### Usage

For components matched by the glob allowlist in [`packages/frontend/.storybook/generate.tsx`](../../packages/frontend/.storybook/generate.tsx), the story file (for example, `MyComponent.stories.ts` for `MyComponent.vue`) will be automatically generated by the compiled `.storybook/generate.js` script.
If your new component is not matched by the allowlist, add it to the `components` list in `generate.tsx`. Creating a `.stories.impl.ts` file alone does not add a component to the generation targets.
You can override the default story by creating a impl story file (`MyComponent.stories.impl.ts`).

```ts
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { StoryObj } from '@storybook/vue3';
import MyComponent from './MyComponent.vue';
export const Default = {
	render(args) {
		return {
			components: {
				MyComponent,
			},
			setup() {
				return {
					args,
				};
			},
			computed: {
				props() {
					return {
						...this.args,
					};
				},
			},
			template: '<MyComponent v-bind="props" />',
		};
	},
	args: {
		foo: 'bar',
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MyComponent>;
```

If you want to opt-out from the automatic generation, create a `MyComponent.stories.impl.ts` file and add the following line to the file.

```ts
import MyComponent from './MyComponent.vue';
void MyComponent;
```

You can override the component meta by creating a meta story file (`MyComponent.stories.meta.ts`).

```ts
export const argTypes = {
	scale: {
		control: {
			type: 'range',
			min: 1,
			max: 4,
		},
	},
};
```

Also, you can use msw to mock API requests in the storybook. Creating a `MyComponent.stories.msw.ts` file to define the mock handlers.

```ts
import { HttpResponse, http } from 'msw';
export const handlers = [
	http.post('/api/notes/timeline', ({ request }) => {
		return HttpResponse.json([]);
	}),
];
```

After changing the allowlist or adding, editing, or removing the above files, run `pnpm --filter frontend build-storybook-pre` from the repository root to compile and run the generator again.

## 对连接使用 `markRaw`
**将 misskey.js 连接设为 Vue 组件的 data 选项时**，务必用 `markRaw` 包装。不必要地将实例转为响应式，会导致 misskey.js 内部处理出现问题，也会造成性能问题。使用 Composition API 时不受此限制（因为响应式转换是手动进行的）。

## 不要在组件的样式定义中设置 margin
组件自行设置 margin 容易成为问题的根源，这一点已广为人知
margin 由使用该组件的一方设置

## HTML 类名不要使用 follow 这个词
会被广告拦截器误屏蔽

## CSS Recipe

### Lighten CSS vars

``` css
color: hsl(from var(--MI_THEME-accent) h s calc(l + 10));
```

### Darken CSS vars

``` css
color: hsl(from var(--MI_THEME-accent) h s calc(l - 10));
```

### Add alpha to CSS vars

``` css
color: color(from var(--MI_THEME-accent) srgb r g b / 0.5);
```
