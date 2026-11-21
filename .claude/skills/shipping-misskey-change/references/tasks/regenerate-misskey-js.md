# 重新生成 misskey-js 自动生成类型

修改 backend 的 API endpoint 或模式 (`meta` / `paramDef` / `res`) 后，更新 `packages/misskey-js/src/autogen/` 自动生成类型的步骤。

**遗漏会导致 CI 的 `check-misskey-js-autogen` 必然失败**。这是最常见的错误之一。

## 何时执行

变更符合以下任一情况时:

- 新增端点 (`packages/backend/src/server/api/endpoints/<category>/<name>.ts`)
- 修改既有端点的 `meta` (errors / res / kind / requireCredential 等)
- 修改既有端点的 `paramDef` (输入 schema)
- 修改 packed entity (`packages/backend/src/models/json-schema/*.ts`)

实际上可理解为“修改 `packages/backend/src/server/api/` 下的内容后都必须执行”。

## 执行命令

```bash
# 从仓库根目录执行
pnpm build-misskey-js-with-types
```

内部会一次执行以下内容:

1. backend 构建 (`pnpm --filter backend build`)
2. 生成 OpenAPI spec (`packages/backend/built/api.json`)
3. 生成 misskey-js 用 schema (`packages/misskey-js/generator/api.json`)
4. 重新生成 misskey-js 的 TypeScript 类型 (`packages/misskey-js/src/autogen/{types,entities,endpoint,models,apiClientJSDoc}.ts`)
5. misskey-js 构建 + API extractor

运行时间约为 1-3 分钟。出现超时警告时，使用相当于 `--timeout=600000` 的较长设置。

## 执行后确认

```bash
# 简单确认有哪些变更
git status --short -- packages/misskey-js/
git diff --stat -- packages/misskey-js/src/autogen/

# 希望查看内容时
git diff -- packages/misskey-js/src/autogen/
```

## 差异模式

- **没有差异** → backend 变更不影响 misskey-js 的公开类型 (内部重构等)。不需要额外提交
- **有差异** → `packages/misskey-js/src/autogen/` 下的文件 **必须纳入 commit**

  ```bash
  git add packages/misskey-js/src/autogen/
  ```

  `api.json` 差异较大时，确认 API endpoint 的 `meta` / `paramDef` / `res` 定义是否符合预期。

## 注意

- 此命令用于 **backend 编辑后的确认**。未修改 backend 就运行时，根据构建缓存情况可能成为 no-op
- 执行时会更新 `packages/backend/built/`、`packages/misskey-js/built/` 等中间生成物，但这些属于 `.gitignore` 范围
- 自动生成物以外 (`packages/misskey-js/src/` 中除 `autogen/` 外的内容) 出现意外差异时，可能混入了本地编辑，应先停止并调查原因
- `packages/misskey-js/` 下是 **MIT 许可的子包**，因此 `autogen/` 文件不添加 / 不需要 AGPL SPDX 头

## CI 失败时的消息示例

```
CI: check-misskey-js-autogen
> Please regenerate misskey-js by running:
>   pnpm build-misskey-js-with-types
> and commit the changes under packages/misskey-js/src/autogen/.
```

在本地再次执行上述命令 → 将差异 commit → 再次 push。

## 相关

- 新增 API endpoint 的完整步骤 → [working-on-backend/references/tasks/adding-api-endpoint.md](../../../working-on-backend/references/tasks/adding-api-endpoint.md)
- `meta` / `paramDef` / `res` 规范 → [working-on-backend/references/knowledge/api-meta-paramdef.md](../../../working-on-backend/references/knowledge/api-meta-paramdef.md)
