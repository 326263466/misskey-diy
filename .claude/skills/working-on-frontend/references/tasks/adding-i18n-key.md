# 新增 / 修改 i18n 键

本页说明新增 / 修改 UI 文案时的步骤。**只允许手动编辑 `locales/ja-JP.yml`**。

## 前提 (绝对 NG)

- **禁止编辑 `locales/<lang>.yml` (ja-JP.yml 以外)**。它们是 Crowdin 的自动分发目标，手动修改会在下次同步时被覆盖丢失 ([locales/README.md](../../../../../locales/README.md), [crowdin.yml](../../../../../crowdin.yml))
- 不要在 SFC 中直接写字符串字面量 (`<span>こんにちは</span>` 等)。必须通过 `i18n.ts.<key>` 引用
- 破坏性重命名现有键会丢失 Crowdin 翻译资产。拆分为**新增 → 迁移 → 删除旧键**三个阶段。详细步骤和误改恢复见 [knowledge/i18n-usage.md §Crowdin 安全措施](../knowledge/i18n-usage.md)

## 步骤 1: 在 ja-JP.yml 中添加键

编辑 [locales/ja-JP.yml](../../../../../locales/ja-JP.yml)。保持 YAML 层级结构，放入相关章节：

```yaml
# 顶层简单键
save: "保存"

# 嵌套分类 (下划线前缀表示内部分类)
_settings:
  general: "全般"
  appearance: "外観"

# 带参数 (简单占位符替换)
# 只接受 {name} 形式。不支持 ICU MessageFormat (plural/select)
greeting: "こんにちは、{name}さん"
```

### 命名惯例

- 简单键：lowerCamelCase (例：`saveChanges`, `confirmDelete`)
- 分类：下划线前缀 (例：`_settings`, `_abuseUserReport`)
- 在现有章节内添加时，**遵循周围的现有排列和语义分组** (例如 `_settings` 按功能块排列，不按字母排序)。可以将整个新章节添加到末尾
- **含 HTML 标签 (`<b>` `<br>` `<strong>` 等) 或 `:` `'` `&` 的值必须用双引号包裹** (不加引号会导致 YAML 解析失败)

**详情：** 不支持 ICU 时的替代策略、保留键 `_lang_`、Storybook 行为见 → [knowledge/i18n-usage.md §限制与补充](../knowledge/i18n-usage.md)

## 步骤 2: 自动重新生成类型定义

`packages/i18n/build.ts` 解析 `ja-JP.yml`，将 TypeScript 接口输出到 [packages/i18n/src/autogen/locale.ts](../../../../../packages/i18n/src/autogen/locale.ts)。

### 自动 (推荐)

运行 `pnpm dev` 时，`packages/i18n` 的 watch 脚本 (`nodemon ... tsx ./build.ts --watch`) 会检测 yml 修改并自动重新生成。

### 手动

```bash
pnpm --filter i18n generate
```

实际命令是 `tsx scripts/generateLocaleInterface.ts`。

### 失败模式

未执行此操作就在 frontend 引用 `i18n.ts.<newKey>` 时，因为键未添加到 `Locale` 接口，typecheck 会报错 `Property '<newKey>' does not exist on type 'Locale'` (由 `pnpm --filter frontend lint` 检出)。类型错误、运行时警告 (`Unexpected locale key`, `Missing locale parameters`) 及处理方法见 → [knowledge/i18n-usage.md §故障排查](../knowledge/i18n-usage.md)。

## 步骤 3: 在 frontend 中引用

```ts
import { i18n } from '@/i18n.js';
```

| 用途 | 写法 |
|---|---|
| 简单字符串 | `i18n.ts.save` |
| 嵌套 | `i18n.ts._settings.general` |
| 带参数 | `i18n.tsx.greeting({ name: userName })` |
| Vue 模板内 | `{{ i18n.ts.save }}` / `{{ i18n.tsx.greeting({ name }) }}` |

`i18n.ts` 是带类型的字符串，`i18n.tsx` 是填入 `{name}` 占位符的函数 (只存在于带参数键；是简单字符串替换，并非 ICU MessageFormat)。

**详情：** 嵌入 HTML 标签、computed 响应式引用、动态切换键、方括号语法 (`i18n.ts['2fa']`) 等实现模式见 → [knowledge/i18n-usage.md §实现模式](../knowledge/i18n-usage.md)

## 步骤 4: 验证

```bash
# 重新生成 i18n 类型 → typecheck + eslint (lint 不调用 generate，因此必须按顺序执行)
pnpm --filter i18n generate
pnpm --filter i18n lint

# 在 frontend 中检查新键引用处的类型
pnpm --filter frontend lint

# 确认其他语言 yml 没有 diff (无输出即 OK)
git diff --name-only develop -- 'locales/*.yml' | grep -v '^locales/ja-JP\.yml$'
```

**注意：** 将 `grep -v 'ja-JP.yml'` 用于 **diff 正文**时，即使只修改 ja-JP.yml，`+新增行` 也会被保留，输出必然非空。正确做法是先通过 `--name-only` 只保留文件名，再按完整匹配排除。

## 示例：添加“删除帖子？”确认对话框

1. `locales/ja-JP.yml`:
   ```yaml
   _notes:
     deleteConfirm: "このノートを削除しますか？"
   ```
2. `pnpm --filter i18n generate` (或通过 `pnpm dev` 运行 watch)
3. SFC:
   ```vue
   <script setup lang="ts">
   import { i18n } from '@/i18n.js';
   import * as os from '@/os.js';

   async function onDelete() {
     const { canceled } = await os.confirm({
       type: 'warning',
       text: i18n.ts._notes.deleteConfirm,
     });
     if (canceled) return;
     // 删除处理
   }
   </script>
   ```

## 参考文件

- [locales/README.md (★ 编辑政策依据)](../../../../../locales/README.md)
- [locales/ja-JP.yml](../../../../../locales/ja-JP.yml)
- [packages/i18n/build.ts](../../../../../packages/i18n/build.ts)
- [packages/i18n/src/autogen/locale.ts (生成物)](../../../../../packages/i18n/src/autogen/locale.ts)
- [packages/frontend/src/i18n.ts](../../../../../packages/frontend/src/i18n.ts)
