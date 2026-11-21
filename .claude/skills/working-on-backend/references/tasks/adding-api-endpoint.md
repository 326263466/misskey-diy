# 新增 REST API endpoint

在 `packages/backend/src/server/api/endpoints/<category>/<name>.ts` 中新增端点的步骤。**连接阶段遗漏 `endpoint-list.ts` 注册会导致 404**，因此应先牢记这一点。

## 最重要的事实 (遗漏会导致 CI / 生产环境故障)

1. **端点不会通过 glob 自动收集**。必须在 [endpoint-list.ts](../../../../../packages/backend/src/server/api/endpoint-list.ts) 中新增 1 行 → [knowledge/endpoint-list.md](../knowledge/endpoint-list.md)
2. **修改 `meta` / `paramDef` / `res` 后必须重新生成 misskey-js**。遗漏 `pnpm build-misskey-js-with-types` 必然导致 CI 的 `check-misskey-js-autogen` 失败
3. **`meta.errors` 的每个 `id` 都必须是 UUID v4，且在仓库内唯一**。使用 `crypto.randomUUID()` 生成，并通过 `grep -r "id: '<UUID>'" packages/backend/src/server/api/endpoints/` 确认是否冲突

## 整体工作流程图

```
1. 设计    : 确定端点类型 (read/write × 是否需要认证 × 权限)
2. 实现    : 编写 meta / paramDef / 类主体 (带 SPDX 头)
3. 连接    : 注册到 endpoint-list.ts (★ 遗漏会导致 404)
4. 验证    : e2e 测试 + lint + 重新生成 misskey-js
```

---

## 1. 设计阶段 — 以哪个模板为基础

首先确定所需端点的性质。**以复制既有实现为模板起点是最快的方法**。

| 性质 | 作为基础的既有实现 |
|---|---|
| 无需认证・无参数・响应小 | [endpoints/ping.ts](../../../../../packages/backend/src/server/api/endpoints/ping.ts) |
| 必须认证・通过 DI 注入 Repository / Service・有 errors | [endpoints/notes/create.ts](../../../../../packages/backend/src/server/api/endpoints/notes/create.ts) |
| 分页 (sinceId/untilId/limit) | [endpoints/notes/timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/timeline.ts) |
| 基于角色策略 (动态) 的访问控制 | [endpoints/notes/global-timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/global-timeline.ts) — 使用 `RoleService.getUserPolicies()` |
| 文件附件 (`requireFile: true`) | [endpoints/drive/files/create.ts](../../../../../packages/backend/src/server/api/endpoints/drive/files/create.ts) |
| moderator / admin 专用 | [endpoints/admin/suspend-user.ts](../../../../../packages/backend/src/server/api/endpoints/admin/suspend-user.ts) (moderator), [endpoints/admin/roles/create.ts](../../../../../packages/backend/src/server/api/endpoints/admin/roles/create.ts) (admin) |

`<category>` 是功能领域 (例: `notes`, `users`, `admin/announcements`)。目录遵循既有结构。

---

## 2. 实现阶段

### 2.1 SPDX 头 (必需)

新 `.ts` 文件开头必须添加 (缺少时会导致 CI 的 `spdx` 任务失败):

```ts
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
```

**注意:** `packages/misskey-js/src/autogen/` 下也会产生 diff，但 **misskey-js 使用 MIT 许可**，单独管理 (`packages/misskey-js/package.json:license` = MIT)，因此不添加 / 不需要 SPDX 头。

### 2.2 最小模板 (无需认证的 read 类操作)

```ts
/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';

export const meta = {
	tags: ['<tag>'],
	requireCredential: false,

	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			// ...
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
	) {
		super(meta, paramDef, async (ps, me) => {
			// 实现。me 是 MiLocalUser | null (因为 requireCredential: false，必须检查 null)
		});
	}
}
```

### 2.3 包含 DI / errors / limit 的模板

