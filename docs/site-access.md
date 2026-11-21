# 站点访问

本项目参考 Discourse 的 `login_required`，使用一个 `loginRequired` 开关控制全站访问，默认值为 `false`，即公开访问。站点内容使用同一访问规则，不按本地或远端来源区分。

注册与阅读权限独立。本次保留原有 `disableRegistration` 设置、默认值、邀请码和注册流程；公开访问不等于开放注册。

## 默认值与迁移

| 原配置 | 新配置 |
| --- | --- |
| 新站点 | `loginRequired = false` |
| `ugcVisibilityForVisitor = none` | `loginRequired = true` |
| `ugcVisibilityForVisitor = all` 或 `local` | `loginRequired = false` |

旧 `local` 的游客来源限制不再保留，迁移后可以浏览各入口允许公开展示的内容。旧 `none` 则升级为后端统一要求登录。

## 前后端行为

公开模式下，游客可以进入主界面并阅读公开内容；发帖、评论等互动继续按原规则要求登录。需要登录时，前端显示登录入口，后端在返回内容前验证身份。

| 入口 | 开启 `loginRequired` 后 |
| --- | --- |
| 内容 API | 默认要求有效身份，匿名请求返回 `401 LOGIN_REQUIRED`。 |
| 网页 HTML | 只返回基础页面和站点启动配置，不输出文章、帖子等内容的标题、正文、预取数据或 JSON-LD。 |
| RSS、Atom、JSON Feed、嵌入页、URL 预览 | 要求有效账号的 Bearer 令牌。 |
| 实时连接 | 拒绝匿名连接；开启限制后，已有匿名连接停止接收内容并关闭。 |
| ActivityPub 内容 GET / HEAD | 同样要求登录身份；仅带 HTTP Signature 不能绕过门禁。 |

Misskey 的普通网页请求没有登录 Cookie，令牌由前端保存。因此，需要登录时，即使用户已经登录，首次 HTML 也只返回基础页面，再由前端携带令牌加载内容。没有令牌的订阅工具和外站嵌入页无法读取内容。

站点启动、登录、注册、账号恢复、应用授权和静态资源保留必要入口，并继续执行各自原有校验。API 豁免集合见 `packages/backend/src/server/api/ApiCallService.ts` 的 `anonymousSiteEndpoints`。整站门禁不改变各接口原有的对象权限、作者可见性和拉黑处理。

需要登录时，内容响应、基础页面和拒绝响应使用 `Cache-Control: private, no-store`，网页禁止索引，`robots.txt` 禁止全站抓取。切换设置不会清除浏览器、CDN、搜索引擎或远端已保存的历史副本。

## Discourse 参考与边界

本地 Discourse 的 `config/site_settings.yml` 将 `login_required` 默认设为 `false`；`app/controllers/application_controller.rb` 集中处理登录限制，列表、RSS 和嵌入内容受服务端控制。`config/initializers/004-message_bus.rb` 同样拒绝登录受限站点的匿名实时请求。本项目据此统一控制网页、API 和实时内容的访问。

Discourse 的文件读取在 `app/controllers/uploads_controller.rb` 中采用独立规则。此次没有修改 Misskey 的文件服务、媒体代理、对象存储或历史附件地址，不能将站点登录限制理解为所有附件已私有化。

ActivityPub inbox、独立公钥入口、站点发现和协议元数据保留原流程，联邦发送链也不变。访问开关不会撤回已发送的内容，也不增加其他媒体或联邦权限设置。
