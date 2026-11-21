# Frontend 测试 (Vitest / Playwright)

Misskey frontend 的测试结构。

## Vitest (unit)

```bash
pnpm --filter frontend test                # 执行一次
pnpm --filter frontend test-and-coverage   # 包含覆盖率
```

### 分布

- 主要位置：`packages/frontend/test/*.test.ts` (例：`i18n.test.ts`, `theme.test.ts`, `is-birthday.test.ts`)
- 对于构建工具等测试，若放在被测代码旁边更容易理解，就在同一目录中以 `*.test.ts` 命名 (例：[packages/frontend/lib/rollup-plugin-unwind-css-module-class-name.test.ts](../../../../../packages/frontend/lib/rollup-plugin-unwind-css-module-class-name.test.ts))
- 公共组件 (`MkX.vue`) 的单元测试目前较少，未采用 `*.spec.ts` / `__tests__/` 形式 (通过 Storybook + Playwright 覆盖)

## Playwright E2E

Playwright 针对**已启动的测试服务器**运行，因此比 unit 测试需要更多前提。请在本地遵循与 [.github/workflows/test-frontend.yml](../../../../../.github/workflows/test-frontend.yml) 的 `e2e` job 相同的步骤：

```bash
# 1. 启动测试用 DB / Redis (使用测试端口，不是开发用 compose.local-db.yml)
docker compose -f packages/backend/test/compose.yml up -d

# 2. 放置测试配置 (若尚未创建。这只是示例，请按环境将 cp 命令替换为合适的命令)
cp .github/misskey/test.yml .config/test.yml

# 3. 全量构建
pnpm build

# 4. 启动测试服务器 + 运行 Playwright (均从仓库根目录执行)
pnpm e2e                # 内部启动 pnpm start:test，等待 http://localhost:61812 后运行 Playwright
```

- 配置：根目录的 [packages/frontend/playwright.config.ts](../../../../../packages/frontend/playwright.config.ts)，测试目标为 `packages/frontend/test/e2e/` 下的 `*.spec.ts`
- 测试本体放在 [packages/frontend/test/e2e/](../../../../../packages/frontend/test/e2e/) 下。

新 frontend 功能的 E2E 原则上用 Playwright 编写。但范围仅限主要 UI 流程 (login / post / drive etc)，细粒度单元测试通常使用 Vitest 或 Storybook 替代。

## Storybook (视觉检查 + Chromatic 视觉回归)

详情见 → [storybook.md](storybook.md)。

```bash
pnpm --filter frontend storybook-dev      # http://localhost:6006
pnpm --filter frontend build-storybook    # 静态构建
```

通常在各组件旁放置 `*.stories.impl.ts` (例：`MkButton.stories.impl.ts`)。使用 Chromatic (`pnpm --filter frontend chromatic`) 检查视觉回归。

## 本地 DB / Redis

frontend 的不同测试类型对 DB / Redis 的要求不同：

- **Vitest (unit)** — 无需 DB。逻辑 / 组件单元测试不连接 backend (CI 的 `vitest` job 也没有 `services:`)
- **Playwright (E2E)** — 通过测试服务器 (`pnpm start:test`) 连接 backend，因此需要 DB / Redis。使用**测试端口的 [packages/backend/test/compose.yml](../../../../../packages/backend/test/compose.yml)** (参考上述 Playwright E2E 步骤)

开发用 `compose.local-db.yml` (db `5432` / redis `6379`) **不用于测试**。它与测试用 `packages/backend/test/compose.yml` (`54312` / `56312`) 端口不同，混淆后会无法连接。
