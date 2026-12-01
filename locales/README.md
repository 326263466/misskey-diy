# 语言文件

上游 Misskey 以日语为翻译源。本分支的 [Crowdin 配置](../crowdin.yml) 以 `zh-CN.yml` 为翻译源，主站首次访问默认使用简体中文。

仓库对手动编辑 locale YAML 的限制见 [AGENTS.md](../AGENTS.md)。本分支需要补充或调整简中文案时，可在 [简中文案覆盖](../packages/i18n/src/zh-cn.ts) 中维护。生成类型与运行时都会读取这些文案。各语言缺词时的查找顺序见 [i18n 说明](../packages/i18n/README.md)。

常规源文案可直接维护 `zh-CN.yml`。其他 YAML 是 Crowdin 分发目标，只有用户明确要求多语言调整时才直接编辑；保留键名、占位符和富文本标记，修改后构建并验证全部语言。按钮说明具体操作，提示说明必要的结果，已清楚的名称保持简短。
