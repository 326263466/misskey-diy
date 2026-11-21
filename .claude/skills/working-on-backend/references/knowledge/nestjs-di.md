# NestJS DI / module 注册模式

Misskey 的 backend 使用 NestJS 11 + Fastify 5 + TypeORM 1 (PostgreSQL) + Redis。以 DI 容器和 Repository 模式为核心。

## 架构

- **DI 容器**: NestJS 的 `@Injectable()` 服务 + Repository (TypeORM) 模式
- **DI 令牌**: 从 [`@/di-symbols.js`](../../../../../packages/backend/src/di-symbols.ts) 的 `DI`，通过 `@Inject(DI.xxx)` 注入
- **构建**: 通过 `rolldown -c` 打包到 `built/`。类型检查使用 `tsc`

## 端点中的 DI

API endpoint 编写为 extends `Endpoint<typeof meta, typeof paramDef>` 的类。添加 `@Injectable()`，并在构造函数中通过 `@Inject(DI.xxx)` 注入 Repository / Service。

```ts
import { Inject, Injectable } from '@nestjs/common';
import type { NotesRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,
		// 按需 inject 其他 RoleService, UserEntityService, GlobalEventService 等
	) {
		super(meta, paramDef, async (ps, me) => {
			// 例如 this.notesRepository.findOneBy(...) 这样使用
		});
	}
}
```

`// eslint-disable-line import/no-default-export` 是 Endpoint 的惯例 (NestJS 要求 default export，而 ESLint 规则对此有限制)。

## 主要 DI 令牌

由 `@/di-symbols.js` 提供。典型示例:

| 令牌 | 类型 | 用途 |
|---|---|---|
| `DI.notesRepository` | `NotesRepository` | notes 表的 TypeORM Repository |
| `DI.usersRepository` | `UsersRepository` | users 表 |
| `DI.driveFilesRepository` | `DriveFilesRepository` | drive_file 表 |
| `DI.config` | `Config` | 应用配置 |
| `DI.redis` | `Redis` | Redis 客户端 |
| `DI.db` | `DataSource` | TypeORM DataSource (需要执行 raw SQL 时) |

Service 类 (例: `NoteCreateService`, `RoleService`, `UserEntityService`) **不通过令牌，而是直接按类型 inject**:

```ts
constructor(
	private roleService: RoleService,
	private userEntityService: UserEntityService,
) {}
```

## Service 类的写法

Service 添加 `@Injectable()`，在构造函数中声明所需依赖。必须作为 provider 注册到 NestJS 的 module (`packages/backend/src/core/CoreModule.ts` 等)。

```ts
@Injectable()
export class MyService {
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		private roleService: RoleService,
	) {}

	async doSomething(noteId: string) {
		const note = await this.notesRepository.findOneBy({ id: noteId });
		// ...
	}
}
```

新增 Service 时，**也必须加入 module 的 `providers` 数组**。最快的方法是确认既有 Service 是否注册在 `CoreModule` 中。

## Module 结构

主要 module 如下:

- **CoreModule** (`src/core/CoreModule.ts`) — 汇总 Service
- **EndpointsModule** (`src/server/api/EndpointsModule.ts`) — 通过 `Object.entries()` 遍历 endpoint-list.ts，自动生成 NestJS provider (`provide: 'ep:<path>'`)
- **GlobalModule** (`src/GlobalModule.ts`) — Repository / Config / Redis / DataSource 等底层依赖
- **QueueModule** (`src/core/QueueModule.ts`) — BullMQ 任务队列

新增 endpoint 时无需显式注册到 module (参阅 [knowledge/endpoint-list.md](endpoint-list.md))。新增 Service 时，需要在 CoreModule (或相应 module) 中注册 provider。

## 既有示例 (DI / 异常处理清晰的参考实现)

- [endpoints/notes/create.ts](../../../../../packages/backend/src/server/api/endpoints/notes/create.ts) — 按类型注入 Service (`NoteEntityService` / `NoteCreateService`) + `meta.errors` + 使用 `try/catch` 转换业务错误 + 末尾 `throw err;` 的两层处理
- [endpoints/i/pin.ts](../../../../../packages/backend/src/server/api/endpoints/i/pin.ts) — 在 `.catch(err => { ... throw err; })` 中采用相同错误转换
- [endpoints/notes/global-timeline.ts](../../../../../packages/backend/src/server/api/endpoints/notes/global-timeline.ts) — 通过 `RoleService.getUserPolicies()` 动态判断策略
