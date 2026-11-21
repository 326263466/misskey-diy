# 注册到 `endpoint-list.ts`

新增 API endpoint 时的 **最大陷阱**。端点不会通过 glob 自动收集，因此遗漏在此新增 1 行会导致 404。

## 为什么需要

[`packages/backend/src/server/api/EndpointsModule.ts`](../../../../../packages/backend/src/server/api/EndpointsModule.ts) 对 [`endpoint-list.ts`](../../../../../packages/backend/src/server/api/endpoint-list.ts) 的全部导出通过 `Object.entries()` 进行遍历，生成 NestJS provider (`provide: 'ep:<path>'`)。**这个列表是 API 路由的唯一事实来源**，不在列表中的内容会被视为不存在。

## 注册方法

在 [endpoint-list.ts](../../../../../packages/backend/src/server/api/endpoint-list.ts) 的 **同一类别内** 新增 1 行:

```ts
export * as '<category>/<name>' from './endpoints/<category>/<name>.js';
```

`<category>` 是功能领域 (`notes`, `users`, `admin/announcements` 等)，`<name>` 是端点名称 (`create`, `show`, `delete` 等)。两者都使用短横线命名 / 斜杠分隔，与文件系统的路径结构一致。

例: 新增 `endpoints/notes/create.ts` 时:

```ts
export * as 'notes/create' from './endpoints/notes/create.js';
```

## 排序

**排序并不严格**。即使同一目录内 (例: `admin/queue/*`)，也有许多地方按历史新增顺序排列，而非字母顺序。

- **新增**: 添加到同一类别的末尾就 OK
- **既有邻近位置**: 也可以选择放在同一类别中相关端点的附近
- **不要过度整理**: 无需创建将既有顺序全部重新 sort 的 PR (只会增加 review 成本)

## 确认注册

新增文件后，使用 grep 确认该 1 行存在:

```bash
grep -F "'<category>/<name>'" packages/backend/src/server/api/endpoint-list.ts
```

没有匹配结果时，说明遗漏注册。

## 既有示例 (用于发现注册遗漏的 grep 示例)

`endpoint-list.ts` 的开头注释说明了“这个列表是 API 路由的唯一事实来源”。新开发时，先打开此文件了解类别结构，再编写新 endpoint 文件更高效。

## 相关

- 新增 endpoint 的完整步骤 → [tasks/adding-api-endpoint.md](../tasks/adding-api-endpoint.md)
- NestJS DI / module 结构 → [nestjs-di.md](nestjs-di.md)
