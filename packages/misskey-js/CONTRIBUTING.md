# Contribution guide
**[✨ English version available](/docs/CONTRIBUTING.en.md)**

感谢你关注本项目！
本文汇总了为本项目贡献时所需的信息。

## 开始实现前
要添加功能或修复缺陷时，请先通过 Issue 等请人审查设计和方针（没有则请创建）。缺少这一步，即使完成实现，PR 也很可能无法合并。

开始实现时，请将对应 Issue 分配给自己（如果无法自行分配，请其他成员代为分配给你）。
明确表示由自己实现，可以避免工作冲突。

## Issues
创建 Issue 前，请确认：
- 创建新的 Issue 前，请先搜索是否已有内容相同的 Issue，避免重复。
- 不要用 Issue 提问。
	- Issue 仅用于需求、建议和问题报告。
	- 提问请使用 [GitHub Discussions](https://github.com/misskey-dev/misskey/discussions) 或 [Discord](https://discord.gg/Wp8gVStHW3)。

## 创建 PR
创建 PR 前，请确认：
- 如果可以，请在标题前添加如下能表示 PR 类型的关键词。
  - fix / refactor / feat / enhance / perf / chore 等
  - 同时请确认 PR 的粒度适当。避免在一个 PR 中包含多种变更或关注点。
- 若此 PR 解决某个 Issue，请在正文中包含对该 Issue 的引用。
- 在 [`CHANGELOG.md`](/CHANGELOG.md) 中记录变更；重构等不影响用户的变更可以省略。
- 检查是否需要新增或更新文档。
- 添加功能或修复缺陷时，尽可能补充测试。
- 提前确认测试和 Lint 通过。
  - 可分别通过 `npm run test`、`npm run lint` 执行
- 运行 `npm run api` 更新 API 报告；如有差异，将其提交。
  - API 报告的详情见[这里](#api-extractor)

感谢配合🤗

## Tools
### eslint
本项目使用 [eslint](https://eslint.org/) 检查和格式化代码。
CI 也会自动检查，不符合规则时会报错。

### Jest
本项目使用 [Jest](https://jestjs.io/) 作为测试框架。
测试放在[`/test` 目录](/test)中。

CI 会对每次提交和 PR 自动运行测试。
本地测试请运行 `npm run test`。

### tsd
本项目使用 [tsd](https://github.com/SamVerschueren/tsd) 测试类型。
Jest 测试无法检查“类型是否符合预期”。使用 tsd 可以确保类型符合预期。
tsd 的类型测试放在[`/test-d` 目录](/test-d)中。

CI 会对每次提交和 PR 自动运行类型测试。
本地测试请运行 `npm run test`。

### API Extractor
本项目采用 [API Extractor](https://api-extractor.com/)。API Extractor 负责生成 API 报告。
API 报告可以说是 API 的快照，包含本库对外公开（export）的各种函数和类型定义。执行 `npm run api` 命令后，会在[`/etc` 目录](/etc)中生成当时的报告。

对 export 的 API 作出变更后，生成的报告自然也会变化。因此，例如比较 develop 分支与 PR 分支的报告，可以检测意外的破坏性变更，并确认破坏性变更的影响。
此外，每次提交和每个 PR 运行的 CI 都会重新生成 API 报告，并检查它与现有报告是否有差异。存在差异时会报错。

创建 PR 时，请执行 `npm run api` 命令生成 API 报告，如有差异请提交。
提交报告既能表明破坏性变更是有意的，也能如上所述通过报告差异方便地审查影响范围。

### Codecov
本项目使用 [Codecov](https://about.codecov.io/) 统计覆盖率，即代码被测试覆盖的程度。

CI 会自动统计，无需手动操作。结果见[覆盖率页面](https://codecov.io/gh/misskey-dev/misskey.js)。

此外，每个 PR 分支的覆盖率也会自动计算，Codecov 的 bot 会发表评论，报告包含与合并目标分支覆盖率的差异。由此可以确认合并该 PR 后覆盖率会增加或减少多少。

## 提交者须知
请阅读 [PR 章节](#创建-pr)。
也请关注下述审查要点。

## 审查者须知
- 除了指出需要修改的地方，也请积极评价做得好的部分。
	- 这有助于鼓励贡献者。

### 审查要点
- 安全
	- 合并此 PR 是否会引入漏洞？
- 性能
	- 合并此 PR 会不会导致意外的性能下降？
	- 是否有更高效的做法？
- 测试
	- 测试是否确保了预期行为？
	- 是否存在遗漏？
	- 是否检查了异常路径？
