# Backend

面向实现和审查后端及数据库的贡献者。

[Contribution guide](../../CONTRIBUTING.md)

## Nest

### Nest Service Circular dependency / Nest 中服务循环引用导致错误时

#### forwardRef
先简单尝试 `forwardRef`

```typescript
export class FooService {
	constructor(
		@Inject(forwardRef(() => BarService))
		private barService: BarService
	) {
	}
}
```

#### OnModuleInit
不行的话使用 `OnModuleInit`

`moduleRef.get(BarService.name)` 使用字符串令牌解析服务，因此除了通常的 `BarService` 注册，还需要在同一模块的 `providers` 中注册 alias。Misskey 将其注册在 [CoreModule](../../packages/backend/src/core/CoreModule.ts) 中。

```typescript
providers: [
	BarService,
	{ provide: BarService.name, useExisting: BarService },
],
```

```typescript
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { BarService } from '@/core/BarService';

@Injectable()
export class FooService implements OnModuleInit {
	private barService: BarService // 从 constructor 移到此处

	constructor(
		private moduleRef: ModuleRef,
	) {
	}

	async onModuleInit() {
		this.barService = this.moduleRef.get(BarService.name);
	}

	public async niceMethod() {
		return await this.barService.incredibleMethod({ hoge: 'fuga' });
	}
}
```

##### Service Unit Test
测试中需要调用 `onModuleInit`

```typescript
// import ...

describe('test', () => {
	let app: TestingModule;
	let fooService: FooService; // for test case
	let barService: BarService; // for test case

	beforeEach(async () => {
		app = await Test.createTestingModule({
			imports: ...,
			providers: [
				FooService,
				{ // mock（可能并非必须 mock）
					provide: BarService,
					useFactory: () => ({
						incredibleMethod: jest.fn(),
					}),
				},
				{ // 设为 Provide
					provide: BarService.name,
					useExisting: BarService,
				},
			],
		})
			.useMocker(...
			.compile();

		fooService = app.get<FooService>(FooService);
		barService = app.get<BarService>(BarService) as jest.Mocked<BarService>;

		// 执行 onModuleInit
		await fooService.onModuleInit();
	});

	test('nice', async () => {
		await fooService.niceMethod();

		expect(barService.incredibleMethod).toHaveBeenCalled();
		expect(barService.incredibleMethod.mock.lastCall![0])
			.toEqual({ hoge: 'fuga' });
	});
})
```

## 生成 Misskey.js 类型
```bash
pnpm build-misskey-js-with-types
```

## SQL / TypeORM

### INSERT 时使用 insert 而非 save
#6441

### placeholder
使用查询构造器生成 SQL 时，占位符不能重复
例如
``` ts
query.andWhere(new Brackets(qb => {
	for (const type of ps.fileType) {
		qb.orWhere(`:type = ANY(note.attachedFileTypes)`, { type: type });
	}
}));
```
这样写会在循环中多次使用 `type` 占位符，导致问题
因此需要改成下面这样
```ts
query.andWhere(new Brackets(qb => {
	for (const type of ps.fileType) {
		const i = ps.fileType.indexOf(type);
		qb.orWhere(`:type${i} = ANY(note.attachedFileTypes)`, { [`type${i}`]: type });
	}
}));
```

### Not `null` in TypeORM
```ts
const foo = await Foos.findOne({
	bar: Not(null)
});
```
这样的查询（`bar` 不是 `null`）不会按预期工作。
改成下面这样：
```ts
const foo = await Foos.findOne({
	bar: Not(IsNull())
});
```

### `null` in SQL
执行 SQL 时，如果参数可能为 `null`，就必须根据情况使用不同的 SQL 语句
例如
``` ts
query.where('file.folderId = :folderId', { folderId: ps.folderId });
```
在这样的处理中，如果 `ps.folderId` 为 `null`，最终会执行类似 `file.folderId = null` 的查询；这不是正确的 SQL，因此无法得到预期结果
因此需要改成下面这样
``` ts
if (ps.folderId) {
	query.where('file.folderId = :folderId', { folderId: ps.folderId });
} else {
	query.where('file.folderId IS NULL');
}
```

### `[]` in SQL
执行 SQL 时，如果 `IN` 的参数可能为 `[]`（空数组），就必须根据情况使用不同的 SQL 语句
例如
``` ts
const users = await Users.find({
	id: In(userIds)
});
```
在这样的处理中，如果 `userIds` 为 `[]`，最终会执行类似 `user.id IN ()` 的查询；这不是正确的 SQL，因此无法得到预期结果
因此需要改成下面这样
``` ts
const users = userIds.length > 0 ? await Users.find({
	id: In(userIds)
}) : [];
```

### 数组下标 in SQL
SQL 中的数组下标**从 1 开始**。
要访问 `[a, b, c]` 中的 `a`，应将 `[0]` 改写为 `[1]`

### null IN
对可能包含 null 的列使用 IN 时，直接使用会导致问题，因此应通过 OR 等方式处理 null。

### 删除 enum 时需谨慎
删除 enum 的枚举值时，必须删除所有具有该值的记录

如果删除代价过高或无法删除，就不要删除

## Migration 创建方法
在仓库根目录运行：
```sh
pnpm --filter backend exec typeorm migration:generate -d ormconfig.js -o --esm migration/<PascalName>
```

- 使用工作区已安装的 TypeORM CLI。配置文件和输出路径相对于 `packages/backend/` 解析，生成文件位于 `packages/backend/migration/`
- 生成的脚本含有不必要的变更，请删除这些内容
- `-o` (`--outputJs`) 生成 JS 格式，`--esm` 生成 ESM 格式。Misskey 的现有 migration 均为 ESM JS，因此两个选项都需要
