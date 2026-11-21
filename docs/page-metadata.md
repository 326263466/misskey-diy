# 页面标题与 SEO

前端通过 Vue 3 的 `@unhead/vue` 管理文档标题。项目使用自有 Nirax 路由，保留已有的 `definePage` 接口，不引入第二个路由器。

- `packages/i18n/src/page-titles.ts` 集中声明路由默认标题，前端与服务端共同使用。详情页加载期间继承所属栏目名称。
- `packages/i18n/src/const.ts` 的 `formatPageTitle` 是唯一拼接规则：`页面标题 - 站点名`；标题与站点名相同时只显示一次，空标题回退到站点名。
- `packages/frontend/src/page.ts` 接入 `useHead` 和统一 `titleTemplate`。现有 `definePage` 只提供页面信息；动态详情页继续提供内容名称，不拼接站点名，不写 `document.title`。
- 当前主路由继承父页面的元数据，子页面提供标题时优先使用子页面标题。Unhead 负责优先级、响应式更新、KeepAlive 激活/停用及卸载清理；浮窗使用自己的元数据接收器。
- 后端 `ClientServerService` 使用同一份默认标题表，已有内容模板继续输出内容标题。客户端加载期间保留首屏标题，避免先退回站点名再恢复。

新增路由时检查默认标题表是否包含该页面或所属栏目。`route-title-coverage.test.ts` 会检查可路由页面的默认名称；`route-document-title.test.ts` 覆盖切页、异步加载、缓存返回、嵌套页面和浮窗。

标题管理只是 SEO 的一部分。现有后端已输出部分 description、Open Graph 和 robots 标签。后续完善公开内容的 SEO 时，应让 title、description、canonical、robots 与内容一起出现在服务端 HTML，并按内容可见性决定索引策略；再补充 sitemap、结构化数据和抓取验证。客户端可继续通过 Unhead 的 `useSeoMeta` / `useHead` 同步这些信息。无需为标题改造整站 SSR，也不能仅安装 head 库就宣称完成 SEO。

参考：[Nuxt 官方 SEO 与元数据](https://nuxt.com/docs/4.x/getting-started/seo-meta)、[Unhead Vue 安装与 SSR](https://unhead.unjs.io/docs/vue/head/guides/get-started/installation)、[Vue SSR 指南](https://vuejs.org/guide/scaling-up/ssr.html)、[Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)、[Google 标题链接建议](https://developers.google.com/search/docs/appearance/title-link)。
