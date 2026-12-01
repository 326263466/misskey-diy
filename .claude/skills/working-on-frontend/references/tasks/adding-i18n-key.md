# 新增 / 修改 i18n 文案

本分支简体中文优先。`crowdin.yml` 以 `locales/zh-CN.yml` 为翻译源，类型生成和运行时还会合并 `packages/i18n/src/zh-cn.ts`；不沿用上游以日文为源的流程。

## 选择修改位置

- 常规源文案或新键：`locales/zh-CN.yml`；分支简中文案覆盖可维护于 `packages/i18n/src/zh-cn.ts`。
- 分支补充翻译：`packages/i18n/src/index.ts` 的翻译层。
- 其他 `locales/*.yml`：Crowdin 分发目标，只有用户明确要求多语言调整时才直接编辑。已有覆盖层应同步，避免运行时覆盖修改后的 YAML。

优先复用已有键，不直接将现有键删除并改名。保留占位符、链接、富文本标记以及功能含义；用户未要求修改的合适译文保留。详情见 [i18n 用法与 Crowdin 安全措施](../knowledge/i18n-usage.md)。

## 文案风格

简中按钮说清动作和对象，例如“退出账号”“保存修改”“确认选择”。提示先说明要做什么，再说明必要的结果、撤销条件或下一步。其他语言遵循本地表达习惯；已经自然的 “Cancel”“Save” 等标签可保留，不逐字套用简中文案的长度。名称和术语不必扩写；避免用多余的“确定要”“是否真的”拉长句子，也不要省略操作带来的重要影响。

## 添加键

在相关章节中添加 lowerCamelCase 键，保持现有层级和语义分组。包含 `:`、HTML、引号或其他 YAML 特殊字符的值用双引号包裹。

```yaml
_dialog:
  confirmSelection: "确认选择"
  deleteFile: "删除文件"
  deleteFileDescription: "文件会从网盘删除，使用它的内容可能无法再显示它。此操作无法撤销。"
```

参数只支持 `{name}` 形式的简单替换，不支持 ICU MessageFormat。

## 生成和引用

```bash
pnpm --filter i18n generate
pnpm --filter i18n build
```

`generate` 根据简中文案源生成 `packages/i18n/src/autogen/locale.ts`；`build` 更新运行时语言包和类型。运行 `pnpm dev` 时，i18n watch 会检测源文案变更。

```ts
import { i18n } from '@/i18n.js';

i18n.ts._dialog.confirmSelection; // 无参数
i18n.tsx.driveFileDeleteConfirm({ name: file.name }); // 有参数
```

面向用户的 Vue / TS 文案通过 `i18n.ts` / `i18n.tsx` 引用，不在组件中拼接语言特定的句子。

## 验证

```bash
pnpm --filter i18n typecheck
pnpm --filter i18n verify
pnpm --filter frontend typecheck
node scripts/check-shipping.mjs
```

用户已明确要求修改翻译 YAML 时，交付检查加 `--allow-translation-edits`。检查会继续验证 YAML、键和占位符，不绕过数据校验。ESLint 从修改文件所属 package root 执行，详见 [shipping-misskey-change](../../../shipping-misskey-change/SKILL.md)。

## 参考

- [语言文件说明](../../../../../locales/README.md)
- [Crowdin 配置](../../../../../crowdin.yml)
- [i18n 构建与回退](../../../../../packages/i18n/README.md)
- [类型生成器](../../../../../packages/i18n/scripts/generateLocaleInterface.ts)
- [frontend i18n 入口](../../../../../packages/frontend/src/i18n.ts)
