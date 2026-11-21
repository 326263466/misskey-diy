## misskey-js 类型生成模块

根据后端生成的 OpenAPI 格式 api.json，生成 misskey-js 所需的类型别名。
本模块不打包进 misskey-js；生成产物复制到 misskey-js 的 src 目录后使用。

## 使用方法

首先获取 Misskey 后端的 api.json。可以从任意 Misskey 实例的 /api-doc 下载，
也可以在 backend 模块中运行 `pnpm generate-api-json`。

获取 api.json 后，将其放到本说明所在目录。

然后执行：

```shell
pnpm generate
```

执行上述命令后，会在 `./built` 目录下生成 ts 文件。
