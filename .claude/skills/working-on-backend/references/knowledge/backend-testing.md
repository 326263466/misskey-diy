# Backend 测试的前提与写法

本文将 Misskey backend 的测试结构、`.config/test.yml` 的前提，以及 e2e 测试辅助函数汇总为 1 个页面。

## 目录

- [前提: `.config/test.yml`](#前提-configtestyml)
- [测试类型与运行命令](#测试类型与运行命令)
- [e2e 测试位置](#e2e-测试位置)
- [公共 setup](#公共-setup)
- [`api()` 辅助函数](#api-辅助函数)
- [`signup()` / `post()` / `uploadFile()` 等](#signup--post--uploadfile-等)
- [本地 DB / Redis](#本地-db--redis)

## 前提: `.config/test.yml`

backend 的测试脚本 (`test` / `test:e2e` / `test:fed`) 都会读取 `.config/test.yml`。**未创建时，测试本身无法启动。**

尚未创建时，手动复制 1 次即可 (以下任选其一):

```bash
ncp .github/misskey/test.yml .config/test.yml
# 或者
cp .github/misskey/test.yml .config/test.yml
```

补充:

- 使用根目录 `pnpm start:test` (为 Playwright 启动测试服务器的命令) 的流程，会在运行时通过 `ncp` 自动复制配置 ([package.json](../../../../../package.json))。通过其他方式直接运行 backend 测试时，需要先进行上述手动复制
- `pnpm start:test` 不是 backend e2e 测试 (`pnpm --filter backend test:e2e`) 的前提 (可能造成端口冲突，请勿使用)

## 测试类型与运行命令

| 类型 | 配置文件 | 运行命令 |
| --- | --- | --- |
| Unit | `packages/backend/vitest.config.unit.ts` | `pnpm --filter backend test` |
| E2E (HTTP / DB) | `packages/backend/vitest.config.e2e.ts` | `pnpm --filter backend test:e2e` |
| Federation | `packages/backend/vitest.config.fed.ts` | `pnpm --filter backend test:fed` |

- 位置: `packages/backend/test/` 下
- 覆盖率: `pnpm --filter backend test-and-coverage`

## e2e 测试位置

`packages/backend/test/e2e/` 的当前文件示例:

```
note.ts            帖子相关 (创建・renote・visibility・附件等)
users.ts           用户相关
timelines.ts       时间线
drive.ts           网盘 (上传/下载)
clips.ts           收藏夹
oauth.ts           OAuth 流程
streaming.ts       WebSocket
api.ts             API 层整体 (认证・速率限制等)
api-visibility.ts  可见范围检查
endpoints.ts       不属于上述类别的其他内容
2fa.ts             2FA
block.ts / mute.ts / antennas.ts / clips.ts / move.ts / nodeinfo.ts / ...
```

**`admin.ts` 不存在**。admin 类端点的 e2e 放在 `api.ts` (作为 API 层行为) 或 `endpoints.ts` (其他类别) 更现实。

### 判断规则

1. 新增端点属于既有类别文件 (`note.ts`, `users.ts` 等) 时，在其中添加 `describe('...', () => { test(...) })`
2. 不属于任何类别时，添加到 `endpoints.ts`
3. 只有测试用例较多 (>200 行) 且独立性较高时，才创建新文件

`describe` 的标签名称 **可读** 就 OK (`describe('Note', ...)`, `describe('管理者操作', ...)` 这样的格式)。无需采用 `<category>/<name>` 格式。

## 公共 setup

`packages/backend/test/setup.e2e.ts` (vitest 的 `setupFiles`) 为各测试文件注册公共 `beforeAll` (初始化测试 DB + 重置环境)。测试服务器的启动/停止由独立的 vitest `globalSetup` (`test-server/entry.ts` 的 `setup()` / `teardown()`) 负责。各测试文件通过自身 `beforeAll` 准备用户:

```ts
import { describe, test, beforeAll, afterAll } from 'vitest';
import * as assert from 'node:assert';
import { api, signup, post, role, uploadFile } from '../utils.js';
import type { UserToken } from '../utils.js';

describe('機能名', () => {
	let alice: UserToken;

	beforeAll(async () => {
		alice = await signup({ username: 'alice' });
	});

	test('正常系', async () => {
		const res = await api('<category>/<name>', { /* params */ }, alice);
		assert.strictEqual(res.status, 200);
	});
});
```

## `api()` 辅助函数

[test/utils.ts](../../../../../packages/backend/test/utils.ts) 中的 `api()`:

```ts
const res = await api('<category>/<name>', params, me?);
// res.status   : HTTP 状态码 (200 / 400 / 401 / 403 / 500 等)
// res.headers  : Headers
// res.body     : 响应 JSON (类型从 misskey.Endpoints 自动推断)
```

省略 `me?` 时为未认证请求。传入 `me` 时，使用该用户的 token 调用。

### 验证错误响应

```ts
test('存在しないノートで怒られる', async () => {
	const res = await api('notes/show', { noteId: '0000000000000000' }, alice);
	assert.strictEqual(res.status, 400);
	assert.strictEqual(castAsError(res.body as any).error.code, 'NO_SUCH_NOTE');
});
```

使用 `castAsError(...).error.code` 可验证 `meta.errors.<key>.code` ([test/utils.ts](../../../../../packages/backend/test/utils.ts) 的 `castAsError`)。

## `signup()` / `post()` / `uploadFile()` 等

### `signup()` — 创建测试用户

```ts
const alice = await signup({ username: 'alice' });        // 默认密码 'test'
const bob = await signup({ username: 'bob', password: 'secret123' });
```

返回值为注册响应 (包含 token)，可直接作为 `api()` 的第 3 个参数传入。

### `post()` — 发布帖子

```ts
const note = await post(alice, { text: 'hello' });
// 返回值为 misskey.entities.Note
```

也可以传入复杂可见范围・附件，例如 `post(alice, { text: ..., visibility: 'specified', visibleUserIds: [...], fileIds: [...] })`。

### `uploadFile()` — 上传文件到网盘

```ts
const file = await uploadFile(alice);                                       // 上传 resources/192.jpg
const file2 = await uploadFile(alice, { path: '192.png' });                 // resources/192.png
const file3 = await uploadFile(alice, { blob: new Blob([...]) });           // 任意 Blob
// 可以把 file.body.id 传入 fileIds
```

### `role()` — 创建角色 + 分配

[test/utils.ts](../../../../../packages/backend/test/utils.ts) 中的 `role()`:

```ts
const myRole = await role(adminUser, { name: 'tester' }, { canCreateChannel: { useDefault: false, priority: 0, value: true } });
// 调用 admin/roles/create。可通过 policies 参数覆盖各项策略
```

测试需要版主・管理员角色时，事先通过 `signup({ ... })` + `role(...)` 创建。

### `createAppToken()` — 带应用 scope 的令牌

```ts
const token = await createAppToken(alice, ['write:notes', 'read:account']);
// token 是字符串。可作为 api() 的 me.token 使用，或通过 { token, bearer: true } 传入并使用 Bearer Auth 调用
```

用于测试 OAuth scope (`kind`)。

### 其他辅助函数

[test/utils.ts](../../../../../packages/backend/test/utils.ts) 还提供:

- `userList()` — 创建用户列表
- `page()` / `play()` — 创建 Page / Flash
- `clip()` / `galleryPost()` / `channel()` — 创建各类资源
- `react()` — 回应
- `simpleGet()` — fetch 封装 (raw HTTP)
- `testPaginationConsistency()` — 全面验证分页行为
- `sendEnvUpdateRequest()` / `sendEnvResetRequest()` — 更新测试环境变量
- `connectStream()` / `waitFire()` — WebSocket (Streaming API)

详情直接参阅源码。

### 既有测试示例

- [test/e2e/note.ts](../../../../../packages/backend/test/e2e/note.ts) — 在 `describe('Note', ...)` 中排列多个 `test(...)` 的传统风格
- [test/e2e/endpoints.ts](../../../../../packages/backend/test/e2e/endpoints.ts) — 不限类别的其他端点
- [test/e2e/api.ts](../../../../../packages/backend/test/e2e/api.ts) — API 层 (认证・速率限制) 行为

## 本地 DB / Redis

backend 的 **测试** 和 **开发** 按用途使用不同的 compose 文件。端口不同，混淆后无法连接。

| 用途 | compose 文件 | host 端口 (db / redis) |
| --- | --- | --- |
| 测试 (`test` / `test:e2e` / `test:fed`) | [packages/backend/test/compose.yml](../../../../../packages/backend/test/compose.yml) | `54312` / `56312` (与 [.github/misskey/test.yml](../../../../../.github/misskey/test.yml) 的端口设置一致) |
| 开发 (`pnpm dev` 等) | `compose.local-db.yml` (仓库根目录) | `5432` / `6379` |

```bash
# 测试用 DB / Redis (测试时使用此配置)
docker compose -f packages/backend/test/compose.yml up -d

# 开发用 DB / Redis (不启动 Misskey 本体，只启动 postgres / redis / meilisearch)
docker compose -f compose.local-db.yml up -d
```

`compose.local-db.yml` 面向开发 (标准端口 `5432` / `6379`)，与测试 DB (`test-misskey` / 端口 `54312` / `56312`) 不同。CI (`.github/workflows/test-backend.yml`) 不使用 docker compose，而是通过 GitHub Actions 的 `services:` 在相同测试端口启动 postgres / redis 容器后运行。
