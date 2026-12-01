# 站点 Logo

默认 Logo 的唯一设计源是 `packages/backend/assets/logo.svg`。页面中的站点图标与启动画面使用同一个 SVG，不分别维护设计。

资源文件采用全小写、连字符分词的命名方式，按用途命名；存在多个固定尺寸时，在文件名中标注宽高。

| 文件（相对 `packages/backend/assets/`） | 用途 |
| --- | --- |
| `logo.svg` | 主 Logo，唯一设计源 |
| `favicon.ico`、`favicon.png` | 浏览器图标；PNG 也用于邮件抬头 |
| `apple-touch-icon.png` | Apple 主屏幕图标 |
| `icons/icon-192x192.png`、`icons/icon-512x512.png` | 安装应用图标 |
| `brand-assets.json` | 品牌资源 URL 清单 |

图形由蓝色和青色的两个相向对话角组成，中间留白表达交流空间。采用两条实色矢量路径，不依赖文字、渐变或细线，便于在浏览器标签、小图标及深浅背景上识别。

修改 SVG 后运行：

```sh
node scripts/generate-brand-assets.mjs
```

该命令生成上表中的浏览器图标和安装应用图标。`pnpm build-assets` 和完整构建也会执行生成。启动页直接使用 Logo，无需另存图片。

同时生成的 `packages/backend/assets/brand-assets.json` 为每个默认资源记录带内容哈希的 URL。前端共享品牌入口和后端 HTML / 安装清单共用这份文件；Logo 改动即更换缓存地址，不依赖发布版本号，也无需手动修改页面里的版本参数。`pnpm build-pre` 在编译前生成资源与清单，保证前后端编译使用同一版本。直接编辑 SVG 后先运行上述命令，再编译或重启开发服务；将生成清单和派生图片随 SVG 一起纳入变更。

欢迎页和导航通过 `packages/frontend/src/utility/instance-branding.ts` 获取站点图像。浏览器标签图标与启动页由 `packages/backend/src/server/web/branding.ts` 解析同一默认资源。标签标题由页面名称与站点名称组成。

主站与嵌入页面的默认图标解析共用 `packages/frontend-shared/js/instance-branding.ts`。邮件抬头使用同一清单中的 PNG，以兼容不显示 SVG 的邮件客户端；仍优先使用后台指定的字标或站点图标。远程实例标识、用户头像、角色徽章、第三方应用和游戏 Logo 保留各自语义，不替换为本站图标。

后台配置的站点 Logo URL 优先于默认 SVG，页面与启动画面沿用同一配置。字标和指定尺寸的应用图标是可选的专用配置；设置全局 Logo 后，未配置专用图标的位置也沿用它，不混入默认品牌图标。Apple 图标按专用应用图标、全局 Logo、默认 PNG 的顺序选择；自定义图片保留原格式，需要平台专用 PNG 时可单独配置。已经安装到设备上的应用图标由浏览器或操作系统缓存，更新时机由设备决定。