```ts
import { Inject, Injectable } from '@nestjs/common';
import type { NotesRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['notes'],
	requireCredential: true,         // 必须认证 → kind 必需 (例外: secure: true 的内部 API 不需要 kind)
	kind: 'write:notes',             // OAuth scope (列表见 packages/misskey-js/src/consts.ts 的 `permissions`)
	prohibitMoved: false,            // 是否拒绝已迁移账号
	limit: {
		duration: 1000 * 60 * 60,    // 1 小时
		max: 300,
	},
	errors: {
		noSuchNote: {                            // ← 键使用 camelCase
			message: 'No such note.',            // ← 英文硬编码 (后端没有 i18n 机制)
			code: 'NO_SUCH_NOTE',                // ← code 使用 SCREAMING_SNAKE_CASE
			id: '17a0e0fa-3f3e-4f3e-9f3e-3f3e3f3e3f3e', // ← 使用 crypto.randomUUID() 生成并确认是否冲突
		},
	},
	res: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'Note',                 // 引用 packed entity 时
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		noteId: { type: 'string', format: 'misskey:id' },
	},
	required: ['noteId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,
	) {
		super(meta, paramDef, async (ps, me) => {
			// 因为 requireCredential: true，me 是 MiLocalUser (不可能为 null)
			const note = await this.notesRepository.findOneBy({ id: ps.noteId });
			if (note == null) throw new ApiError(meta.errors.noSuchNote);
			// 实现
		});
	}
}
```

DI / module 注册详情参阅 [knowledge/nestjs-di.md](../knowledge/nestjs-di.md)。

### 2.4 `exec` 函数的完整签名

`super(meta, paramDef, cb)` 的 `cb` 接收 7 个参数 ([endpoint-base.ts](../../../../../packages/backend/src/server/api/endpoint-base.ts) 的 `Executor` 类型):

```ts
async (ps, me, token, file, cleanup, ip, headers) => { ... }
```

| 参数 | 类型 | 用途 |
|---|---|---|
| `ps` | `SchemaType<typeof paramDef>` | 经过 AJV 验证的输入 |
| `me` | `MiLocalUser` (requireCredential: true) / `MiLocalUser \| null` (false) | 本地用户。`requireCredential: false` 时必须检查 null |
| `token` | `MiAccessToken \| null` | OAuth 令牌 (需要识别应用时) |
| `file` | `{ name, path } \| undefined` | 仅在 `requireFile: true` 时一定会传入。端点基类已经检查过 null |
| `cleanup` | `() => any \| undefined` | 删除上传临时文件的回调。**基类仅在 AJV 验证失败时自动调用**。正常结束或 endpoint 内部异常时 **不会调用**，因此必须负责通过 `try { ... } finally { cleanup!(); }` 调用 ([drive/files/create.ts](../../../../../packages/backend/src/server/api/endpoints/drive/files/create.ts) 的 `finally { cleanup!(); }` 可作为参考) |
| `ip` | `string \| null \| undefined` | 客户端 IP |
| `headers` | `Record<string, string> \| null \| undefined` | 请求头 |

大多数端点只需要 `(ps, me)`。只有极少数 admin / debug / auth 类端点会用到 `token` / `ip` / `headers`。

### 2.5 meta / paramDef 规范

常用 5 个字段 (`tags` / `requireCredential` / `kind` / `limit` / `errors`) 的用法、全部字段列表、`requiredRolePolicy` / `secure` / `cacheSec` / `allowGet` 等，以及 `paramDef` 的 AJV 实用模式见 → [knowledge/api-meta-paramdef.md](../knowledge/api-meta-paramdef.md)。

### 2.6 错误 throw 的平衡

**应返回客户端的业务错误** 必须先列入 `meta.errors`，再使用 `throw new ApiError(meta.errors.<key>)`。未遵循时，misskey-js 类型中不会出现该错误，响应也会变为 500。可通过第 2 个参数传入额外信息:

```ts
throw new ApiError(meta.errors.invalidParam, { reason: 'too short' });
```

另一方面，**意外异常 (DB 不一致 / 底层 service 的 bug / 防御性断言)** 可以保留 `throw new Error('...')`。将所有异常包装为 `ApiError` 会把未知错误隐藏为 client error。`endpoints/notes/create.ts` 的 `catch` 分支末尾 `throw err;` 是这种两层处理的典型。

---

## 3. 连接阶段 — 注册到 endpoint-list.ts ★必需

在 [endpoint-list.ts](../../../../../packages/backend/src/server/api/endpoint-list.ts) 的 **同一类别内** 新增 1 行:

```ts
export * as '<category>/<name>' from './endpoints/<category>/<name>.js';
```

详情与常见问题参阅 [knowledge/endpoint-list.md](../knowledge/endpoint-list.md)。**遗漏此处注册 = 404**。

---

## 4. 验证阶段

### 4.1 e2e 测试

