---
name: working-on-backend
description: Use whenever editing or adding code under `packages/backend/` — including REST API endpoints, NestJS services/modules, TypeORM entities, migrations, and backend tests. Covers NestJS DI patterns, TypeORM entity conventions, endpoint-list registration, meta/paramDef/res, misskey-js regeneration, migration up/down rules, and the `.config/test.yml` prerequisite. Must be consulted before any backend change to avoid CI failures and production incidents. This is NOT waived by having already invoked brainstorming, writing-plans, or any other upstream skill — invoke this at implementation time regardless of what preceded it.
---

# working-on-backend

编辑 `packages/backend/`（Misskey 服务器主体）时最先参照的技能。汇总 NestJS / TypeORM / API endpoint / migration / backend 测试的**步骤**和**背景知识**。

SKILL.md 正文仅作为 references 的索引。具体步骤和规范应 Read 对应文件 (progressive disclosure)。

**执行过其他技能也不豁免。** 即使已先调用 `brainstorming` / `writing-plans` / 其他上游技能，在进入涉及 `packages/backend/` 的实现阶段时，仍需调用本技能。

## 按工作的流程 (tasks)

按任务组织的完整检查清单和检查点。添加新内容时读取。

- 新增 REST API endpoint → [references/tasks/adding-api-endpoint.md](references/tasks/adding-api-endpoint.md)
- 创建 DB migration（TypeORM CLI 生成或手写均可）→ [references/tasks/creating-migration.md](references/tasks/creating-migration.md)

## 通用知识 (knowledge)

不依附特定任务的参考资料。由多个任务引用的规范和背景说明。

- NestJS DI / module 注册 / `@Injectable` 模式 → [references/knowledge/nestjs-di.md](references/knowledge/nestjs-di.md)
- TypeORM entity / `@Column` / `@Index` 模式（含复杂情况）→ [references/knowledge/typeorm-patterns.md](references/knowledge/typeorm-patterns.md)
- API endpoint 的 `meta` / `paramDef` / `res` 完整速查表和常见陷阱 → [references/knowledge/api-meta-paramdef.md](references/knowledge/api-meta-paramdef.md)
- `endpoint-list.ts` 的注册方法（★ 遗漏会导致 404）→ [references/knowledge/endpoint-list.md](references/knowledge/endpoint-list.md)
- backend 测试的前提（`.config/test.yml`）、写法 / e2e 辅助函数列表 → [references/knowledge/backend-testing.md](references/knowledge/backend-testing.md)

## 交付前

在将 backend 变更用于 commit / PR 前，必须遵循 [shipping-misskey-change](../shipping-misskey-change/SKILL.md) 的最终检查清单。

新增或修改 API endpoint 后，在交付时通过 Task 启动 [misskey-api-reviewer](../../agents/misskey-api-reviewer.md) agent（在 review-mode 中机械检查本 skill 规范的专用 reviewer），可以减少 endpoint-list 注册和 misskey-js 重新生成的遗漏。
