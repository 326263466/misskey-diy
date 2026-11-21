# `os.*` UI 辅助函数

本页列出 [`packages/frontend/src/os.ts`](../../../../../packages/frontend/src/os.ts) 公开的 UI 操作 API。**不要直接调用浏览器标准的 `window.alert()` / `window.confirm()` / `window.prompt()`**。它们与 Misskey 的主题 / 可访问性 / 模态层不一致。

## 主要 API

| 函数 | 用途 |
|---|---|
| `os.alert({ type?, title?, text? })` | 单向提示 (所有字段可选) |
| `os.confirm({ type, title?, text? })` | yes/no 确认 (`type` 必填，返回 `{ canceled }`) |
| `os.toast(message)` | 临时通知 |
| `os.popup(component, props, handlers)` | 任意组件的异步弹出层 |
| `os.popupMenu(items, anchor?)` | 上下文菜单 |
| `os.contextMenu(items, ev)` | 右键菜单 |
| `os.form(title, fields)` | 表单对话框 |
| `os.apiWithDialog(endpoint, data)` | 调用 API + 出错时显示对话框 |
| `os.success()` / `os.waiting()` | 成功 / 加载提示 |

## 使用示例

### `os.alert` (单向通知)

```ts
await os.alert({
	type: 'info',
	text: i18n.ts.savedSuccessfully,
});
```

`type` 为 `'info'` / `'warning'` / `'error'` / `'question'` / `'success'` / `'waiting'`。

### `os.confirm` (yes/no 确认)

```ts
const { canceled } = await os.confirm({
	type: 'warning',
	text: i18n.ts._notes.deleteConfirm,
});
if (canceled) return;
// 删除处理
```

常见模式是在 `canceled === true` 时不做任何操作。

### `os.toast` (临时通知)

```ts
os.toast(i18n.ts.deleted);
```

用于成功通知等轻量的 fire-and-forget 反馈。

### `os.popup` (任意组件)

```ts
const { dispose } = os.popup(MkUserSelectDialog, {
	includeSelf: false,
}, {
	ok: (user) => {
		// ...
		dispose();
	},
	cancel: () => {
		dispose();
	},
});
```

打开自定义对话框时，通过 `os.popup` 启动组件 (props / emits)。调用 `dispose()` 关闭。

### `os.apiWithDialog` (API + 自动错误对话框)

```ts
const result = await os.apiWithDialog('notes/create', {
	text: 'hello',
});
// 成功时：result 是 API 响应
// 失败时：自动显示错误对话框。但 promise 本身仍会 reject，因此 await 时需要 try/catch
```

普通 `misskeyApi(...)` 需要自行显示错误对话框，而 `apiWithDialog` 会在失败时自动显示 `os.alert({ type: 'error', ... })`。不过，返回的 promise 与原始 `misskeyApi(...)` 相同，**仍会 reject** (见 [os.ts](../../../../../packages/frontend/src/os.ts) 的 `return promise`)。使用 `await` 时仍需 try/catch (若只想在对话框显示后停止后续处理，可以 catch 后忽略错误)。

## 为什么不使用浏览器标准 UI

- `window.alert()` 不随 Misskey 主题 (深色模式 / 自定义主题) 变化
- `window.confirm()` 的键盘操作、focus trap、i18n 均与 Misskey 规范不一致
- `window.prompt()` 的输入 UI 也是如此
- 显示因浏览器而异 (Firefox / Safari / Chrome 外观不同)
- vue-component-reviewer 会指出这些问题

请改用 `os.alert` / `os.confirm` / `os.form` / `os.popup`。

## 参考文件

- [packages/frontend/src/os.ts](../../../../../packages/frontend/src/os.ts) — 全部 API 的实现
- 现有对话框组件：`MkDialog.vue` (alert / confirm 复用它)、`MkFormDialog.vue` 等
