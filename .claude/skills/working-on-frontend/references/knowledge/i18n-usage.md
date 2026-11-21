# i18n 用法区别 / Crowdin 安全措施 / 故障排查

本页集中说明 `i18n.ts` / `i18n.tsx` 的用法区别、与 Crowdin 的同步机制，以及常见类型错误 / 运行时警告的处理方法。

## 目录

- [基础：ts 与 tsx 的区别](#基础ts-与-tsx-的区别)
- [实现模式](#实现模式)
- [Crowdin 安全措施 (重命名 / 恢复现有键)](#crowdin-安全措施-重命名--恢复现有键)
- [故障排查](#故障排查)
- [限制与补充](#限制与补充)

## 基础：ts 与 tsx 的区别

文案**必须**通过 [i18n.ts](../../../../../packages/frontend/src/i18n.ts) 引用。**所用的变量名本身会随是否有参数而改变**。用错时，以 `i18n.tsx` 调用无参数键会产生类型错误，但以 `i18n.ts` 引用带参数键不会产生类型错误，`{name}` 等会未经替换直接显示在界面上 (参考后文的故障排查)。

- 无参数 → `i18n.ts.<key>` (属性访问)

  ```ts
  os.toast(i18n.ts.removed);
  ```

- 有参数 → `i18n.tsx.<key>(...)` (函数调用)

  ```ts
  os.alert({ type: 'info', text: i18n.tsx.unfollowConfirm({ name: user.username }) });
  ```

  YAML 中包含 `{name}` 形式占位符的键，只能通过 **`i18n.tsx`** 调用。误写成 `i18n.ts.unfollowConfirm` 时，其值会变成格式化前的函数并直接显示。

- **优先复用现有键**。即使看起来需要新增键，也应先 grep `locales/ja-JP.yml`，确认能否复用 `deleteAreYouSure({ x })` 等通用键 (`x` 占位符)。新增键见 [tasks/adding-i18n-key.md](../tasks/adding-i18n-key.md)。其他语言文件是 Crowdin 的自动分发目标，绝对不要手动修改

```vue
<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = defineProps<{ name: string }>();

async function onDelete() {
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx.driveFileDeleteConfirm({ name: props.name }), // 有参数
	});
	if (canceled) return;
	os.toast(i18n.ts.removed); // 无参数
}
</script>
```

| 用途 | 写法 |
|---|---|
| 简单字符串 | `i18n.ts.save` |
| 嵌套 | `i18n.ts._settings.general` |
| 带参数 (1 个) | `i18n.tsx.unfollowConfirm({ name })` |
| 带参数 (多个) | `i18n.tsx.monthAndDay({ month, day })` |
| Vue 模板内 | `{{ i18n.ts.save }}` / `{{ i18n.tsx.unfollowConfirm({ name }) }}` |

## 实现模式

### 嵌入 HTML 标签

常见模式是在 ja-JP.yml 的值中包含 `<b>` / `<br>` / `<strong>`，显示时通过 v-html 或 `<Mfm>` 渲染。

```yaml
# locales/ja-JP.yml
poweredByMisskeyDescription: "{name}は、オープンソースのプラットフォーム<b>Misskey</b>のサーバーのひとつです。"

# locales/ja-JP.yml (换行 + br)
driveAboutTip: "ドライブでは、過去に...<br>\nノートに添付する際に再利用したり...<br>\n<b>ファイルを削除すると...</b><br>\n..."
```

引用方：
```vue
<div v-html="i18n.tsx.poweredByMisskeyDescription({ name: 'Misskey' })" />
```

注意：

- 含 HTML 的键值**必须用双引号**包裹 (避免 YAML 解析失败)
- 务必确认通过 `v-html` 渲染不存在 XSS 风险。参数中直接传入用户输入可能造成事故。只使用安全的静态字符串或另行转义过的值

### 响应式引用 + 动态切换键

这是需要随时间变化等条件切换翻译键时的惯用写法。用 `computed` 包裹，通过方括号语法动态选择翻译键。

出处：[packages/frontend/src/components/MkPoll.vue](../../../../../packages/frontend/src/components/MkPoll.vue) 的 `_poll` 动态键

```ts
const timer = computed(() => i18n.tsx._poll[
  remaining.value >= 86400 ? 'remainingDays' :
  remaining.value >= 3600 ? 'remainingHours' :
  remaining.value >= 60  ? 'remainingMinutes' : 'remainingSeconds'
]({
  s: Math.floor(remaining.value % 60),
  m: Math.floor(remaining.value / 60) % 60,
  h: Math.floor(remaining.value / 3600) % 24,
  d: Math.floor(remaining.value / 86400),
}));
```

对应的 yml (每个键实际使用的占位符可以不同)：

```yaml
_poll:
  remainingDays: "終了まであと{d}日{h}時間"      # {d} {h}
  remainingHours: "終了まであと{h}時間{m}分"     # {h} {m}
  remainingMinutes: "終了まであと{m}分{s}秒"     # {m} {s}
  remainingSeconds: "終了まであと{s}秒"          # {s}
```

要点：

- 各键使用的占位符**可以不同**
- **调用方在一个参数对象中传入所有候选键所需参数的 superset**。各键的内部实现只从收到的对象中提取自身所需参数

### 不能用作标识符的键名 (方括号语法)

键名以数字开头或为保留字时，不能通过点语法访问，应使用方括号语法。

出处：[packages/frontend/src/components/MkSignin.totp.vue](../../../../../packages/frontend/src/components/MkSignin.totp.vue)

```vue
<div :class="$style.totpDescription">{{ i18n.ts['2fa'] }}</div>
```

新增键时，**遵守 lowerCamelCase 就不需要这样处理**。

### 嵌套 + 参数组合

```vue
{{ i18n.tsx._uploader.maxFileSizeIsX({ x: maxSize + 'MB' }) }}
{{ i18n.tsx._auth.shareAccess({ name: appName }) }}
```

### 在 `tsx` 参数中嵌入 `ts`

可以将其他已翻译字符串作为参数传入。

出处：[packages/frontend/src/components/MkSignupDialog.rules.vue](../../../../../packages/frontend/src/components/MkSignupDialog.rules.vue)

```ts
i18n.tsx.iHaveReadXCarefullyAndAgree({ x: i18n.ts.serverRules })
```

### 用三元运算符切换 ts / tsx

根据是否有参数分别显示。

```vue
{{ name ? i18n.tsx._auth.shareAccess({ name }) : i18n.ts._auth.shareAccessAsk }}
```

## Crowdin 安全措施 (重命名 / 恢复现有键)

ja-JP.yml 以外的 locales/*.yml 都是 **Crowdin 的自动分发目标**。手动编辑或在 source 侧随意操作，会导致其他语言的翻译资产丢失。

### 同步机制

[crowdin.yml](../../../../../crowdin.yml):
```yaml
files:
  - source: /locales/ja-JP.yml
    translation: /locales/%locale%.yml
    update_option: update_as_unapproved
```

- `ja-JP.yml` = **source**。它是唯一的翻译源
- `en-US.yml` / `fr-FR.yml` 等所有 `ja-JP.yml` 以外的 locale = **translation**。Crowdin 通过自动 PR 更新
- 已翻译键的 **source 字符串变化时**，`update_as_unapproved` 设置会使翻译回到 "unapproved" 状态 (= 重新请求审查)
- **键名本身变化时**，Crowdin 会将其视为另一个键，旧键翻译变成孤立项 → 同步时被删除

依据：[locales/README.md](../../../../../locales/README.md) "DO NOT edit locale files except `ja-JP.yml`."

### 需要重命名现有键时 (3 个阶段)

在一个 PR 中直接执行“删除旧键 → 新增键”，会丢失所有语言的旧键翻译。请按以下方式拆分。

#### Step 1: 新增键 (PR A)

保留旧键，在 ja-JP.yml 中新增键 (语义相同的日文)。

```yaml
# 旧键 (仍保留)
_settings:
  theme: "テーマ"
# 新键 (新增)
  appearance: "外観"
```

引用处也迁移到新键 (grep 整个 frontend + 替换)。

#### Step 2: 合并 → 等待 Crowdin 翻译

Crowdin 的自动 PR 会为其他语言添加 `appearance` 并填入翻译。由于 `update_option: update_as_unapproved`，首次处于 unapproved 状态。在项目管理员 approve 前不会进入生产环境 (回退显示日文)。

通常需要几天到几周。着急时可联系 Crowdin 项目管理员。

#### Step 3: 删除旧键 (PR B)

新键的翻译足够完整后，在另一个 PR 中从 ja-JP.yml 删除旧键 (`theme`)。下次 Crowdin 同步也会从其他语言中删除。

### 已经直接重命名时

```bash
# 务必通过 git diff 确认是否修改了其他语言 yml (无输出即 OK)
git diff --name-only develop -- 'locales/*.yml' | grep -v '^locales/ja-JP\.yml$'
```

不要对 diff 正文使用 `grep -v 'ja-JP.yml'`，因为即使只修改 ja-JP.yml，新增行 (`+`) 也会被保留，输出必然非空。**只对文件名使用 grep**。

- **若修改了其他语言 yml，立即 revert**：
  ```bash
  git restore --source=develop -- locales/en-US.yml locales/<lang>.yml
  ```

- 如果只在 ja-JP.yml 中删除旧键 + 新增键，请拆分 PR，或重新按上述 3 个阶段组织。**合并前还来得及**

### 已经修改了 ja-JP.yml 以外的文件时

```bash
# 最安全的恢复：还原为 develop 中的内容
git restore --source=develop -- locales/en-US.yml
# 或者只将特定 path 移出暂存区，同时还原工作树中的内容
git checkout HEAD -- locales/zh-CN.yml
```

创建 PR 前可以反复重做。**合并后会破坏与 Crowdin 的一致性，需要手动恢复**，因此在 PR review 阶段务必确认 `locales/*.yml` (ja-JP 以外) 的 diff 为零。

## 故障排查

本节列出 i18n 常见失败及处理方法，并按错误字符串整理，以便通过 grep 找到。

### 类型错误：`Property '<key>' does not exist on type 'Locale'`

**症状**：
```
packages/frontend/src/components/MkXxx.vue
> i18n.ts.newKey
  Property 'newKey' does not exist on type 'Locale'.
```

**原因**：ja-JP.yml 已添加键，但 `packages/i18n` 的类型生成结果 (`autogen/locale.ts`) 未重新生成。

**处理**：

- 如果 `pnpm dev` 正在运行，`packages/i18n` 的 watch (`nodemon ... tsx ./build.ts --watch`) 会自动重新生成；保存 yml 后重新运行 typecheck
- 若只需手动生成一次：`pnpm --filter i18n generate` (实际命令是 `tsx scripts/generateLocaleInterface.ts`)
- 检测方式：`pnpm --filter frontend lint`

实现依据：[packages/i18n/scripts/generateLocaleInterface.ts](../../../../../packages/i18n/scripts/generateLocaleInterface.ts) (提取参数的正则表达式 `/\{(\w+)\}/g`)。

### 类型错误：混淆 ts/tsx

**症状 A** (使用 tsx 调用无参数键)：
```
i18n.tsx.save({...})
> Property 'save' does not exist on type 'Tsx<Locale>'.
```

**症状 B** (使用 ts 引用带参数键，将函数化的值直接使用)：
```vue
{{ i18n.ts.unfollowConfirm }}
<!-- 界面会显示 "{name}のフォローを解除しますか？"，其中 {name} 未替换 -->
```

**原因**：`Tsx<T>` 类型 ([packages/frontend-shared/js/i18n.ts](../../../../../packages/frontend-shared/js/i18n.ts)) 只将包含 `ParameterizedString<P>` 的键作为函数公开。

**处理**：是否有参数由 yml 的 `{...}` 语法决定。

| yml 的值 | ts | tsx |
|---|---|---|
| `"保存"` | `i18n.ts.save` ✅ | (键不存在) ❌ |
| `"{name}のフォローを解除しますか？"` | `i18n.ts.unfollowConfirm` → 保持 `{name}` 未替换的字符串 ❌ | `i18n.tsx.unfollowConfirm({ name })` ✅ |

### 运行时警告：`Unexpected locale key: <key>`

**症状**：出现在开发模式的控制台中。

**原因**：dev mode 的 Proxy 检测到访问了 ja-JP.yml 中不存在的键 ([packages/frontend-shared/js/i18n.ts](../../../../../packages/frontend-shared/js/i18n.ts) 的 dev Proxy)。

**处理**：在 ja-JP.yml 中添加对应键，或修正引用方的拼写错误。

### 运行时警告：`Missing locale parameters: <param> at <key>`

**症状**：dev mode 控制台。

**原因**：

- yml 中为 `{name}`，调用方却使用 `{ user: ... }` 等**不同的键名**
- 或者参数对象中不包含值

实现依据：[packages/frontend-shared/js/i18n.ts](../../../../../packages/frontend-shared/js/i18n.ts) (`Object.hasOwn(arg, expressions[i])` 检查)。

**处理**：让 yml 与调用方的参数名一致。yml 键名修改后，通过 grep 统一调用方 (整个 frontend)。

### YAML 解析失败

**症状**：运行 `pnpm --filter i18n generate` 时出现 `YAMLException: ...`，或 `pnpm dev` 的 watch 日志中出现错误。

**原因**：值包含 YAML 特殊字符 (`<` `>` `:` `'` `&` `*` `|` `>` `#`)，却**没有加引号**。

**处理**：用 `"..."` (双引号) 包裹整个值。

```yaml
# OK: 包含 HTML 标签
poweredByMisskeyDescription: "{name}は、...プラットフォーム<b>Misskey</b>のサーバーのひとつです。"

# OK: 包含冒号、单引号、方括号的 URL 说明
objectStorageBaseUrlDesc: "参照に使用するURL。CDNやProxyを使用している場合はそのURL、S3: 'https://<bucket>.s3.amazonaws.com'、GCS等: 'https://storage.googleapis.com/<bucket>'。"

# OK: 以字面量嵌入换行
driveAboutTip: "ドライブでは、過去にアップロードしたファイルの...<br>\nノートに添付する際に..."
```

也可以使用 YAML 的 block scalar (`|` / `>`)，但混用 HTML 标签 + 占位符时，**双引号 + `\n` 转义**更稳定。

### 键名冲突：意外覆盖 `_lang_`

**症状**：将各语言文件开头的 `_lang_` (例如 ja-JP 为 `"日本語"`) 用于其他用途，导致被覆盖。

**原因**：`_lang_` 保留用于**语言本身的名称** ([packages/i18n/src/autogen/locale.ts](../../../../../packages/i18n/src/autogen/locale.ts) 的首个键)。

**处理**：新键使用其他名称。

### 修改 frontend diff 后没有变化

**症状**：修改了 ja-JP.yml，但界面未反映。

**原因**：

- 未启动 `pnpm dev`，只运行了 `pnpm --filter frontend watch`，因此 `packages/i18n` 的 watch 未运行
- 或者提供给 frontend 的生成文件 (`built/_frontend_dist_/locales/*.json`) 被浏览器缓存

**处理**：启动仓库根目录的 `pnpm dev` (会启动全部 frontend + backend + i18n watch)。仍未反映时，清除浏览器缓存，或手动运行 `pnpm --filter i18n build`。

## 限制与补充

### 不支持 ICU MessageFormat

[packages/i18n/scripts/generateLocaleInterface.ts](../../../../../packages/i18n/scripts/generateLocaleInterface.ts) 的正则表达式为 `/\{(\w+)\}/g`，因此仅接受 **`{paramName}` 形式的简单替换**。

```yaml
# NG: ICU plural — 只会作为字符串直接显示在界面上
items: "{count, plural, one {1個} other {{count}個}}"

# NG: ICU select
gender: "{gender, select, male {彼} female {彼女} other {その人}}"
```

替代策略：

#### 1. 按数量拆分键

```yaml
# OK
withNFiles: "{n}個のファイル"
withOneFile: "1個のファイル"
```

```ts
const text = files.length === 1
  ? i18n.ts.withOneFile
  : i18n.tsx.withNFiles({ n: files.length });
```

#### 2. 切换模式 (动态键)

时间变化等连续分支采用 MkPoll 模式 ([上述“响应式引用”](#响应式引用--动态切换键))。

### 保留键 `_lang_`

它位于各 yml 文件的**顶层开头**，值为该语言自身的名称。

```yaml
# locales/ja-JP.yml (顶层开头)
_lang_: "日本語"
```

UI 的语言切换下拉菜单等会引用它。**不要用于新键**。

### Storybook 中的行为

Storybook 环境使用不同的 bundler，因此不会直接使用生产环境的 i18n 包。构建时，[packages/frontend/.storybook/preload-locale.ts](../../../../../packages/frontend/.storybook/preload-locale.ts) 会**只将 ja-JP locale 导出为 JSON，并生成同目录的 `locale.ts`**。

也就是说，在 Storybook 中：

- **只能看到 ja-JP 字符串** (无法验证其他语言)
- 刚在 ja-JP.yml 中添加键就启动 Storybook，如果 `preload-locale.ts` 尚未执行，就不会反映。重启 Storybook，或 build 一次 `packages/i18n`
- stories 中的调用方式不变：`i18n.tsx._dialog.charactersBelow({ current: 0, min: 2 })`

### backend 原则上不直接引用 i18n

i18n 仅用于 frontend (以及部分 SSR 错误页)。原则上不存在从 `packages/backend` 中 `import { i18n }` 的模式，API 错误文案通过另一条路径处理 (`ApiError` 未经过 i18n 的消息 + frontend 翻译)。

### 换行处理

双引号值中的 `\n` 会变成实际换行。block scalar (`|`) 也可使用，但混用 HTML 标签或占位符时不便处理。惯用写法是双引号 + `\n`。

Vue 显示时还需设置 `white-space: pre-wrap` 等样式。
