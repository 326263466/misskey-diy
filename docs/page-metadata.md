# 页面标题与 SEO

前端通过 Vue 3 的 `@unhead/vue` 管理文档标题。项目使用自有 Nirax 路由，保留已有的 `definePage` 接口，不引入第二个路由器。

- `packages/i18n/src/page-titles.ts` 集中声明路由标题，前端与服务端共同使用“首页”“时间线”等简短名称。没有独立标题的帖子使用“帖子详情”；文章使用文章标题，频道使用频道名，用户主页通过共用格式化函数生成“某某的主页”，不添加“详情页”等后缀。
- `packages/i18n/src/const.ts` 的 `formatPageTitle` 是唯一拼接规则：`页面标题 - 站点名`；标题与站点名相同时只显示一次，空标题回退到站点名。
- `packages/frontend/src/page.ts` 接入 `useHead` 和统一 `titleTemplate`。静态名称以路由标题表为准；动态详情通过 `definePage` 的 `documentTitle` 提供内容名称，未获取时为 `null`，不使用界面中的加载占位文案替换浏览器标题。
- 当前主路由继承父页面的元数据，子页面提供标题时优先使用子页面标题。网盘这类由父组件加载名称的容器通过 `definePage` 的 `titleForChildren` 选项提供子路由标题。Unhead 负责优先级、响应式更新、KeepAlive 激活/停用及卸载清理；浮窗使用自己的元数据接收器。
- 后端 `ClientServerService` 使用同一份默认标题表，已有内容模板继续输出内容标题。关闭游客浏览时，匿名首屏使用“社区入口”，本地已登录账号的首屏脚本使用当前路由的默认标题。这里仅包含静态路由名称，不为匿名请求查询或输出受限内容的标题。
- 服务端在 `title[data-page-title]` 提供未拼接站名的名称，前端在初始路由中接续使用，避免在路由挂载和数据请求期间切换到栏目名。所有内容模板共用这条交接路径，不再为文章维护单独的标题上下文。离开初始路由后停止使用首屏名称；内容尚无可用名称时只显示站点名。
- 动态内容名称来自最新接口数据，作者修改标题后会更新浏览器标题。公开内容 HTML 使用 `Cache-Control: public, no-cache`，每次使用前重新校验，避免短时缓存把旧标题带回刷新后的首屏；受限内容保持原有的私有缓存策略。

新增路由时检查默认标题表是否包含该页面或所属栏目。`packages/frontend/test/unit/page-metadata.test.ts` 验证首次标题替换、切页与返回、活动页面更新、独立浮窗和访客入口；后端 `test/e2e/fetch-resource.ts` 检查首页与时间线的首屏标题。真实 404 使用独立标题，访客门禁不能复用 404 的元数据。

Vue Router 提供路由 `meta` 和导航钩子，不会替应用自动拼接站名。Next.js 使用页面 `metadata.title` 配合布局的 `title.template`。VitePress 的首屏构建与客户端切换调用同一个 `createTitle`，Vben Admin 则从当前 `route.meta.title` 生成标题。这些方案共同把页面名称与全局格式分开，而不是在多个页面重复拼接完整标题。

实现参考：[Vue Router 路由元信息](https://router.vuejs.org/guide/advanced/meta.html)、[Next.js Metadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata#title)、[VitePress 共享标题函数](https://github.com/vuejs/vitepress/blob/40b2e090772ac11eac358d25ec92ee435fc2adbd/src/shared/shared.ts#L211)、[Vben Admin 路由标题](https://github.com/vbenjs/vue-vben-admin/blob/1b46346fd1fad2aeabae9d379341471821eb753f/apps/web-antd/src/bootstrap.ts#L63)。

标题管理只是 SEO 的一部分。现有后端已输出部分 description、Open Graph 和 robots 标签。后续完善公开内容的 SEO 时，应让 title、description、canonical、robots 与内容一起出现在服务端 HTML，并按内容可见性决定索引策略；再补充 sitemap、结构化数据和抓取验证。客户端可继续通过 Unhead 的 `useSeoMeta` / `useHead` 同步这些信息。无需为标题改造整站 SSR，也不能仅安装 head 库就宣称完成 SEO。

参考：[Nuxt 官方 SEO 与元数据](https://nuxt.com/docs/4.x/getting-started/seo-meta)、[Unhead Vue 安装与 SSR](https://unhead.unjs.io/docs/vue/head/guides/get-started/installation)、[Vue SSR 指南](https://vuejs.org/guide/scaling-up/ssr.html)、[Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)、[Google 标题链接建议](https://developers.google.com/search/docs/appearance/title-link)。
