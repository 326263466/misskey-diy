# 站点访问

本项目参考 Discourse 的 `login_required`，使用一个 `loginRequired` 开关控制全站访问，默认值为 `false`，即公开访问。站点内容使用同一访问规则，不按本地或远端来源区分。

注册与阅读权限独立。`disableRegistration = true` 表示关闭自由注册、改用邀请码注册，注册入口仍可使用。注册表单在确认密码之后显示必填的邀请码输入框，不再重复显示邀请码提示条；公开访问不等于开放注册。

## 默认值与迁移

| 原配置 | 新配置 |
| --- | --- |
| 新站点 | `loginRequired = false` |
| `ugcVisibilityForVisitor = none` | `loginRequired = true` |
| `ugcVisibilityForVisitor = all` 或 `local` | `loginRequired = false` |

旧 `local` 的游客来源限制不再保留，迁移后可以浏览各入口允许公开展示的内容。旧 `none` 则升级为后端统一要求登录。

## 前后端行为

后台以“开放游客浏览”开关控制此设置，开启对应 `loginRequired = false`。公开模式下，游客可以阅读公开内容；互动仍按原规则要求登录，不存在的页面返回 HTTP 404。关闭后，先判断访客权限，再匹配社区页面。首页、时间线、深链接甚至不存在的地址都在原 URL 显示同一入口，不重定向、不透露页面是否存在，也没有独立的 `/welcome` 路由。关于、用户协议、隐私政策以及账号恢复、邮件验证和应用授权保留必要入口。这些说明页不开放内容 API。

关闭浏览时，访客入口的浏览器标题为“社区入口 - 站名”，Logo 仅展示站点标识，不提供跳转。普通访问不自动弹窗；访客点击登录或注册后，使用与公开模式相同的弹窗，也能在其中找回密码。认证成功后按当前地址正常加载页面，刷新的标签页也使用当前页面的标题。

站内认证链接直接打开弹窗并保留当前页面地址。分享认证入口使用 `/?auth=signin`、`/?auth=signup` 或 `/?auth=forgot-password`；读取后移除一次性参数，避免刷新时再次弹出。密码重置邮件使用 `/reset-password/:token`。注册表单的协议与隐私链接在新标签页打开，以保留填写内容。

管理员可在品牌设置中填写背景图 URL 或从网盘选图；留空或加载失败时使用站点自带的默认风景图。两种图片均不模糊，使用相同的排版。入口不加载内容轮播、时间线、统计或联邦列表。

关于本站、用户协议和隐私政策从菜单、页脚、注册表单及文档正文进入时均在浏览器新标签页打开。联系方式使用 `/about#contact`，社区规则使用 `/terms-of-service#community-guidelines`；协议与隐私页显示版本和更新日期。

原欢迎页轮播及其 `welcome/timeline` 预览接口已删除。关闭游客浏览时，欢迎入口不提供帖子或文章摘录。

| 入口 | 开启 `loginRequired` 后 |
| --- | --- |
| 内容 API | 默认要求有效身份，匿名请求返回 `401 LOGIN_REQUIRED`。 |
| 网页 HTML | 只返回基础页面和站点启动配置，不输出文章、帖子等内容的标题、正文、预取数据或 JSON-LD。 |
| RSS、Atom、JSON Feed、嵌入页、URL 预览 | 要求有效账号的 Bearer 令牌。 |
| 实时连接 | 拒绝匿名连接；开启限制后，已有匿名连接停止接收内容并关闭。 |
| ActivityPub 内容 GET / HEAD | 同样要求登录身份；仅带 HTTP Signature 不能绕过门禁。 |

Misskey 的普通网页请求没有登录 Cookie，令牌由前端保存。因此，需要登录时，即使用户已经登录，首次 HTML 也只返回基础页面，再由前端携带令牌加载内容。没有令牌的订阅工具和外站嵌入页无法读取内容。

站点启动、登录、注册、账号恢复、应用授权和静态资源保留必要入口，并继续执行各自原有校验。API 豁免集合见 `packages/backend/src/server/api/ApiCallService.ts` 的 `anonymousSiteEndpoints`。整站门禁不改变各接口原有的对象权限、作者可见性和拉黑处理。

需要登录时，内容响应、基础页面和权限拒绝响应使用 `Cache-Control: private, no-store`，网页禁止索引，`robots.txt` 禁止全站抓取。公开模式下的 404 不缓存，以便关闭浏览后刷新同一地址就能显示访客入口。切换设置不会清除浏览器、CDN、搜索引擎或远端已保存的历史副本。

## Discourse 参考与边界

本地 Discourse 的 `config/site_settings.yml` 将 `login_required` 默认设为 `false`；`app/controllers/application_controller.rb` 集中处理登录限制，列表、RSS 和嵌入内容受服务端控制。`config/initializers/004-message_bus.rb` 同样拒绝登录受限站点的匿名实时请求。本项目据此统一控制网页、API 和实时内容的访问。

Discourse 的文件读取在 `app/controllers/uploads_controller.rb` 中采用独立规则。此次没有修改 Misskey 的文件服务、媒体代理、对象存储或历史附件地址，不能将站点登录限制理解为所有附件已私有化。

ActivityPub inbox、独立公钥入口、站点发现和协议元数据保留原流程，联邦发送链也不变。访问开关不会撤回已发送的内容，也不增加其他媒体或联邦权限设置。