[packages/backend/test/e2e/](../../../../../packages/backend/test/e2e/) 的结构是 **按功能类别分文件** (`note.ts` / `users.ts` / `timelines.ts` / `drive.ts` / `clips.ts` / `oauth.ts` 等)。

- 存在既有类别文件时，在其中通过 `describe('<人間可読ラベル>', () => { test('正常系', ...) })` 添加
- 不适合任何文件时，添加到 `test/e2e/endpoints.ts`
- `describe` 名称 **可读就 OK**

最小示例 (辅助函数完整列表见 → [knowledge/backend-testing.md](../knowledge/backend-testing.md)):

```ts
import { describe, test } from 'vitest';
import * as assert from 'node:assert';
import { api, signup } from '../utils.js';

describe('<人間可読ラベル>', () => {
	test('正常系', async () => {
		const alice = await signup({ username: 'alice' });
		const res = await api('<category>/<name>', { /* params */ }, alice);
		assert.strictEqual(res.status, 200);
	});
});
```

执行 (前提: `.config/test.yml` — 参阅 [knowledge/backend-testing.md](../knowledge/backend-testing.md) §前提):

```bash
pnpm --filter backend test:e2e
```

### 4.2 lint / typecheck

```bash
# 快速检查单个文件
pnpm exec eslint --fix packages/backend/src/server/api/endpoints/<category>/<name>.ts
pnpm --filter backend typecheck      # tsc --noEmit (仅 backend)

# 批量检查 (提交 PR 前)
pnpm --filter backend lint
```

### 4.3 重新生成 misskey-js (★必需)

修改 `meta` / `paramDef` / `res` 后必须:

```bash
pnpm build-misskey-js-with-types
```

PR 中未包含 `packages/misskey-js/src/autogen/` 下的差异时，必然导致 CI 的 `check-misskey-js-autogen` 失败 (最常见的错误)。详细步骤见 [shipping-misskey-change/references/tasks/regenerate-misskey-js.md](../../../shipping-misskey-change/references/tasks/regenerate-misskey-js.md)。

---

## 常见问题汇总 (PR 中经常出现的错误)

详细的现象 → 原因 → 修正格式见 → **[knowledge/api-meta-paramdef.md](../knowledge/api-meta-paramdef.md) §常见问题**

- **返回 404** → 遗漏 `endpoint-list.ts` 注册
- **CI `check-misskey-js-autogen` 失败** → 遗漏 `pnpm build-misskey-js-with-types`
- **CI `spdx` 失败** → 缺少 SPDX 头
- **客户端收到 500 且缺少 error 类型** → 未列入 `meta.errors` 就使用了 `throw new ApiError(...)`
- **`me.id` 出现 TypeError** → `requireCredential: false` 时遗漏 null 检查
- **UUID 重复** → 遗漏用于确认冲突的搜索
- **留下临时文件** → `requireFile: true` 时遗漏调用 `cleanup!()`，应在 `finally` 中调用
- **`requiredRolePolicy` 导致匿名访问返回 500** → `ApiCallService` 假定非 null 并访问 `user!.id`，因此必须设置 `requireCredential: true`

---

## 参考文件

### 代码库

- [endpoints.ts (meta/paramDef 类型定义)](../../../../../packages/backend/src/server/api/endpoints.ts)
- [endpoint-base.ts (Endpoint 基类)](../../../../../packages/backend/src/server/api/endpoint-base.ts)
- [endpoint-list.ts (★ 注册到这里)](../../../../../packages/backend/src/server/api/endpoint-list.ts)
- [error.ts (ApiError)](../../../../../packages/backend/src/server/api/error.ts)
- [endpoints/ping.ts (最小示例)](../../../../../packages/backend/src/server/api/endpoints/ping.ts)
- [endpoints/notes/create.ts (DI + errors 的典型)](../../../../../packages/backend/src/server/api/endpoints/notes/create.ts)
- [endpoints/notes/global-timeline.ts (policies 动态检查)](../../../../../packages/backend/src/server/api/endpoints/notes/global-timeline.ts)
- [test/e2e/endpoints.ts (测试示例)](../../../../../packages/backend/test/e2e/endpoints.ts)
- [test/utils.ts (api/signup/post 等辅助函数)](../../../../../packages/backend/test/utils.ts)
- [scripts/generate_api_json.js (misskey-js 生成源)](../../../../../packages/backend/scripts/generate_api_json.js)
