# packages-private

`packages-private` 存放 CI 等场景使用的工具等内容。此目录下的内容不会成为**生产环境 `/packages`**的依赖。

## 包列表

| 包 | 用途 |
| --- | --- |
| [`diagnostics-shared`](./diagnostics-shared) | 测量类包共用的统计、格式化和 V8 heap snapshot 分析工具 |
| [`diagnostics-backend`](./diagnostics-backend) | 比较 base/head 后端内存占用，并生成用于 PR 评论的 Markdown |
| [`diagnostics-frontend`](./diagnostics-frontend) | 比较 base/head 在浏览器中启动前端时的指标，以及生成的 chunk 信息等 |
| [`changelog-checker`](./changelog-checker) | 检查 `CHANGELOG.md` 中的新增内容 |

## 从 GitHub Actions 调用

工作流本身不包含逻辑，只调用各包的 npm script。
CLI 接收的路径均相对于调用方的当前目录解析，
因此工作流应使用 `$GITHUB_WORKSPACE` / `$RUNNER_TEMP` 传入绝对路径。

```yaml
- name: Generate report
  working-directory: head
  run: >-
    pnpm --filter diagnostics-frontend run render-md
    "$GITHUB_WORKSPACE/base" "$GITHUB_WORKSPACE/head"
    "$REPORT_DIR/base-bundle-stats.json" "$REPORT_DIR/head-bundle-stats.json"
    "$REPORT_DIR/base-browser.json" "$REPORT_DIR/head-browser.json"
    "$REPORT_DIR/report.md"
```

比较 base/head 的测量中，**使用 head 检出目录中的测试工具测量两边**
（为了让结果只反映构建产物的差异，而非测量代码的差异）。
