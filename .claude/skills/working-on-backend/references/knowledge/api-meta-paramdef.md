# API endpoint 的 meta / paramDef / res 完整速查

本文将 [`IEndpointMeta`](../../../../../packages/backend/src/server/api/endpoints.ts) 的全部字段、AJV `paramDef` 的实用模式，以及 PR 审查中常见的问题汇总为 1 个页面。新增 / 编辑既有 endpoint 时查阅。

## 目录

- [全部字段列表](#全部字段列表)
- [权限限制字段的选择](#权限限制字段的选择)
- [`kind` 的取值](#kind-的取值)
- [`errors` 的写法](#errors-的写法)
- [`res` 的写法](#res-的写法)
- [`paramDef` (AJV) 实用模式](#paramdef-ajv-实用模式)
- [OpenAPI 映射](#openapi-映射)
- [常见问题](#常见问题)

## 全部字段列表

来自 [endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 的 `IEndpointMetaBase` 类型。

| 字段 | 类型 | 默认值 | 用途 |
|---|---|---|---|
| `stability` | `'deprecated' \| 'experimental' \| 'stable'` | (未指定) | 稳定性提示。避免新增使用标记为 `'deprecated'` 的 API |
| `tags` | `ReadonlyArray<string>` | — | OpenAPI 标签。实际上只反映 `tags[0]` |
| `errors` | `Record<key, { message, code, id }>` | — | 返回客户端的业务错误定义。每个 `id` 都是唯一的 UUID v4 |
| `res` | `Schema` (`@/misc/json-schema.js`) | — | 响应 JSON Schema。也可以使用 `ref: 'Note'` 这样的 packed entity 引用 |
| `requireCredential` | `boolean` | `false` | 是否必须认证。为 `true` 时必须设置 `kind` |
| `requireModerator` | `boolean` | `false` | 必须具备 isModerator 角色。为 `true` 时必须设置 `kind` |
| `requireAdmin` | `boolean` | `false` | 必须具备 isAdministrator 角色。为 `true` 时必须设置 `kind` |
| `requiredRolePolicy` | `KeyOf<'RolePolicies'>` | (未指定) | 要求具备满足特定角色策略 (例: `'canCreateChannel'`) 的角色 |
| `prohibitMoved` | `boolean` | `false` | 拒绝已迁移账号的用户 (主要在 write 类操作中考虑) |
| `limit` | `{ key?, duration?, max?, minInterval? }` | 无 | 速率限制。`duration` 和 `max` 必须成对设置 |
| `requireFile` | `boolean` | `false` | 必须通过 multipart/form-data 附加文件。为 `true` 时，`exec` 的 `file` 参数一定会传入 |
| `secure` | `boolean` | `false` | 第三方应用不可使用。OpenAPI 中会显示 "Internal Endpoint" |
| `kind` | `(typeof permissions)[number]` | — | OAuth 权限范围。`'read:account'` / `'write:notes'` 等。类型与 require* 类字段之间存在互斥约束 ([endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 的类型联合定义) |
| `description` | `string` | — | 写入 OpenAPI 的 operation description |
| `allowGet` | `boolean` | `false` | 是否允许 GET 方法 (默认只允许 POST)。适用于幂等的 read 类操作 |
| `cacheSec` | `number` | — | 为正常响应添加 `Cache-Control: public, max-age=<秒>` |

## 权限限制字段的选择

[endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 通过类型联合表达，字段组合存在约束:

| 情况 | `requireCredential` | `requireModerator` | `requireAdmin` | `kind` |
|---|---|---|---|---|
| 无需认证 | `false` 或省略 | (省略) | (省略) | 不需要 |
| 普通用户必须认证 | `true` | (省略) | (省略) | **必需** (`'read:account'` 等) |
| 必须是版主或更高权限 | (省略) | `true` | (省略) | **必需** (例: `'read:admin:show-user'`) |
| 必须是管理员 | (省略) | (省略) | `true` | **必需** (例: `'write:admin:emoji'`) |
| Misskey 本体专用 (`secure: true`) | 任意 | 任意 | 任意 | **不需要** (由类型 union 排除) |

**`secure: true` 的例外**: [endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 的 `secure: true` union variant 独立于其他 require* 字段，不要求 `kind`。实际例子: [auth/accept.ts](../../../../../packages/backend/src/server/api/endpoints/auth/accept.ts) (`secure: true + requireCredential: true`，没有 `kind`)、[i/export-user-lists.ts](../../../../../packages/backend/src/server/api/endpoints/i/export-user-lists.ts) 也相同。由于第三方应用无法调用，所以无需 OAuth scope。

此外还可以使用:

- **`requiredRolePolicy: 'canCreateChannel'`** — 仅允许具备指定角色策略的用户。**必须设置 `requireCredential: true`**: [ApiCallService.ts](../../../../../packages/backend/src/server/api/ApiCallService.ts) 在 `requiredRolePolicy` 分支中假定非 null 并访问 `user!.id`，因此与允许匿名组合时，会因 TypeError 返回 500。若也希望允许匿名，不应在 `meta` 中声明，而应在运行时调用 `RoleService.getUserPolicies(me ? me.id : null)` 判断 ([endpoints/notes/global-timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/global-timeline.ts) 的模式)。策略列表参阅 [`RolePolicies`](../../../../../packages/backend/src/core/RoleService.ts)
- **`secure: true`** — 只允许 Misskey 本体前端调用 (无法使用 OAuth 令牌调用)。如上所述，不需要 `kind`

## `kind` 的取值

完整列表见 [`packages/misskey-js/src/consts.ts`](../../../../../packages/misskey-js/src/consts.ts) 的 `permissions` 数组。典型示例:

| 模式 | 示例 |
|---|---|
| 普通 read | `'read:account'`, `'read:notifications'`, `'read:drive'`, `'read:reactions'` |
| 普通 write | `'write:account'`, `'write:notes'`, `'write:reactions'`, `'write:drive'` |
| Admin read | `'read:admin:meta'`, `'read:admin:server-info'`, `'read:admin:show-user'`, `'read:admin:user-ips'` |
| Admin write | `'write:admin:reset-password'`, `'write:admin:suspend-user'`, `'write:admin:emoji'`, `'write:admin:roles'` |

新增操作领域时，也需要向 `consts.ts` 的 `permissions` 数组中添加。

## `errors` 的写法

```ts
errors: {
	noSuchNote: {                                            // ← 键使用 camelCase
		message: 'No such note.',                            // ← 英文硬编码 (后端没有 i18n 机制)
		code: 'NO_SUCH_NOTE',                                // ← code 使用 SCREAMING_SNAKE_CASE
		id: '17a0e0fa-3f3e-4f3e-9f3e-3f3e3f3e3f3e',          // ← UUID v4。在仓库内唯一
		httpStatusCode: 404,                                 // ← 可选。覆盖 HTTP 状态码
		kind: 'client',                                      // ← 可选。'client' (默认) / 'server' / 'permission'
	},
},
```

`httpStatusCode` 和 `kind` 可通过 [error.ts](../../../../../packages/backend/src/server/api/error.ts) 的 `E` 类型接收。未指定时采用默认行为 (客户端错误为 400 类)。

命名规则 (既有实现保持一致):

- 键: `camelCase` (`noSuchNote`, `cannotReRenote`, `alreadyBlocking`, `youHaveBeenBlocked`)
- `code`: `SCREAMING_SNAKE_CASE` (`'NO_SUCH_NOTE'`, `'CANNOT_RENOTE_TO_A_PURE_RENOTE'`)
- 前缀模式: `NO_SUCH_*` / `CANNOT_*` / `ALREADY_*` / `TOO_MANY_*` / `INVALID_*` / `*_REQUIRED`

`throw new ApiError(meta.errors.noSuchNote, { reason: '詳細情報' })` 的第 2 个参数写入 `info`，作为响应 JSON 的 `error.info` 返回。

## `res` 的写法

JSON Schema 或对 packed entity 的引用:

```ts
// 简单对象
res: {
	type: 'object',
	optional: false, nullable: false,
	properties: {
		count: { type: 'integer' },
	},
},

// packed entity 引用
res: {
	type: 'object',
	optional: false, nullable: false,
	ref: 'Note',                  // ← packages/backend/src/models/json-schema/*.ts 中的定义名称
},

// 数组
res: {
	type: 'array',
	optional: false, nullable: false,
	items: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'Note',
	},
},
```

各属性的 `optional: false, nullable: false` 都 **必须显式声明**。省略后 schema 会变宽松，生成的 misskey-js 类型也会变得模糊。

## `paramDef` (AJV) 实用模式

`paramDef` 是通过 AJV (`new Ajv({ useDefaults: true })`) 编译的 JSON Schema 7 兼容模式。详情参阅 [endpoint-base.ts](../../../../../packages/backend/src/server/api/endpoint-base.ts) 的 AJV 初始化。

### 自定义 format

只有 **`format: 'misskey:id'`** 是 Misskey 自定义的 ([endpoint-base.ts](../../../../../packages/backend/src/server/api/endpoint-base.ts) 的 `addFormat`):

```ts
ajv.addFormat('misskey:id', /^[a-zA-Z0-9]+$/);
```

其他 (`'date-time'`, `'email'`, `'url'` 等) 都是 JSON Schema 标准。AJV 默认不进行 format 验证，但 Misskey 的 AJV 设置对格式名仅进行不报验证错误并放行程度的处理 (只有 ID 模式实际进行正则表达式验证)。

### 基本模式

```ts
export const paramDef = {
	type: 'object',
	properties: {
		noteId: { type: 'string', format: 'misskey:id' },         // 必需 ID
		text: { type: 'string', minLength: 1, maxLength: 500 },   // 字符长度约束
		count: { type: 'integer', minimum: 0, maximum: 100, default: 10 },
		isPublic: { type: 'boolean', default: false },
		visibility: { type: 'string', enum: ['public', 'home', 'followers', 'specified'] },
	},
	required: ['noteId'],
} as const;
```

必须添加 `as const`。这样才能推断 `SchemaType<typeof paramDef>` 的类型。

### 分页 (sinceId / untilId / limit)

[notes/timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/timeline.ts):

```ts
properties: {
	limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
	sinceId: { type: 'string', format: 'misskey:id' },
	untilId: { type: 'string', format: 'misskey:id' },
	sinceDate: { type: 'integer' },
	untilDate: { type: 'integer' },
},
```

通过 `QueryService.makePaginationQuery(qb, ps.sinceId, ps.untilId, ps.sinceDate, ps.untilDate)` 应用到 TypeORM 查询构造器。

### 数组与元素约束

```ts
properties: {
	// 唯一・最少 1・最多 100 个 ID 的列表
	noteIds: {
		type: 'array',
		uniqueItems: true,
		minItems: 1,
		maxItems: 100,
		items: { type: 'string', format: 'misskey:id' },
	},
},
```

实际例子: [notes/show-partial-bulk.ts](../../../../../packages/backend/src/server/api/endpoints/notes/show-partial-bulk.ts) (`noteIds`)、[notes/drafts/create.ts](../../../../../packages/backend/src/server/api/endpoints/notes/drafts/create.ts) (`fileIds` / `visibleUserIds` 带有 `uniqueItems`)

### `oneOf` / `anyOf` (互斥选择)

允许多种请求参数形式时:

```ts
properties: {
	userId: { type: 'string', format: 'misskey:id' },
	username: { type: 'string' },
	host: { type: 'string', nullable: true },
},
anyOf: [
	{ required: ['userId'] },
	{ required: ['username'] },
],
```

`res` 中也可使用 `oneOf` 表示变体响应 ([ap/show.ts](../../../../../packages/backend/src/server/api/endpoints/ap/show.ts) 的 `res`):

```ts
res: {
	optional: false, nullable: false,
	oneOf: [
		{ type: 'object', properties: { type: { enum: ['User'] }, object: { ref: 'UserDetailedNotMe' } } },
		{ type: 'object', properties: { type: { enum: ['Note'] }, object: { ref: 'Note' } } },
	],
},
```

### `additionalProperties` (动态键)

表示“任意键 → 值的类型”，而不是固定 `properties` 时:

```ts
data: {
	type: 'object',
	additionalProperties: {
		anyOf: [{ type: 'number' }],
	},
},
```

实际例子: [retention.ts](../../../../../packages/backend/src/server/api/endpoints/retention.ts)、[admin/get-table-stats.ts](../../../../../packages/backend/src/server/api/endpoints/admin/get-table-stats.ts)

使用 `type: 'object', additionalProperties: true` 时，会变为“接受任意内容” (不验证)。

### `default` (补充值)

AJV 以 `useDefaults: true` 构建，因此声明 `default` 后，请求没有对应值时会自动填入:

```ts
properties: {
	includeMyRenotes: { type: 'boolean', default: true },
},
```

可以处理客户端省略值的情况，因此对向后兼容的变更很有用。

### nullable 属性

```ts
properties: {
	parentId: { type: 'string', format: 'misskey:id', nullable: true },
},
```

添加 `nullable: true` 后，会显式接受 `null`。

## OpenAPI 映射

来自 [gen-spec.ts](../../../../../packages/backend/src/server/api/openapi/gen-spec.ts):

| meta 字段 | OpenAPI 映射 |
|---|---|
| `description` | operation description (开头) |
| `secure: true` | description 中包含 "**Internal Endpoint**: ..." 警告 |
| `requireCredential: true` | description 中包含 "**Credential required**: *Yes*" + `security: [bearerAuth]` |
| `kind` | description 中包含 "**Permission**: *<kind>*" |
| `tags[0]` | operation tag (实际上只有第 1 个) |
| `requireFile: true` | requestBody 变为 `multipart/form-data`，并添加 `file: { type: 'string', format: 'binary' }` |
| `errors` | examples (位于 operation 的 `responses` 下) |
| `res` | response body schema |
| `limit` | `429 Too many requests` 响应添加到 `responses` 中 |
| `allowGet` | 向同一 path 添加 `get` operation (与 POST 同时存在) |

**不反映到 OpenAPI 中 (仅限内部)**: `requireModerator` / `requireAdmin` / `requiredRolePolicy` / `prohibitMoved` / `cacheSec` / `stability`。

## 常见问题

将 PR 审查中常见的错误按“**现象 → 原因 → 修正**”整理。

### 1. 端点返回 404

- **现象**: 调用开发服务器时返回 `{"error": {"code": "UNKNOWN_API_ENDPOINT", ...}}` (通过 GET 的 catch-all)，或直接返回 404 (POST 等)
- **原因**: 遗漏注册到 [endpoint-list.ts](../../../../../packages/backend/src/server/api/endpoint-list.ts)。端点不会通过 glob 自动收集
- **修正**: → [knowledge/endpoint-list.md](endpoint-list.md)

### 2. CI `check-misskey-js-autogen` 失败

- **现象**: PR 中出现 `Please regenerate misskey-js` 评论
- **原因**: 修改 `meta` / `paramDef` / `res` 后没有重新生成 misskey-js 自动生成物
- **修正**: → [shipping-misskey-change/references/tasks/regenerate-misskey-js.md](../../../shipping-misskey-change/references/tasks/regenerate-misskey-js.md)

### 3. CI `spdx` 任务失败

- **现象**: 出现 `SPDX header missing` 消息
- **原因**: 新 `.ts` 文件缺少 SPDX 头
- **修正**: 在文件开头添加 SPDX。注意: `packages/misskey-js/` 下使用单独的 MIT 许可，因此不需要 SPDX

### 4. 客户端收到 500 + 缺少 error 类型

- **现象**: 前端想根据 `result.error.code` 判断分支，但 misskey-js 类型中没有它。响应为 500
- **原因**: 对未列入 `meta.errors` 的错误使用了 `throw new ApiError({...})` 或 `throw new Error(...)`
- **修正**: 业务错误必须先注册到 `meta.errors`，再使用 `throw new ApiError(meta.errors.<key>)`
- **反向陷阱**: “连意外错误都用 `ApiError` 包装”也不正确。`endpoints/notes/create.ts` 的 `catch` 分支末尾 `throw err;` 可作为参考

### 5. `me.id` 出现 `Cannot read properties of null`

- **现象**: 未认证请求出现 TypeError
- **原因**: `requireCredential: false` 时 `me` 是 `MiLocalUser | null`，却没有 null 检查就使用了 `me.id`
- **修正**: 添加 null 检查，或在必须认证时改为 `requireCredential: true`

### 6. UUID 与其他端点冲突

- **现象**: 复用 `errors.id` 会导致 misskey-js 中的类型混乱
- **原因**: 将 UUID 硬编码并复用
- **修正**: 确认是否冲突

  ```bash
  grep -r "id: '<生成した UUID>'" packages/backend/src/server/api/endpoints/
  ```

  新生成使用 `node -e "console.log(crypto.randomUUID())"`

### 7. 在 `paramDef` 中写入 `policies`

- **现象**: API 变得不自然，例如“请在 payload 中传入 `gtlAvailable: true`” / 客户端指定后便可绕过限制
- **原因**: 角色策略是 **动态获取的**
- **修正**: 从 paramDef 中移除，在 `exec` 内调用 `RoleService.getUserPolicies(me?.id)` 判断

### 8. 用日文编写错误消息

- **现象**: `message: 'ノートが見つかりません'` 这样的日文未经 i18n 处理就传给客户端
- **原因**: 后端没有 i18n 机制
- **修正**: `message` 统一使用英文硬编码。前端自行以 `error.id` (UUID) 或 `error.code` 为键进行 localize

### 9. 遗漏 `as const`

- **现象**: `Endpoint<typeof meta, typeof paramDef>` 的类型推断失效，`ps` 的类型变为 `any`
- **修正**: 必须添加 `export const meta = { ... } as const;` 和 `export const paramDef = { ... } as const;`

### 10. 设置了 `requireCredential: true` 却遗漏 `kind`

- **现象**: TypeScript 类型错误 (`Property 'kind' is missing`)
- **原因**: [endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 的联合约束在类型层面要求 `kind` 必需
- **修正**: 将适当的 OAuth 权限范围设置到 `kind`
- **例外**: `secure: true` (Misskey 本体专用) 的端点在 [endpoints.ts](../../../../../packages/backend/src/server/api/endpoints.ts) 中属于其他 union variant，不需要 `kind`

### 11. 遗漏调用 `requireFile: true` 的 cleanup，留下临时文件

- **现象**: 上传后即使端点正常结束 / 因异常结束，文件仍一直留在 OS 临时目录中，最终占满磁盘
- **原因**: [endpoint-base.ts](../../../../../packages/backend/src/server/api/endpoint-base.ts) 自动调用 `cleanup` 的情况 **仅限 AJV 验证失败时**
- **修正**: 用 `try { ... } finally { cleanup!(); }` 包裹 ([drive/files/create.ts](../../../../../packages/backend/src/server/api/endpoints/drive/files/create.ts) 的 `finally { cleanup!(); }` 可作为参考)

### 12. 只设置 `requiredRolePolicy` 却允许匿名

- **现象**: 匿名调用 API 时返回 500 + `TypeError: Cannot read properties of null (reading 'id')`
- **原因**: [ApiCallService.ts](../../../../../packages/backend/src/server/api/ApiCallService.ts) 在带有 `requiredRolePolicy` 的端点中假定非 null 并访问 `user!.id`
- **修正**: 静态声明必需策略时，必须同时设置 `requireCredential: true`。若希望给匿名用户应用不同的策略集，应在运行时调用 `RoleService.getUserPolicies(me ? me.id : null)` 判断 ([notes/global-timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/global-timeline.ts) 的模式)

### 13. e2e 测试无法启动

- **现象**: 执行 `pnpm --filter backend test:e2e` 后立即失败 / DB 连接错误
- **原因**: 缺少 `.config/test.yml`
- **修正**: → [knowledge/backend-testing.md §前提](backend-testing.md)
