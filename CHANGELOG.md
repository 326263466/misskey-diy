## 2026.12.0（开发版）

- 图片编辑新增暗角、辉光，改善集中线的抗锯齿效果。图片查看器支持点空白或双指收拢关闭，并尊重减少动画设置。
- 修复网盘移动文件或切换目录后的残留选择、默认敏感标记的上传预览、跨域媒体代理下水印图片无法显示的问题。
- 修复列表头像导致重复跳转、定时发布后弹窗未关闭、分页失败后反复重试，以及深色模式确认弹窗重复出现的问题。
- 优化实时事件分发、远程用户信息刷新和内存使用。修复关注者可见帖子的更新、数据库读写分离、跨年生日排序、中继域名大小写和远端登录可见性同步问题。
- Redis 客户端升级到 ioredis 6，默认仍使用 RESP2。使用 RESP3 时，需在对应 Redis 配置中指定 `protocol: 3`。

## 2026.11.1

- 新增可选的链接预览自动展开，改善图片和视频查看手势，更新依赖和翻译。
- 修复列表回复设置和通知成员变更不及时、重置登录令牌后的退出流程、AiScript UI 资源释放，以及若干安全问题。
- 修复取消远端关注不同步、IPv6 HTTP 代理连接、管理 CLI 启动和强制重置用户头像或横幅后未及时更新的问题。

## 2026.11.0

### Note
- 新增了在生产环境正确启动 Misskey 的脚本。使用此脚本可以避免多余进程常驻，减少 70MB～140MB 内存占用。
  - 可通过 `node ./scripts/start.mjs` 启动 Misskey，行为与 `pnpm start` 相同。
  - 可通过 `node ./scripts/start.mjs --migrate` 先执行迁移再启动 Misskey，行为与 `pnpm migrateandstart` 相同。
	- 原有启动方式（`pnpm start` 或 `pnpm migrateandstart`）仍可使用，但无法获得上述内存节省效果。
	- 使用官方 Docker Image 或随附 Dockerfile 时，会自动使用新启动脚本，无需额外操作，启动时的内存占用会相应减少。

### General
- Enhance: 改善 Mastodon 等非 Misskey 软件所发引用帖子的显示。
- Fix: 修复构建 Dev Container 时 `pnpm build` 失败的问题。

### Client
- Enhance: 启用“在时间线顶部显示发布表单（频道）”时，也在 Deck 的频道列顶部显示发布表单。
- Fix: 修复设置搜索不显示隐私设置项的问题。
- Fix: 修复 Deck 中帖子图标随横向滚动移动的问题。
- Fix: 修复打开不存在或无访问权限的聊天时不显示错误的问题。
- Fix: 修复 Deck 的摘录列切换目标摘录时，显示有时未正确更新的问题。
- Fix: 修复 Unicode 表情与自定义表情同名时，自定义表情不出现在自动补全建议中的问题。
- Fix: 修复删除 AiScript 相关小组件时未释放部分资源的问题。
- Fix: 修复点击聊天推送通知后打开与自己聊天的问题 (#18118)。
- Fix: 修复管理界面的自定义表情管理中，已修改或存在错误的行没有着色的问题。
- Fix: 邮件服务器设置有未保存修改时，禁止点击发送测试。

### Server
- Enhance: 减少内存占用。
- Fix: 任务队列并发数配置无效时，在启动阶段安全停止。
- Fix: 修复天线实时更新时，已投票的投票显示为未投票的问题。
- Fix: 修复在帖子和通知等场景获取用户信息时查询不必要数据的问题。
- Fix: 修复推送通知订阅有时未正确取消的问题。
- Fix: 修复用户 identicon 的方块之间出现细小缝隙的问题。
- Fix: 修复关闭“在 TL 中包含对其他人的回复”后，本地时间线有时仍包含这些回复的问题。


## 2026.10.1

### Note

**本次发布修改了 Misskey 的运行要求和 Sentry 配置方式等。升级前务必检查当前环境。**

- Sentry SDK 已升级至 v11，使用 Sentry 的服务器可能需要修改配置。
  - Sentry v11 移除了 `sendDefaultPii`，改为通过 `dataCollection` 分别指定采集项目。
  	- **配置了 `sentryForBackend.options.sendDefaultPii` / `sentryForFrontend.options.sendDefaultPii` 的服务器需要调整。** 此选项现已忽略，存在该配置时会在启动时警告。要保持相同采集范围，请改为 `dataCollection: {}`。
  	- 未配置时无需调整。Sentry v11 在未指定 `dataCollection` 时会采集全部信息，但 Misskey 使用较窄的默认范围，避免意外发送用户信息（不发送用户信息、Cookie、URL 查询参数、HTTP 请求体和 DB 查询值，并排除可识别中继来源的标头）。
  	- 需要修改采集范围时，请显式设置 `dataCollection`。它会完全替换 Misskey 默认值，因此 `dataCollection: {}` 会恢复 Sentry 原本的默认行为，即全部采集。
  - `sentryForBackend.options.profilesSampleRate` 已在 v11 移除，配置后会被忽略。仍通过 `sentryForBackend.enableNodeProfiling` 启用性能分析。
  - 详情参阅 https://docs.sentry.io/platforms/javascript/migration/v10-to-v11/ 。
- 配合 Node.js 安全更新，最低运行版本提高至 22.23.4 / 24.22.1 / 26.12.1。
  - Docker Image 已更新为 Node.js 26.12.1-trixie。

### General
- Feat: 允许为公告设置自动归档时间。
- Feat: 可将注册时间尚未达到指定期限的账号发来的关注自动转为关注申请。
- Enhance: 更新依赖。
- Fix: 禁止将敏感图片用作头像或横幅。
- Fix: 安全修复。

### Client
- Feat: 可在 Deck 中添加摘录列。
- Enhance: 允许移除头像和横幅图片。	

### Server
- Enhance: 先规范化帖子中的 URL，再判断禁用词。
- Fix: 修复可以使用本地限定表情回应远程帖子转发的问题。
- Fix: 修复服务器简介使用 HTML 时，链接预览说明中显示 HTML 标签的问题。
- Fix: 邀请加入聊天室时检查拉黑状态。


## 2026.10.0

### General
- Enhance: 更新翻译。

### Client
- Fix: 修复初始设置对话框部分显示错乱的问题。  
  (Cherry-picked from https://github.com/Zel9278/misskey-juice/commit/25d65914f629936f33d7e41a1369eda1f6c4cd1d, https://github.com/Zel9278/misskey-juice/commit/6ff1ce752c4494f4889ec23ca5419645e3db98e0)
- Fix: 修复用户“概览”页面下拉刷新后内容不更新的问题。  
  (Cherry-picked from https://github.com/shiroha-a/misskey-ts/commit/c946a42dbb71234dd9d9bbc14474853f0709431c)

### Server
- Fix: 修复 HTTP Signatures 的 `(request-target)` 不包含查询字符串的问题。
- Fix: 修复反复从摘录中删除同一帖子后，帖子的被收录次数变为负数的问题。
- Fix: 修复附件分发行为。
- Fix: 安全修复。


## 2026.9.1

### General
- Enhance: 更新翻译。
- Fix: 安全修复。

### Client
- Enhance: 将 Scratchpad 已有的异步错误处理应用到 Play 和小组件。
- Fix: 修复 MFM 有时无法正确绘制自定义表情的问题。

### Server
- Fix: 修复对未缓存远程文件发送 Range 请求时 `Content-Length` 设置不正确，导致视频无法开始播放的问题。
- Fix: 修复图表记录达到保留上限后，后续记录持续失败的问题。
- Fix: 远程帖子删除功能记住上次停止的位置，从该位置继续处理。


## 2026.9.0

### Note
- 无论是否拥有相关角色策略，现在只有具备管理员权限的用户能批量导入自定义表情。
- 不再支持通过 GET 获取 `notes/reactions`。

### General
- Enhance: 翻译帖子时也翻译 CW。
- Enhance: 更新依赖。
- Enhance: 更新翻译。

### Client
- Enhance: 图片查看器新增适合放大像素画的模式，可在打开查看器后的详细菜单中启用。
- Enhance: 在媒体列表中解除模糊的媒体，打开图片查看器时保持解除状态。
- Enhance: 将音频播放器整合到图片和视频查看器。
- Enhance: 提高性能。
- Fix: 修复显示图片时有时未绘制 Blurhash 的问题。
- Fix: 修复移动端部分文字无法选择的问题。
- Fix: 修复“优先显示可用回应”不生效的问题。
- Fix: 修复控制面板按邮箱搜索用户但未找到时，错误对话框重复显示 2 次的问题。
- Fix: 修复向列表添加或移除用户后，成员数未更新的问题。
- Fix: 修复将通知提示位置设为左侧后，通知仍从右侧进入的问题。
- Fix: 修复通知提示动画行为不稳定的问题。

### Server
- Feat: 支持 `.well-known/change-password`，重定向到 `/settings/security`。
- Enhance: 通过访问令牌使用 API 时，可撤销当前使用的令牌。
  - 向 `i/revoke-token` 端点发送请求，即可撤销当前使用的访问令牌。
- Fix: 修复再次屏蔽已屏蔽的讨论串时出现服务器错误的问题。
- Fix: 修复使用旧版 Misskey 创建的账号有时无法联邦分发帖子的问题。
- Fix: 修复部分 WebSocket 频道未正确清理的问题。
- Fix: 安全修复。


## 2026.7.0

### Note

**本次发布修改了 Misskey 的多项运行要求。升级前务必检查当前环境。**

- 敏感媒体判断（NSFW 检测）从内置 nsfwjs 推理改为通过 HTTP 调用外部服务 [sensitive-detector](https://github.com/misskey-dev/sensitive-detector)。
	- 因此从主体移除了 `nsfwjs` / `@tensorflow/tfjs` / `@tensorflow/tfjs-node` 及随附 NSFW 判断模型，降低了原生 ML 软件栈的安装要求。
	- **使用敏感媒体检测的服务器需要调整。** 请单独部署 [sensitive-detector](https://github.com/misskey-dev/sensitive-detector) 服务，并在控制面板“内容管理 > 敏感媒体检测”中配置服务 URL。未配置时不会检测，所有媒体均视为非敏感。
	- 图片规范化、视频帧提取、阈值判断和结果汇总仍由主体处理，外部服务只负责规范化图片的推理。
- 支持 Node.js v24、v26。**Node.js v22 也可运行，但计划在后续版本结束 v22 支持**，请考虑更新 Node.js。
  - 配合 Node.js 安全更新，最低运行版本提高至 22.22.2 / 24.17.0 / 26.4.0。
  - Docker Image 已更新为 Node.js 26.4.0-trixie。
- 由于后端图片处理库 sharp 的系统要求发生变化，**不支持 SSE4.2 指令集的 x86_64 CPU 将无法正常运行 Misskey**。如在虚拟机部署 Misskey 或使用旧硬件，请在更新前检查环境。ARM64 等非 x86_64 环境不受此变更影响。
- 更新 YAML 解析器后，检查更加严格。启动时读取 config 可能出现语法错误。\
  例如，若 `allowPrivateNetworks` 按照截至 2026.6.0 的 `example.yml` 语法编写，需要提高数组右括号的缩进层级，或改写为列表。详情见 https://github.com/misskey-dev/misskey/pull/17701 。

### General
- Feat: 允许在控制面板解除双因素认证。
- Feat: 允许隐藏满足条件的 URL 预览缩略图。  
  (Based on https://github.com/MisskeyIO/misskey/pull/214)
- Enhance: 更新依赖。

### Client
- 移除了 2025.4.0 以前设置数据的迁移逻辑。
	- 从 2025.4.0 直接升级到 2026.6.0 或更高版本时，设置不会迁移。需要迁移时，请先升级到 2026.5.1。
- Enhance: 重做图片查看器并整合视频播放器。
  - 改善操作体验。
  - 加强查看器与 Misskey 各功能的整合。
  - 提高性能。
  - Enhance: 支持通过鼠标滚轮缩放。
  - Fix: 修复窄屏下视频难以播放的问题。
  - Fix: 修复部分图片敏感时，在查看器中切换图片会直接显示敏感图片的问题。
  - Fix: 修复部分图片在查看器中未正确显示的问题。
- Enhance: 支持文件上传前预览。
- Enhance: 标签页位于后台时，暂停不必要的定期更新。
- Enhance: 更新翻译。
- Fix: 修复“在新标签页打开图片”失效的问题。
- Fix: 修复设备类型固定为手机但屏幕较宽时，左上角图标不显示的问题。
- Fix: 修复聊天中按 Enter 确认 IME 转换时，有时误发消息的问题。
- Fix: 修复对自己的提及着色时，判断区分大小写的问题。
- Fix: 修复部分事件监听器未正确解除的问题，改善内存占用。
- Fix: 修复未登录首页有时无法滚动的问题。
- Fix: 修复创建指定可见帖子时，正文包含带主机名的本地用户提及，即使该用户已在收件人中，发布表单也未正确识别的问题。
- Fix: 修复图表绘制完成后未释放资源的问题。
- Fix: 修复通过网盘“从此文件创建帖子”、图库“在帖子中分享”或生日小组件创建帖子时，显示普通发布草稿的问题。
- Fix: 修复离开页面后 QR 码读取器未停止的问题。
- Fix: 修复帖子详情不显示已删除引用来源的问题。

### Server
- Feat: 重做日志基础设施。
  - API 内部错误日志增加结构化属性和规范化错误信息，并自动隐藏认证信息，同时保持原有显示格式。
  - 可配置日志全局默认输出级别及各领域的输出级别。
  - 后端日志支持以 1 行 JSON 格式输出。
  - 可将 Sentry Trace Context 关联到 JSON 日志。
  - HTTP Access log 可按 status class 输出，并支持开发时请求和响应正文及 Sentry Trace Context。
- Enhance: 可通过 `sentryForBackend.disabledIntegrations` 分别禁用 Sentry 后端自动插桩。
- Enhance: 将敏感媒体判断分离为外部服务 ([sensitive-detector](https://github.com/misskey-dev/sensitive-detector)) ，移除随附的 `nsfwjs` / `@tensorflow/tfjs(-node)` 及 NSFW 判断模型 (#16804)。
- Enhance: 支持 Node.js 22.22.2 及以上、24.17.0 及以上、26.4.0 及以上版本。
- Enhance: Docker Image 的 Node.js 更新至 26.4.0，Debian 更新至 trixie (v13)。
- Enhance: 内部缓存 URL 预览结果。
- Fix: 修复 `/stats` API 响应类型不正确的问题。
- Fix: 修复更新话题标签相关数据时的错误处理。
- Fix: 修复使用 Sentry 时 Misskey 发出的 SQL 查询不包含在 span 中的问题。
- Fix: 使用 Sentry 时，不再默认为外发请求添加 `sentry-trace` / `baggage` 请求头。
- Fix: 修复关注者可见帖子的回复可以设为首页发布的问题。
- Fix: 修复文件上传 API 完成处理后有时未删除临时文件的问题。
- Fix: 修复初始设置创建的账号之外，其他账号无法使用账号创建 API 的问题。
- Fix: 再次关注已关注频道时返回 ALREADY_FOLLOWING 错误。
- Fix: 安全修复。

## 2026.6.0

### General
- Feat: 可在任务队列管理页面暂停或恢复队列。
- Feat: 可从天线时间线删除单条帖子。
- Feat: 帖子搜索支持按发布时间范围筛选 (#16035)。
- Fix: 修复从控制面板重置 root 用户密码时，错误未通知的问题。

### Client
- Enhance: 用户页文件标签支持保留滚动位置。
- Enhance: 网盘页面支持保留滚动位置。
- Enhance: 可从表情菜单直接将表情加入表情面板。
- Fix: 修复在窗口打开 URL 预览播放器时，加载完成前显示 `Invalid URL` 的问题。
- Fix: 修复部分成就未正确显示的问题。
- Fix: 修复签发访问令牌时，对话框标题误为“确认码”的问题。
- Fix: 修复部分 UI 元素颜色未正确显示的问题。  
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1243)
- Fix: 修复通过“D”键切换深色模式时绕过 syncDeviceDarkMode 检查的问题。
- Fix: 修复 Passkey 注册完成时未使用认证对话框输入值的问题。
- Fix: 修复提及建议中的头像显示随图片尺寸变化而错乱的问题。
- Fix: 修复重置帖子草稿时，未上传文件仍保留为待添加附件的问题。
- Fix: 修复图片上传时，边框说明文字有时未正确添加的问题。

### Server
- Enhance: 提高远程帖子清理任务跳过处理的性能。
- Enhance: 提高远程帖子清理任务查询待删除对象的性能。
- Enhance: ActivityPub 图片附件包含 width/height。
- Enhance: URL 预览的默认 User Agent 包含 Misskey 服务器 URL。
- Fix: 修复 backend 打包未将 `@tensorflow/tfjs-node` 包含在 external 中，导致启动时 `@mapbox/node-pre-gyp` 的 `find()` 误识别 backend 的 package.json，持续报出 `is not node-pre-gyp ready` 错误的问题。
- Fix: 修复 MemoryKVCache 缓存 GC 中已更新的缓存有时不过期的问题。
- Fix: 修复 PerUserDriveChart 更新系统所有文件（userId 为 null）时因违反 `"group"` 非 NULL 约束而崩溃的问题 (#17498)。
- Fix: 修复敏感媒体自动检测相关依赖和文件解析失败的问题。
- Fix: 修复用指定可见帖子引用关注者可见帖子时，引用帖子的可见性意外改变的问题。
- Fix: 修复接收缺少 `actor` 的无效 Inbox 活动后，分发任务因 `TypeError` 崩溃的问题；现在接收时验证并返回 400，不加入任务队列。
- Fix: Startup and shutdown failures (port-in-use, socket permission denied, plugin timeouts, leaked WebSocket connections) are now reported through the misskey logger instead of an UnhandledPromiseRejectionWarning stack trace
- Fix: 修复远程帖子的提及数量限制依据服务器成功解析的用户数判断的问题。
- Fix: 安全修复。

## 2026.5.4

### General
- 安全修复。

### Client
- Fix: 修复有时构建失败的问题。


## 2026.5.3

### General
- Fix: 修复在 Docker 中启动失败的问题。


## 2026.5.2

### Note
- config 新增 `threadPoolSize` 选项。
  - 默认值为 `1`，每个 worker 创建指定数量的线程。
  - 线程池用于卸载 CPU 密集型任务，不要随意设置过大数值。

### General
- Enhance: 支持处理和显示 Unicode 17.0 表情。
  - Fluent Emoji 或设备原生表情可能尚未支持最新表情，导致显示不正确。无法显示时，请将表情显示方式改为 Twemoji。
- Enhance: 可查看已启用发布通知的用户列表。
- 更新依赖。

### Client
- Enhance: 预览主题时，无需刷新即可恢复原主题。
- Enhance: 更新 Fluent Emoji，支持相当于 Unicode 15+ 的表情。
- Fix: 修复主题编辑器只应用第一次修改的问题。
- Fix: 修复预览主题与已有主题 ID 相同时无法预览的问题。
- Fix: 改善主题安装错误的显示。
- Fix: 修复列表编辑页面添加用户时，用户选择对话框的搜索结果不显示自己的账号的问题。
- Fix: 修复从 Deck 列打开的天线或列表编辑窗口，在“弹出”“在新标签页显示”“复制链接”时生成错误链接的问题。
- Fix: 修复频道创建角色策略的值未显示在页头的问题。

### Server
- Enhance: 卸载 RSA 签名处理。


## 2026.5.1

### General
- Enhance: 可通过角色策略控制是否允许创建频道。
- Fix: 修复 `.devcontainer/compose.yml` 中 volume 的挂载路径。

### Client
- Enhance: 改善帖子详情中的可见性显示。  
  (Cherry-picked from https://github.com/kokonect-link/cherrypick/commit/ecc75563f4e428b66adccc379bf317b5b21ed8e6)
- Fix: 修复角色设置中分配或取消分配角色后，无需刷新即可反映到页面。

### Server
- Fix: 修复 ID 生成算法使用 ULID 时通知延迟约 10 秒的问题。
- Fix: 修复关注者可见的帖子未发送通知的问题。
- Fix: 修复 URL 预览不工作的问题。


## 2026.5.0

### General
- Enhance: 允许为头像装饰设置分类。

### Client
- Enhance: 指定频道转发时，可前往转发目标频道。
- Enhance: 测试版更新对话框中的更新信息链接改为 GitHub Releases 页面，确保可以正确查看。
- Fix: 修复部分页面内链接未正确工作的问题。
- Fix: 修复上传图片至网盘时忽略文件名修改的问题。
- Fix: 修复禁用联邦的服务器上部分设置项显示为空的问题。
- Fix: 修复音频和视频的播放速度菜单无法打开的问题。

### Server
- Enhance: 减少内存占用。
- Enhance: 加快启动。  
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1410)
- Enhance: 提高后端开发模式的稳定性。
- Enhance: 整理后端构建和测试依赖，swc/esbuild 改为 Rolldown，Jest 改为 Vitest。
- Fix: 改善文件系统处理中的路径处理。
- Fix: 修复无法访问 `/api-doc` 的问题。
- Fix: support `alsoKnownAs` from remote actors as either array or unwrapped singleton
- Fix: 修复收到本地不存在的远程账号删除请求时，先新建该用户再删除的行为。
- Fix: Inbox 因特定错误失败时，不再设为 Delayed。
- Fix: 修复 ID 生成算法使用 ULID 时 Misskey 无法正常运行的问题。
- Fix: 修复经中继接收的帖子显示为转发的问题。
- Fix: 调整 robots.txt 内容。
- Fix: 修复用户拥有多个管理员权限角色时，取得的用户 ID 重复的问题。  
  (Cherry-picked from https://github.com/lqvp/misskey-tempura/commit/17ed4108cec4b6bd2fd989db5a9091db91fa37a7)
- Fix: 修复被屏蔽服务器的 Inbox 任务持续堆积的问题。  
  (Cherry-picked from https://github.com/lqvp/misskey-tempura/commit/3f0f4bfe923f2b3a7837017b54841598f421c6ef)
- Fix: support activity with `actor` as an id string or embedded object in inbox processor and ActivityPub inbox service
- Fix: 修复 config 文件含 `meilisearch` 设置但使用其他搜索提供方时，无法从 UI 搜索远程帖子的问题。
- Fix: 修复帖子相关通知未考虑可见性的问题。  
  (Cherry-picked from https://github.com/lqvp/misskey-tempura/commit/cbce96c520a138b8bcd16890ff6f2952830fa166 originally presented in https://github.com/yojo-art/cherrypick/pull/743)

## 2026.3.2

### General
- 更新依赖。

### Client
- Enhance: 根据屏幕尺寸自动调整应用内窗口的初始大小。
- Fix: 修复表情面板为空时无法查看关于 Misskey 页面的问题。
- Fix: 修复点击窗口标题后有时未置于最前的问题。

### Server
- Fix: 修复自己对自己发布的关注者可见或指定可见帖子进行回应等操作时，不发送事件的问题。
- Fix: 签名 GET 请求不再签署 Accept 请求头，修复使用会规范化 Accept 的 CDN 或反向代理时行为异常的问题。
- Fix: 修复 WebSocket 连接中隐藏帖子的逻辑。
- Fix: 修复启用频道屏蔽后部分时间线和帖子列表变为空的问题。
- Fix: 修复首次加载时未加载全部必要前端资源的问题。


## 2026.3.1

### General
- 更新依赖。

### Server
- Fix: 安全修复。


## 2026.3.0

### Note
- `users/following` 的 `birthday` 属性已弃用，请改用 `users/get-following-users-by-birthday`。

### General
- Enhance: “即将生日的用户”小组件支持显示生日临近的用户。
  (Cherry-picked from https://github.com/MisskeyIO/misskey)
	- “今天生日的用户”已更名为“即将生日的用户”。
- Fix: 修复用户话题标签页重复加载用户的问题。
- 更新依赖。

### Client
- Enhance: 网盘文件列表支持自动加载更多。
- Enhance: 调整小组件显示设置时可同时查看预览。
- Enhance: 小组件设置项标签支持多语言。
- Enhance: 新增宽屏下横向排列媒体的选项。
- Enhance: 提高性能。
- Fix: 修复网盘清理器删除文件后页面未更新的问题 #16061。
- Fix: 修复未登录时显示登录提示对话框后，模糊未解除而导致无法操作的问题。
- Fix: 修复网盘按“注册日期（升序）”排序时不正确的问题。
- Fix: 改善高级 MFM 选择器的行为。
- Fix: 修复管理页面查看已归档公告时，仍提示活跃公告过多的问题。
- Fix: 修复文件标签打开敏感媒体时，未应用确认对话框设置的问题。
- Fix: 生日设为 2 月 29 日时，非闰年改按 3 月 1 日处理。
- Fix: 修复 `Mk:C:container` 的 `borderWidth` 未正确应用的问题。
- Fix: 修复 mCaptcha 未正确工作的问题。
- Fix: 修复未登录时不显示黑白棋对局的问题。
- Fix: 修复帖子详情未显示全部回应的问题。
- Fix: 修复视频嵌入播放器等部分窗口无法正常缩放和移动的问题。
- Fix: 修复图片效果。
  - 修复旋转填充、马赛克、模糊效果时发生变形的问题。
  - 修复马赛克方格随图片纵横比变成长方形的问题。
  - 调整马赛克颜色，使其更自然。
  - 修复模糊效果中出现不自然竖线的问题。
- Fix: 修复关注批准通知中的消息表情未显示的问题。
- Fix: 修复 HTTP 等没有 Secure Context 的环境下无法查看设置页面的问题。

### Server
- Enhance: OAuth Client Information Discovery 支持 IndieWeb Living Standard 11 July 2024 定义的 JSON 文档格式。
  - 通过 JSON 执行 Client Information Discovery 时，响应 `Content-Type` 必须为 `application/json`。
  - 继续支持原有实现，即 12 February 2022 版本的 HTML Microformat 格式。
- Enhance: 减少内存占用。
- Fix: 将 `/admin/get-user-ips` 端点访问权限改为仅管理员。

## 2025.12.2

### Note
针对 v2025.12.0 将 config 的 `trustProxy` 默认值改为 `false` 后，环境配置不正确会导致难以登录等情况，作出以下缓解措施。

**配置不正确仍可能造成上述故障或提高安全风险。务必检查当前 config，按需调整数值。**

- `trustProxy` 默认（config 中未设置值）信任回环地址和本地 IP 地址范围。
- 补充更详细的 `trustProxy` 配置说明。
- 允许禁用 Misskey 内部按 IP 地址的频率限制，适用于在反向代理或 CDN 等上层设置限流，或作为紧急临时缓解措施。

### General
- 更新依赖。

### Client
- Enhance: 新增 Deck UI 说明。
- Enhance: 新增避免浏览器清除设置的选项。
- Fix: 修复没有版本标注的 Play 无法正常运行的问题。
  未标注版本时按 v0.x 运行。要使用 v1.x，务必包含版本标注。
- Fix: 修复 Deck UI 菜单位于底部时不显示删除配置按钮的问题。
- Fix: 修复部分 Unicode 表情回应未显示为按钮的问题。

### Server
- Enhance: 可禁用 Misskey 内部按 IP 地址的频率限制。
  - 适用于通过反向代理、CDN 等其他层单独限流，或本地测试等用途。
  - 默认值为 `enableIpRateLimit: true`，即启用 Misskey 内部按 IP 地址的频率限制。
- Fix: 改善控制面板任务队列页面使用的部分 API 的响应速度。

## 2025.12.1

### Client
- Fix: 缓解特定条件下 Misskey 无法启动并显示空白页的问题。
- Fix: 修复首次加载等情况下语言设置可能不一致的问题。
- Fix: 修复已删除帖子的转发无法正确工作的问题。
- Fix: 修复频道所有者已删除时不显示频道页头菜单的问题。
- Fix: 网盘按注册日期之外的条件排序时，不按月份分组。
- Fix: 修复返回 `null` 的 note_view_intrruptor 插件不工作的问题。

### Server
- Fix: 修复任务队列中 Sentry 未启用的问题。


## 2025.12.0

### Note
- config 的 `trustProxy` 默认值改为 `false`。升级前请检查当前 config，并按需调整。

### Client
- Fix: 修复 stacking router view 连续返回后没有内容显示的问题。

### Server
- Enhance: 减少内存占用。
- Enhance: 提高发送 ActivityPub 活动的性能。
- Enhance: 更新依赖。
- Fix: 安全修复。

## 2025.11.1

### Client

- Enhance: 为回应接收设置添加说明 #15921。
- Fix: 修复页面内容有时溢出的问题。
- Fix: 修复底部导航栏项目较多时显示错乱的问题。
- Fix: 修复页头菜单的“新建频道”无法前往频道创建页的问题 #16816。
- Fix: 修复单选按钮显示空白选项的问题。
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1105)
- Fix: 修复部分场景下发布表单引导未正确显示的问题。
- Fix: 修复发布表单的重置按钮未重置注释的问题。
- Fix: 修复 Play 判断 AiScript 版本（v0.x、v1.x）不正确的问题。
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1129)
- Fix: 修复取消关注申请确认对话框文案不准确的问题。
- Fix: 修复首次加载时有时发生错误的问题。
- Fix: 修复收藏的摘录列表未正确显示的问题。
- Fix: 修复 AiScript Misskey 扩展 API 中各函数参数显式传入 `null` 时的处理。

### Server
- Enhance: 减少内存占用。
- Enhance: 更新依赖。
- Fix: 修复关键词屏蔽的字符数计算。
- Fix: 修复访问限制设为未登录不显示帖子时，频道实时更新仍显示帖子的问题。
- Fix: 支持 DeepL API 修改后的 API 密钥指定方式。
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1096)
	- 只需修改内部实现，Misskey 配置方式不变。
- Fix: 修复使用 DB 副本的环境中查询失败的问题。
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/1123)

## 2025.11.0

### General
- Feat: 实现频道静音功能 #10649
	- 可在频道概览页面右上角静音（与复制链接、分享、设置并列）
- Enhance: 现在支持 Node.js 24.10.0
- Enhance: Docker 中的 Node.js 已更新至 24.10.0
- 更新依赖

### Client
- Feat: 新增为图片添加包含元数据的边框的功能
- Enhance: 无需创建预设即可为图片添加水印
- Enhance: 更容易区分自己管理的频道
- Enhance: 在用户弹出卡片的头像上添加个人资料链接
- Enhance: 在用户弹出卡片中添加用户的帖子、关注和关注者页面链接
- Enhance: 更可靠地检查发送推送通知所需的权限
- Enhance: 添加发帖表单教程
- Enhance: “自动加载更多”可在大部分位置使用
- Enhance: 改善天线、列表设置页面与时间线之间的导航
	- 选择天线、列表一览页面中的项目时，现在进入时间线而非设置页面
	- 在天线、列表设置页面右上角添加前往时间线的按钮
- Fix: 修复彩纸效果不考虑动画设置、始终显示的问题
- Fix: 更清晰地显示导航栏实时模式切换按钮的状态
- Fix: 修复页面标题过长时溢出的问题
- Fix: 修复发帖表单头像未正确显示的问题 #16789
- FIx: 修复自定义表情符号(β)页面中的修改行未正确高亮的问题 #16626

### Server
- Enhance: Remote Notes Cleaning 在处理复杂度较高的帖子时不再中断，而是从下一个帖子继续
- Fix: 移除频道说明的最小字符数限制

## 2025.10.2

### Client
- Fix: 修复从应用内清理缓存后，在重新应用主题之前无法正确渲染的问题
- Fix: 修复无法为没有截止期限的投票投票的问题

## 2025.10.1

### General
- Enhance: 支持显示授予远程用户的角色徽章（需主动启用）
  出于性能原因，默认禁用。可在“控制面板 > 性能”中启用。
- 更新依赖

### Client
- Enhance: 可通过点击 Deck 主列的页头滚动到页面顶部/底部
- Enhance: 草稿/定时帖子列表移至发帖表单的账户菜单，保存草稿移至“...”菜单
- Fix: 修复自定义表情符号页面(beta)中 aliases 使用的分隔符不一致的问题 #15614
- Fix: 修复横幅图片宽度与显示区域不一致的问题
- Fix: 修复部分浏览器中横幅图片未在垂直方向居中显示的问题
- Fix: 修复导航栏设置中删除的项目无法立即重新添加的问题
- Fix: 改善角色策略禁用私信时 Deck 私信列的行为
- Fix: 修复图片遮罩的触控操作不稳定的问题
- Fix: 修正水印的各项行为
  - 修复旋转水印时发生变形的问题
  - 修复平铺水印时图片/文字上下左右翻转的问题
  - 旋转水印时可考虑超出画面的部分
- Fix: 修复投票结束后结果未正确显示的问题
- Fix: 修复深色模式同步有时不生效的问题
- Fix: 修复 iOS 中压缩视频时丢失音轨的问题

### Server
- Enhance: 管理员/版主可绕过文件上传限制
- Enhance: 提高安全性

## 2025.10.0

### NOTE
- 需要 pnpm 10.16.0
- 角色策略中“是否允许使用导入功能”的默认值已改为“否”，未修改默认值的服务器请按需调整设置。
- 角色策略中“允许上传的文件类型”的默认值新增了“text/*”，未修改默认值的服务器请按需调整设置。

### General
- Feat: 现在支持定时发帖
	- 默认可创建数量为 1。请按需在角色策略中设置。
- Enhance: 现在可为每个广告设置敏感标记
- Enhance: 更新依赖
- Enhance: 更新翻译

### Client
- Feat: 现在可显示和扫描账户的 QR 码
- Feat: 现在可压缩视频后上传
- Feat: （实验性）支持在浏览器中翻译帖子
- Enhance: 聊天功能的日语名称改回“私信”，同时不再是 beta 功能
- Enhance: 在图片编辑中添加遮罩效果（填充、模糊、马赛克）
- Enhance: 增强图片编辑中的集中线效果
- Enhance: 可在水印中添加账户的 QR 码
- Enhance: 支持拖放主题
- Enhance: 可将表情符号选择器的尺寸调得更大
- Enhance: 避免自定义表情符号过多时服务器表情符号一览页面冻结
- Enhance: 集中管理时间计算的基准值，提高性能
- Enhance: 可在“联系我们”页面获取并复制有助于调查 bug 等问题的信息（OS、浏览器版本等）
- Fix: 修复 iOS 设备处于深色模式时首次加载报错的问题
- Fix: 修复活动小组件的图表模式不工作的问题
- Fix: 修复安装 Unicode 表情符号附加词典后，某些 Unicode 表情符号无法在选择器中搜索的问题

### Server
- Enhance: 在配置文件中添加 FastifyOptions.trustProxy，以确保获取用户 IP

## 2025.9.0

### Client
- Enhance: AiScriptApp 小组件检测到语法错误时，现在在小组件内显示错误，而非打开对话框
- Enhance: 现在可通过 /flush 页面清理站点缓存
- Enhance: 增加添加到摘录/列表/天线/角色等菜单项目的显示数量
- Enhance: “清理缓存”按钮现在也能清除浏览器内部缓存
- Enhance: 按住 Ctrl 键（Command 键）点击链接时，在新标签页中打开
- Fix: 修复无法启用推送通知的问题
- Fix: 修复 RSS 跑马灯小组件未正常工作的问题
- Fix: 修复恢复配置后无法切换账户的问题
- Fix: 处理错误图片在水平方向被拉伸的问题

### Server
- Fix: 修复敏感媒体检测未应用于 webp 等图片的问题

## 2025.8.0

### Note
- 支持的 Node.js 最低版本现为 **22.15.0**

### General
- 删除帖子时，相关帖子不再同时删除
	- API 将出现以往不存在的情况，如“replyId 存在但 reply 为 null”或“renoteId 存在但 renote 为 null”
- 实现定期删除旧远程帖子的功能
	- 可在控制面板→性能→Remote Notes Cleaning 中启用
	- 可防止数据库不断膨胀
	- 在现有服务器启用此功能时，由于处理量较大，存储使用量可能暂时增加。
		- 如需抑制增长量，请将最大持续处理时间设为比默认值更短。
  - 若数据库大小没有变化，请确认 autovacuum 是否启用
- 服务器完成初始设置前，不再启用联合
- 日语中的可见性名称“直接”改为“指定”
  - 名称更符合实际行为，即使不熟悉该功能也更容易理解
  - Misskey 中相当于其他服务“私信”的功能是“聊天”（在过去版本的 Misskey 中，该功能名称也曾是“私信”而非“聊天”），但“直接帖子”这一功能名称导致用户误以为它是私信功能
    - 今后可能将“聊天”名称改回“私信”
- 更新 mfm.js
  - Enhance: 支持 Unicode 15.1 和 16.0 收录的表情符号
  - Enhance: 支持提及 acct 中包含 `.` 的用户
  - Fix: 修复 Unicode 表情符号旁的变体选择符（`U+FE0F`）被识别为表情符号的问题
- Enhance: 可通过角色策略限制用户搜索

### Client
- Feat: AiScript 已更新至 1.1.0
	- 需要支持 1.x 的插件
	- Play 可继续正常运行，但新创建的预设将使用 1.x
	- 重新启用之前版本中禁用的 note_view_interruptor
		- 处理函数必须是同步的
- Feat: 安全模式
	- 若插件、主题、自定义 CSS 导致客户端无法启动，可禁用这些设置后启动
	- 可通过以下方式启动安全模式
		- 连续按 `g` 键
		- 在 URL 后附加 `?safemode=true`
		- 从 PWA 快捷方式选择 Safemode 启动
- Feat: 可选择未登录时首页的样式
	- 控制面板→品牌设置→入口页面样式
- Feat: 可在底部显示页面标签栏
- Feat: （实验性）可在 iOS 上启用触觉反馈
- Feat: 可搜索控制面板
- Enhance: “自动加载更多”选项已启用，并提高了稳定性
- Enhance: 支持土耳其语 (tr-TR)
- Enhance: 不再加载不需要的翻译数据，提高性能
- Enhance: 图片效果的参数名称支持多语言
- Enhance: 可按 1 个月为单位自由指定隐藏帖子的相对时间范围
- Enhance: 改善邮箱验证页面的 UI
- Enhance: 扩大禁用头像随滚动跟随时的应用范围
- Enhance: 提高渲染性能
- Enhance: 更新依赖软件
- Fix: 修复发帖表单中文件上传取消或失败时的处理
- Fix: 修复部分设置搜索结果指向不存在路径的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/1171)
- Fix: 修复主题编辑器无法工作的问题
- Fix: 修复频道精选页面未显示帖子的问题
- Fix: 修复列名称未正确显示为列表/频道名称的问题
- Fix: 修复在 1 行中写多个提及时建议未正确显示的问题
- Fix: 部分修复满足提及条件时，仍在特定条件下（如包含 `-`）无法正确显示建议的问题
- Fix: 修复查看用户前后帖子的功能无法工作的问题
- Fix: 修复在查询对话框通过 ap/show 解析本地用户时跳转至 @username@null 的问题
- Fix: 修复添加头像装饰时装饰不显示的问题
- Fix: 修复触控操作时有时打开鼠标悬停用户预览的问题
- Fix: 修复受管理账户列表未正确显示的问题
- Fix: 修复在 lookup 页面指定远程 URL 时无法正常工作的问题

### Server
- Feat: 服务器管理命令
	- 可按 `pnpm cli foo` 的形式执行
	- 目前可使用以下命令
		- `reset-captcha` - 重置 CAPTCHA 设置
- Enhance: 提高帖子删除处理效率
- Enhance: 提高整体性能
- Enhance: 更新依赖软件
- Enhance: `clips/list` API 支持分页
- Fix: 修复 `notes/mentions` 有时未返回正确排序的问题
- Fix: 修复 SystemWebhook 设置中的 secret 无法留空的问题
- Fix: 修复已删除用户回应聊天消息时，`chat/history` 等接口报错的问题
- Fix: 从网盘删除 Page 的封面图片时，不再连同 Page 一起删除
- Fix: 修复时间线 API 在 withRenotes: false 时的响应


## 2025.7.0

### Note
- Node.js 最低版本由 20.10.0 提升至 20.18.1
  - 除非有特殊需要，请使用推荐的 Node.js 版本 v22

### General
- Feat: 帖子草稿功能
- Feat: 可在摘录中搜索帖子
- Feat: 可搜索 Play
- Feat: 在内容管理中，可列出附有指定网盘文件的聊天消息
- Enhance: 可通过角色控制水印功能

### Client
- Note: “自动加载更多”选项已禁用
- Feat: 可搜索管理日志
- Enhance: 开启设置自动备份后立即执行一次自动备份
- Enhance: 可在上传文件前设置说明文字
- Enhance: 上传文件时显示是否已标记为敏感
- Enhance: 改善在发帖表单粘贴/拖入文件时的 UX
- Enhance: 可反转分页（一览显示）的排序
- Enhance: 可指定分页（一览显示）的基准日期时间
- Enhance: 提高渲染性能
- Fix: 修复文件未上传至网盘默认上传文件夹的问题
- Fix: 修复卸载插件后保存的数据仍残留的问题
- Fix: 修复数小时后返回 Misskey 标签页时，一直播放标签页受限期间积累的更新动画的问题
- Fix: 修复未登录时精选帖子的图片未考虑是否有 CW 而直接显示的问题
- Fix: 修复范围选择和下拉列表在应禁用操作时未禁用的问题
- Fix: 修复启用 Pull to refresh 时无法水平滚动的问题

### Server
- Enhance: 支持指定 sinceId/untilId 的端点现在也支持 sinceDate/untilDate
- Enhance: 邮件发件人显示服务器名称（已设置服务器名称时）
- Fix: 正确计算任务队列的 Progress 值


## 2025.6.3

### Client
- Fix: 修复有时必须清理缓存才能使用客户端的问题

## 2025.6.2

### Client
- Fix: 修复有时必须清理缓存才能使用客户端的问题
- 更新翻译

## 2025.6.1

### Note
- AiScript Misskey 扩展 API（Misskey Web 插件）的 [note_view_interruptor](https://misskey-hub.net/ja/docs/for-developers/plugin/plugin-api-reference/#pluginregister_note_view_interruptorfn) 因故障目前暂时禁用。
- Misskey Web 发帖表单的预览切换移至“...”菜单

### Client
- Feat: 现在可为图片添加水印
- Feat: 现在可编辑图片（实验性）
- Enhance: 添加选项，允许在帖子的回应列表中优先显示可以使用的回应
- Enhance: 可将所有聊天消息标为已读（设置→其他）
- Enhance: 可在设备间同步已静音的表情符号
- Fix: 修复网盘文件选择不稳定的问题
- Fix: 修复控制面板文件栏等处布局错乱的问题
- Fix: 修复无法继续加载用户搜索结果的问题
- Fix: 修复触控操作时图表提示有时无法消失的问题
- Fix: 修复欢迎时间线未显示回应的问题
- Fix: 修复 Deck 时间线列收到新帖子时未播放声音的问题

### Server
- Feat: 添加将所有聊天消息标为已读的 API (chat/read-all)
- Fix: 修复账户删除有时无法正常进行的问题
- Fix: 修复 outbox 分页未正确工作的问题

### Misskey.js
- Fix: 修复 misskey-js 的 drive/file/create 无法上传文件的问题

## 2025.6.0

### Client
- Enhance: 增强组件异步加载时的处理
- Fix: 修复回应中的部分表情符号有时重复显示的问题
- Fix: 修复面向非使用者的用户生成内容可见性全部设为私密时无法登录的问题

### Server
- Fix: 面向非使用者的用户生成内容可见性全部设为私密时，仍允许 users/show

## 2025.5.1

### Note
- 配置文件中的以下项目现在通过控制面板设置
  - signToActivityPubGet
  - proxyRemoteFiles
  - disallowExternalApRedirect
    - 设置由“是否禁止”改为“是否允许”(allowExternalApRedirect)

### General
- Feat: 现在可在未登录访问服务器时隐藏服务器内的内容
  - 可帮助防止不易充分管理的不当远程内容等通过自己的服务器意外公开到互联网而引发问题
  - 可选择“全部公开（此前的行为）”“仅公开本地内容（=不公开服务器接收到的远程内容）”“全部不公开”
  - 默认值为“仅公开本地内容”
- Feat: 现在可通过角色设置允许上传的文件类型
	- 默认为**文本、JSON、图片、视频、音频文件**。不包含 zip 等其他类型，请按需调整设置。
	- 有时无法正确检测文件类型（尤其是文本格式）。此时文件类型会被视为 application/octet-stream。
		- 因此，如果要允许这些类型不明的文件，请将 application/octet-stream 加入设置。
- Feat: 预览目标发生重定向时，可设置是否获取重定向后的内容(#16043)
- Enhance: 减轻 UI 图标数据加载的负担

### Client
- Feat: 增强网盘 UI
  - 现在可批量移动多个文件
- Feat: 更新文件上传 UI
  - 可在上传前确认文件信息
	- 可选择压缩质量
	- 上传失败时可重试
	- 可在上传前裁剪图片
	- 文件大小检查现在以压缩后实际上传的大小为准
	- 可取消文件上传
- Feat: 实现服务器初始设置向导
  - 只需跟随简单的向导，即可应用适合服务器的设置
- Feat: 实现无需 Websocket 连接即可使用 Misskey 的 No Websocket 模式(beta)
  - 预计有助于提高服务器性能
	- 即使处于因某种原因无法建立 Websocket 连接的环境，也可方便地使用
  - 原有建立 Websocket 连接的模式重新定义为实时模式
	- 聊天等部分功能仍会建立 Websocket 连接，不受此设置影响
- Feat: 表情符号静音功能
  - 现在可将各个表情符号（Unicode 表情符号、自定义表情符号）静音，使其不可见
- Feat: 在移动设备上，可使用全屏页面展开折叠的 UI（实验性）
- Enhance: 开启设置同步时若有冲突，可合并数值
- Enhance: 减少内存使用量
- Enhance: 添加选项，允许禁用高质量图片占位以提高性能
- Enhance: 打开已受邀请但尚未加入的聊天室时，询问是否接受邀请
- Enhance: 现在显示被回复帖子是否附有投票
- Enhance: 改善帖子中服务器信息的设计和性能
  (Based on https://github.com/taiyme/misskey/pull/198, https://github.com/taiyme/misskey/pull/211, https://github.com/taiyme/misskey/pull/283)
- Enhance: 可在用户设置中禁用 URL 预览
- Enhance: 添加提示与技巧
- Enhance: 可重新显示提示与技巧
- Enhance: 添加可从 AiScript 显示 toast 的函数 `Mk:toast`
- Enhance: 语法高亮引擎改为基于 JavaScript 的引擎
  - 减少前端加载体积
	- 大部分语言可正常高亮，但部分语言可能因兼容性问题无法正常高亮。详情请参阅 https://shiki.style/references/engine-js-compat 。
- Fix: 修复向聊天发送视频文件后显示错乱、无法观看的问题
- Fix: 修复尝试将按账户区分且仍为初始值的设置同步到服务器时，未正确检测冲突的问题
- Fix: 修复“时钟”小组件(Clock)即使启用 Transparent 设置，背景仍不透明的问题
- Fix: 一段时间未操作时隐藏视频播放器控件
- Fix: 修复 Twitch clips 无法在播放器中播放的问题

### Server
- Enhance: 导出列表和关注时包含是否包括回复的信息
- Enhance: 聊天室最大成员数由 30 人调整为 50 人
- Enhance: 在帖子响应中添加表示是否附有投票的标记 `hasPoll`
- Enhance: 在聊天室响应中添加表示是否已受邀请的标记 `invitationExists`
- Enhance: 调整速率限制的计算方式 (#13997)
- Enhance: 调整外部网站 OGP 的缓存期限
- Fix: 修复聊天室被删除或退出聊天室时，未读状态有时持续残留的问题
- Fix: 修复无法导入排除用户的天线的问题
- Fix: 修复天线是否包含敏感频道帖子的设置信息未被导出的问题
- Fix: 修复引用已静音用户的帖子被 RN 时穿透静音的问题 #16009
- Fix: 联合模式为“无”时，生成的 HTML 中省略指向 activity json 的 link 标签
- Fix: 修复从控制面板创建邀请码时未记录创建者信息的问题
- Fix: 修复无法从控制面板的任务队列页面查看 Paused 任务列表的问题

## 2025.5.0

### Note
- Docker 中的 Node.js 已更新至 22.15.0

### Client
- Feat: 可使用鼠标中键拖动时间线以刷新
  - 也可从无障碍设置中关闭
- Enhance: 提高时间线性能
- Enhance: 可删除已备份的设置配置
- Fix: 修复部分浏览器中折叠菜单动画不工作的问题
- Fix: 修复对话框公告有时超出屏幕的问题
- Fix: 修复用户弹出卡片发生错误后加载指示器仍持续显示的问题

### Server
- Enhance: 已冻结用户的帖子不再显示在各种时间线中 `#15775`
- Enhance: 可根据联合服务器的软件和版本名称停止投递 `#15727`
- Enhance: 现在可在继续添加帖子的同时重建 2025.4.1 新增的索引。 `#15915`
  - 当环境变量 `MISSKEY_MIGRATION_CREATE_INDEX_CONCURRENTLY` 设为 `1` 时，巨大表中现有列的索引重建将使用 `CREATE INDEX CONCURRENTLY`。
  - 对多个服务器进程进行集群化的服务器，可在部分进程仍运行时启用此选项执行迁移，以减少停机时间。
  - 但启用此选项时，创建索引所需时间可能翻倍~3 倍以上。
  - 此外，大型实例可能创建索引失败，需要多次重试。
- Fix: 修复关注频道列表的部分结果不正确的问题 (#12175)
- Fix: 修复上传文件时文件名总是变为 untitled 的问题
- Fix: 修复文件上传有时失败的问题
  - 同时解决在发帖表单裁剪图片后，因 `Invalid Param.` 错误无法发帖的问题。
    - 如果已因该问题无法发帖，请从发帖表单右上角菜单中“重置”草稿数据。

## 2025.4.1

### General
- Feat: 实现替代 bull-board 的任务队列管理工具
- Feat: 可按角色设置允许上传的最大文件大小
	- 默认为 10MB
- Enhance: 为新的聊天消息发送推送通知
- Enhance: 隐藏已屏蔽服务器的用户和已知帖子
- Enhance: 更新依赖
- Enhance: 更新翻译
- Fix: 安全相关修复

### Client
- Feat: 添加聊天小组件
- Feat: 在 Deck 中添加聊天列
- Feat: 可显示标题栏
- Enhance: 通过 slug 输入 Unicode 表情符号时，可在输入如 `:ok:` 最后的 `:` 后转换为 Unicode 表情符号
- Enhance: 可在控制面板清空任务队列
- Enhance: 可通过主题更改页头颜色
- Enhance: 增强滑动切换标签的功能
- Enhance: 完善设计
- Fix: 修复退出登录时处理无法结束的问题
- Fix: 启用自动备份时，在退出登录前备份设置
- Fix: 修复打开文件夹时从菜单上传文件，仍上传到根文件夹的问题 #15836
- Fix: 修复时间线滚动位置的保存
- Fix: 修复显示某条帖子紧接着的帖子的功能按反序显示的问题 #15841
- Fix: 修复迁移账户时天线过滤器中的用户未更新的问题 #15843
- Fix: 修复时间线有时重复显示帖子的问题

### Server
- Enhance: 保留一定数量和一定期限内成功/失败的任务，方便事后调查问题
- Enhance: 已关注用户的帖子即使仅关注者可见，也可由天线检测
	(Cherry-picked from https://github.com/yojo-art/cherrypick/pull/568 and https://github.com/team-shahu/misskey/pull/38)
- Enhance: 加快按用户显示帖子的速度
- Fix: 修复系统账户名称未与服务器名称同步的问题
- Fix: 修复查询包含大写字母的用户 URL 时返回 404 错误的问题 #15813
- Fix: 配置只读副本时，涉及记录新增、更新、删除的查询在 master 节点执行( #10897 )
- Fix: 部分调整文件上传行为(#15895)

## 2025.4.0

### General
- Feat: 聊天（私信）功能重新设计后回归
  - 实现比原有 DM 功能更方便、更高效
  - 可限制接受聊天消息的对象
    - 可选择任何人 / 仅关注的用户 / 仅关注者 / 仅互相关注 / 不接受
    - 已主动发送过消息的对象可继续聊天，不受上述设置影响
  - 可通过角色控制是否开放聊天功能
  - 可创建聊天室，与多人聊天
  - 可搜索过去自己发送和收到的消息
  - 可将已加入的聊天室静音以不接收通知
  - 也可回应消息
  - 目前无法获知远程用户是否设置为接受聊天，因此仅限本地用户之间使用
- Feat: 现在迁移账户时，可将角色从旧账户复制到新账户。
  - 管理员可在角色设置中指定迁移时是否复制。
- Enhance: 为提高安全性，移除任务队列仪表盘(bull-board)集成。
  - 计划实现 Misskey 原生仪表盘
- Enhance: 支持前端错误跟踪
	- 请按需设置 `.config/default.yml` 中的 `sentryForFrontend`。
	- 错误信息会发送至外部服务 Sentry。请遵守所在地区法规，制定适当的隐私政策后使用。
- Enhance: 从用户搜索结果中排除已静音的用户
- Enhance: 天线可排除敏感频道的帖子 `#14177`
- Fix: 修复通知分页有时无法加载２个以上分页的问题

### Client
- Feat: 增强设置管理
  - 更新内部处理，提高稳定性和性能
  - 所有客户端设置现在都包含在导出（备份）/导入范围内
    - 也包括插件、主题，以及添加到客户端的全部账户信息
  - 可自动将设置数据备份到服务器
    - 可在设置→设置配置→自动备份中启用
    - 登录时或浏览器内设置数据丢失时会自动恢复（也可跳过恢复）
  - 可在设备间同步任意设置项
    - 设置项的“...”菜单→“在设备间同步”
    - 开启同步时，若服务器保存的值与本地值冲突，可选择优先使用哪一方
  - 可将任意设置项重置为初始值
    - 设置项的“...”菜单→“重置为初始值”
  - 此前客户端混合了按账户区分和不按账户区分的设置（且无法设置是否区分），现在默认统一应用于整个客户端，并可单独为账户设置不同的值
    - 开启设置项的“...”菜单→“按账户覆盖”，可让设置值仅应用于该账户
  - 退出登录时也会从浏览器删除设置数据，提高隐私保护
    - 启用备份时，登录后可从备份恢复设置数据
  - 可在其他服务器导入并应用导出的设置数据（携带设置）
  - 设置信息会自动迁移；若因某种原因失败，可在设置→其他→迁移旧设置信息中重试
  - 请注意，目前不兼容过去创建的备份数据
- Feat: 实现页面叠加显示选项（实验性）
	- 设置 → 其他 → 实验性功能 → Enable stacking router view
- Enhance: 增强插件管理
  - 安装/卸载/更改设置时不再需要重新加载
- Enhance: 退出登录时删除浏览器保存的全部 Web 客户端数据
- Enhance: 可设置 Deck UI 中列间的间距
- Enhance: 可设置 Deck UI 中 Deck 菜单的位置
- Enhance: 可设置 Deck UI 中导航栏的位置
- Enhance: 可禁用头像随滚动跟随以提高性能
- Enhance: 未输入 CW 注释文字时，将 Post 按钮设为不可用
- Enhance: 禁用 CW 时，即使注释文字超过最大输入字符数也可发帖
- Enhance: 改善主题设置页面设计
- Enhance: 改善发帖表单设置菜单
  - 可重置发帖表单
  - 恢复字符数统计
- Enhance: 2 步验证恢复码的文件名包含服务器 URL
- Enhance: 整体完善
- Enhance 提高整体性能
- Enhance: 移除默认压缩上传文件的选项，改为在上传时选择是否压缩
  - 粘贴、拖入图片数据时会进行压缩
- Fix: 修复加载后立即尝试滚动时，有时中途停止的问题
- Fix: 修复切换主题时部分颜色未改变的问题
- Fix: 修复 iPadOS 中无法通过鼠标光标滚动 deck ui 的问题
- NOTE: 由于结构原因，经典 UI 难以迁移至新的设计系统，因此移除经典 UI
  - 通过在 Deck UI 中将列居中、在主列左右放置小组件列，并将导航栏显示在顶部，可在一定程度上重现经典 UI

### Server
- Enhance 提高整体性能
- Fix: 修复个人资料附加信息中输入无效 URL 时发生查询错误的问题
- Fix: 修复 ActivityPub 请求 URL 检查实现不符合规范的问题
- Fix: 修复禁用联合模式下仍可从外部查询的问题
- Fix: 修复测试 WebHook 载荷的 `emojis` 参数与实际值不同的问题
- Fix: 修复未登录连接时间线流时，有时收到必须登录才能查看的帖子的问题

## 2025.3.1

### General
- 将 pnpm 更新至 v10
- 移除 Corepack

### Client
- Feat: 添加设置搜索（实验性）
- Enhance: 重新排列设置项

### Server
- Fix: 修复 DB 迁移时系统账户用户 ID 判断不正确的问题
- Fix: 修复 user.featured 列在某些情况下变为 JSON 字符串的问题


## 2025.3.0

### General
- Enhance: 将代理账户创建为系统账户
- Enhance: OAuth 中外部应用提供了 logo 时，可显示该 logo
  格式遵循 https://indieauth.spec.indieweb.org/20220212/#example-2 。
- Fix: 修复系统账户可被删除的问题

### Client
- Enhance: 版主更改敏感设置时显示确认对话框
- Enhance: “减少 UI 动画”也可减少屏幕上的效果
- Enhance: 反转发帖表单中可附加媒体数量的计数方式
  - 此前显示为 `剩余可附加数量/上限数量`，现在改为 `已附加数量/上限数量`
- Fix: 修复被关注时的消息有时闪烁的问题
- Fix: 修复发帖对话框超过尺寸上限时无法滚动的问题

### Server
- Fix: 修复特定情况下 ActivityPub 处理发生死锁的问题
- Fix: 修复使用 S3 兼容对象存储时有时无法上传文件的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/895)


## 2025.2.1

### General
- Feat: 发布访问令牌时发送通知
- Feat: 添加实验性 GoogleAnalytics 支持
- 更新依赖

### Client
- Feat: 可在发帖表单预览图片
- Enhance: 发帖表单显示“可能造成打扰”对话框的判断条件考虑 CW
- Enhance: 使用天线、列表等名称作为列名称的默认值 `#13992`
- Enhance: 客户端错误页面支持多语言
- Enhance: 可在开发者模式中从菜单复制文件 ID `#15441'
- Enhance: 可从帖子内嵌媒体的上下文菜单打开管理员文件管理页面 ( #15440 )
- Enhance: 可在回应时显示确认对话框
- Enhance: 控制面板用户搜索中已输入的信息在页面跳转后保留 `#15437`
- Enhance: 显示 CW 注释已输入的字符数
- Enhance: 调整帖子搜索页面设计
  (Cherry-picked from https://github.com/taiyme/misskey/pull/273)
- Fix: 修复帖子页面有时未显示摘录列表的问题
- Fix: 移除手动分配条件角色的入口 `#13529`
- Fix: 修复无法从内嵌播放器前往外部页面的问题
- Fix: 修复重新加载 Play 时 UI 继承此前状态的问题 `#14378`
- Fix: 修复自定义表情符号管理页面(beta)中 isSensitive/localOnly 筛选不生效的问题 ( #15445 )
- Fix: 用户建议显示期间输入 @ 时不再隐藏建议结果 `#14385`
- Fix: CW 注释超过 100 字符时，将帖子发布按钮设为不可用
- Fix: 修复主题选择中未初始显示当前主题的问题
- 更新翻译

### Server
- Enhance: 作为防冒充措施，支持在 ActivityPub 查询时拒绝远程重定向 (config.disallowExternalApRedirect)
- Fix: `following/invalidate` 返回正在移除其关注者的用户信息
- Fix: 修复对象存储未设置 Prefix 时变为 null 或空字符串的问题
- Fix: 修复配置 HTTP 代理及其排除项后批量导入自定义表情符号时，排除设置不生效的问题( #8766 )
- Fix: 修复 pgroonga 搜索时仅第一个关键词用于搜索的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/886)
- Fix: 邮箱格式不正确时不再继续处理
- Fix: `update-meta` 不允许 objectStoragePrefix 使用不符合 S3_SAFE 和 URL-safe 要求的字符串
- Fix: 修复更新摘录说明时无法清空的问题
- Fix: 修复非关注者用户转发或回复帖子时，未发送帖子 Delete 活动的问题

## 2025.2.0

### General
- Fix: 修复 Docker 构建失败的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/883)

### Client
- Fix: 修复无法使用通行密钥无密码登录的问题
- Fix: 修复部分环境中隐藏含敏感文件帖子的功能不生效的问题
- Fix: 修复启用数据节省模式时，用户页面“文件”标签仍加载图片的问题
- Fix: 修复 MFM 的 `sparkle` 效果未正确显示的问题
- Fix: 修复页面 URL 包含斜杠时无法正确显示的问题
- Fix: 修复无法新建 Deck 配置的问题
- Fix: 安全相关修复
- 更新本地化
- 由于已实现 Play，移除页面功能的“查看源代码”

### Server
- Enhance: 限制页面 URL 可使用的字符
- Fix: 修复单条公告页面 meta 标签的输出条件不正确的问题

## 2025.1.0

### Note
- [重要] 随着新增帖子搜索提供方，config 文件（default.yml 等）的结构略有变化.
  - 新增配置项 "fulltextSearch.provider". 可设置为 sqlLike、sqlPgroonga、meilisearch 之一.
  - 如已使用 Meilisearch，**必须将 "fulltextSearch.provider" 设为 "meilisearch"**.
  - 详情请参阅 #14730 以及 `.config/example.yml` 或 `.config/docker_example.yml` 的 'Fulltext search configuration'.
- 【开发者】此前开发模式中 HMR 不生效的问题已修复，因此移除前后端分离的开发模式。开发环境可能需要更改 config。

### General
- Feat: 重新设计自定义表情符号管理页面 #10996
	* 作为 β 版发布，因此仍可使用旧页面

### Client
- Enhance: 频道在 PC 屏幕上以多列显示
  (Cherry-picked from https://github.com/Otaku-Social/maniakey/pull/13)
- Enhance: 查询失败时显示原因
- Enhance: 可显示被关键词静音检测到的关键词
- Enhance: 可复制远程帖子的链接
- Enhance: 修正启用联合白名单或禁用联合的服务器所用设计
- Enhance: 添加显式删除 AiScript 保存数据的函数 `Mk:remove`
- Enhance: 添加可在列表中回溯帖子附件的“文件”标签
  (Based on https://github.com/Otaku-Social/maniakey/pull/14)
- Enhance: 更严格地检查 AiScript 扩展 API 函数的参数类型
- Enhance: 可通过查询参数暂时更改 ui #15240
- Enhance: 导入远程表情符号时可确认详细信息 #15336
- Fix: 修复屏幕尺寸改变时导航栏未自动折叠的问题
- Fix: 修复服务器信息菜单缺少分隔线的问题
- Fix: 修复帖子仅登录用户可见时，关闭登录对话框后没有后续导航入口的问题
- Fix: 修复首页可见帖子的嵌入小组件未加载的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/803)
- Fix: 修复表情符号管理页面未显示部分表情符号的问题
- Fix: 修复插件 `register_note_view_interruptor` 无法改写帖子服务器信息的问题
- Fix: 更改 Bot 防护设置时，必须实际通过验证才能保存( #15137 )
- Fix: 修复帖子搜索不可用时仍显示频道帖子搜索栏的问题
- Fix: 修复 `Ui:C:select` 的值更改未反映到页面的问题
- Fix: 修复 MiAuth 授权页面即使授权处理失败也跳转到回调 URL 的问题
  (Cherry-picked from https://github.com/TeamNijimiss/misskey/commit/800359623e41a662551d774de15b0437b6849bb4)
- Fix: 修复发帖页面即使超过附件数量上限仍可按下发帖按钮的问题
- Fix: 修复“管理账户”页面未显示无法获取用户信息的账户（如已删除账户）的问题
- Fix: 修复 MacOS 使用 Chrome 类浏览器时，关闭 Misskey 会干扰其他标签页音频功能的问题
- Fix: 修复部分语言数据缓存状态下嵌入小组件无法正确启动的问题
- Fix: 修复“删除并编辑”无法取消帖子引用的问题( #14476 )
- Fix: 修复 RSS 小组件未正确显示的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/857)
- Fix: 修复关键词静音保存失败时有时忽略 API 错误的问题
- Fix: 修复投票中远程表情符号无法正确渲染的问题
  (Cherry-picked from https://github.com/yojo-art/cherrypick/pull/153)
- Fix: 修复未登录时服务器概览页面菜单按钮有时无法按下的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/656)
- Fix: 修复 URL 最初就包含 `#pswp` 时，图片查看器无法通过浏览器返回按钮关闭的问题
- Fix: 将角色创建页面可设置的头像装饰最大数量限制为 16
- Fix: 修复 Firefox Nightly 等浏览器无法加载图标的问题

### Server
- Enhance: 为支持 pg_bigm，帖子搜索从使用 ILIKE 运算符改为对经 LOWER() 处理的文本使用 LIKE 运算符
- Enhance: 支持将 pgroonga 作为帖子搜索选项 ( #14730 )
- Enhance: 图表更新时避免同时连接 DB
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/830)
- Enhance: 可从 config(default.yml) 设置是否输出完整 SQL 日志 ( #15266 )
- Fix: 修复通过输入地址等方式直接显示用户个人资料页面时，概览标签渲染失败的问题( #15032 )
- Fix: 修复启动前的连通性检查失效的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/737)
- Fix: 修复即使查看帖子需要登录，Feed 仍显示帖子的问题
- Fix: 在表情符号联合中双向传递许可证字段 ( #10859, #14109 )
- Fix: 修复被锁定的指定时间范围帖子通过 Streaming 出现在 LTL 的问题 ( #15200 )
- Fix: 调整设置 disableClustering 时的初始化逻辑( #15223 )
- Fix: 修复 URL 和 URI 不同的实体查询失败的问题( #15039 )
- Fix: 修复判断是否为 ActivityPub 请求的逻辑不正确的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/869)
- Fix: 修复 `/api/pages/update` 请求未指定 `name` 时发生错误的问题
- Fix: 修复 AI 敏感内容判断在 arm64 环境下不工作的问题
- Fix: 从非 Misskey 类软件收到含 HTML `<ruby>` 标签的帖子时，转换为 MFM 注音（ruby）语法显示
- Fix: 避免对联合 OFF 时发布的帖子进行冗余处理 ( #15018 )
- Fix: 修复 `/api.json` 响应从第 2 次请求开始异常的问题

### Misskey.js
- Feat: allow setting `binaryType` of WebSocket connection

## 2024.11.0

### Note
- Node.js 20.x 已不再推荐。建议使用 Node.js 22.x (LTS)。
  - 不支持 Node.js 23.x。
- Docker 中的 Node.js 已更新至 22.11.0

### General
- Feat: 可要求登录后才能显示内容
- Feat: 可将过去的帖子设为不公开/仅关注者可见
- Enhance: 更新依赖
- Enhance: 更新 l10n
- Fix: 修复创建公告时无法清空图片 URL 输入栏的问题 ( #14976 )

### Client
- Enhance: 可在 Bull Dashboard 中确认 Relationship Queue 状态
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/751)
- Enhance: 网盘支持排序
- Enhance: 改善头像装饰管理页面
- Enhance: 更改“纯属幸运”的获取条件
- Enhance: 发帖表单中按 Esc 键时，若正在使用 IME 输入则不关闭表单（ #10866 ）
- Enhance: 改善 MiAuth、OAuth 授权页面
  - 可看出正在尝试用哪个账户认证
  - 可切换认证账户
- Enhance: 添加防止 Self-XSS 的警告
- Enhance: 支持加泰罗尼亚语 (ca-ES)
- Enhance: 单条公告页面输出 Meta 标签
- Enhance: 在帖子详情页面显示角色徽章
- Enhance: 可确认过去发送的关注请求
  (Based on https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/663)
- Enhance: 可方便地展开、折叠侧栏 ( #14981 )
- Enhance: 在转发菜单添加“转发详情”
- Enhance: 提高未登录打开 Misskey 时的性能
- Fix: 修复不需要指定范围的通知设置中仍显示范围设置项的问题
- Fix: 修复 Turnstile 验证失败或过期时仍被视为成功的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/768)
- Fix: 修复 Deck 时间线列无法使用“显示包含敏感文件的帖子”设置的问题
- Fix: Encode RSS urls with escape sequences before fetching allowing query parameters to be used
- Fix: 修复失效链接
- Fix: 修复发帖按钮未应用悬停样式的问题
  (Cherry-picked from https://github.com/taiyme/misskey/pull/305)
- Fix: 修正启用邮箱注册时“完成”对话框的显示条件
- Fix: 修复窄屏环境下设计错乱的问题
	(Cherry-picked from https://github.com/MisskeyIO/misskey/pull/815)
- Fix: 限制 TypeScript 类型检查的目标文件，以加快构建
	(Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/725)

### Server
- Enhance: 将 Docker 中的 Node.js 更新至 22.11.0
- Enhance: 启动前的连通性检查也检查 DB 和主 Redis 以外的 Redis
  (Based on https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/588)
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/715)
- Enhance: 远程用户查询重定向至原始服务器
- Fix: 修复无法查询关联到没有 sharedInbox 的 Actor 的远程用户的问题
- Fix: Aproving request from GtS appears with some delay
- Fix: 将给关注者的消息中的表情符号包含在 emojis 中
- Fix: 检测到 Nested proxy requests 时进行阻止
  [ghsa-gq5q-c77c-v236](https://github.com/misskey-dev/misskey/security/advisories/ghsa-gq5q-c77c-v236)
- Fix: 修复计算剩余可发布邀请码数量时使用了错误角色策略值的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/706)
- Fix: 修复向联合投递时区分 acct 大小写，有时导致提及未正确处理的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/711)
- Fix: 修复包含本地用户提及的帖子联合时，有时未转换为正确 URL 的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/712)
- Fix: 修复禁用 FTT 时无法使用用户列表时间线的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/709)
- Fix: 修正 User Webhook 测试功能的 Mock Payload
- Fix: 修复账户删除的管理日志未生效的问题 (#14996)
- Fix: 修复转发静音未作用于新帖通知的问题
- Fix: 修复 Inbox 处理中发生的错误有时被错误地作为 Activity 处理的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/730)
- Fix: 安全相关修复

### Misskey.js
- Fix: 修正 Stream 初始化时另行指定 WebSocket 的类型定义

## 2024.10.1

### Note
- 作为防垃圾信息措施，若具有版主权限的用户至少 7 天没有可确认的活动，将自动切换为邀请制（将控制面板 -> 内容管理 -> “允许任何人注册”关闭）。 ( #13437 )
	- 切换时会以公告形式通知版主。如希望保持开放注册，请在控制面板重新设置。

### General
- Feat: 可为用户名称设置禁用词

### Client
- Enhance: 提高时间线显示性能
- Enhance: 可显示、编辑已归档的个人公告
- Enhance: 更新 l10n
- Fix: 修复无需邮箱且启用 Captcha 时，账户注册完成后自动登录失败的问题

### Server
- Feat: 全部具有版主权限的用户 7 天没有活动时，自动切换为邀请制 ( #13437 )
- Enhance: 个人公告在按下“知道了”后自动归档
- Fix: 修复 `admin/emoji/update` 端点仅指定 id 时发生不正确错误的 bug
- Fix: 修复启用 RBT 时转发的回应未反映的问题
- Fix: 简化队列错误日志
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/649)

## 2024.10.0

### Note
- 为提高安全性，现在可设置服务器初始设置所用的初始密码。今后新建 Misskey 服务器时，建议首次启动前将配置文件中的 `setupPassword` 注释掉并设置初始密码。（已完成初始设置的服务器无需因该变更采取措施）
  - 如运营托管服务，建议更新系统，在生成配置文件时将 `setupPassword` 设为随机值并通知用户。
  - 未设置初始密码也可完成初始设置（在 UI 中将初始密码输入栏留空即可继续）。
- 读取用户数据时的部分类型发生变化。
	- `twoFactorEnabled`, `usePasswordLessLogin`, `securityKeys`: 除用户本人和版主外的用户不再能获取

### General
- Feat: 可在服务器初始设置时设置初始密码
- Feat: 可为举报留下管理笔记
- Feat: 可设置举报解决类型
- Enhance: 可分别解决和转发举报
- Enhance: 为提高安全性，登录时也要求 CAPTCHA
- Enhance: 更新依赖
- Enhance: 更新 l10n
- Enhance: Play 的“热门”标签可显示 10 条以上 #14399
- Fix: 修复联合白名单未正确注册的问题

### Client
- Enhance: 调整设计
- Enhance: 改善登录页面认证流程
- Fix: 修复客户端中基于时间的成就获取行为在获得成就后仍触发的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/657)

### Server
- Enhance: 为提高安全性，登录时发送邮件通知
- Enhance: 除本人和版主外的用户不再能获取双因素认证相关数据
- Enhance: 举报及解决举报时发送的 SystemWebhook 包含用户信息 ( #14697 )
- Fix: 修复 `admin/abuse-user-reports` 端点 schema 错误的问题

## 2024.9.0

### General
- Feat: 嵌入单条帖子、用户帖子、摘录帖子的功能
  - 嵌入代码及在网站中的实现方法详情请参阅 https://misskey-hub.net/docs/for-users/features/embed/
- Feat: 实现使用通行密钥登录的按钮 (#14574)
- Feat: 可设置被关注时的消息
- Feat: 可将联合设为白名单制
- Feat: 添加 UserWebhook 和 SystemWebhook 测试发送功能 (#14445)
- Feat: 版主可搜索附有文件的帖子，不受用户限制
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/680)
- Feat: 数据导出完成时发布通知
- Enhance: 可通过角色策略控制用户是否允许导入内容
- Enhance: 更新依赖
- Enhance: 更新 l10n

### Client
- Enhance: 尝试上传超过大小限制的文件时显示错误
- Enhance: 在头像装饰管理页面添加预览
- Enhance: 控制面板文件列表更容易区分敏感文件
- Enhance: 在 Scratchpad 添加 UI 检查器
- Enhance: 稍微调整 Play 编辑页面的项目排列
- Enhance: 可设置是否以抽屉形式显示各种菜单
- Enhance: 在 AiScript 的 Mk:C:container 选项添加 `borderStyle` 和 `borderRadius`
- Enhance: CW 中也可点击表情符号显示菜单
- Fix: 修复存在 2 个以上服务器指标时，重新加载后显示异常的问题
- Fix: 修复控制面板 Ap requests 中的图表显示异常的问题
- Fix: 修复不同月份的同一日没有显示分隔线的问题
- Fix: 修复在触摸屏操作范围滑块时显示多个提示的问题
  (Cherry-picked from https://github.com/taiyme/misskey/pull/265)
- Fix: 修复显示宽高比极端的自定义表情符号时，部分位置布局错乱的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/725)
- Fix: 修复更改设置时有时显示多个重新加载确认对话框的问题
- Fix: 修复文件详情页的文件说明未正确显示换行的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/commit/bde6bb0bd2e8b0d027e724d2acdb8ae0585a8110)
- Fix: 修复部分页面分页难以操作的问题 ( #12766 , #11449 )

### Server
- Feat: 通过 Misskey® Reactions Boost Technology™ (RBT) 减轻创建回应的负担
- Fix: 写入天线时未提供关键词的错误作为 ApiError 抛出
  - 官方前端因此会以普通错误对话框报告输入缺失，而不再将其报告为内部错误
- Fix: 修复上传超出大小限制的文件时未返回错误的问题
- Fix: 修复解析外部页面时还会加载页面关联资源的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/commit/26e0412fbb91447c37e8fb06ffb0487346063bb8)
- Fix: Continue importing from file if single emoji import fails
- Fix: 修复未发送 `Retry-After` 标头的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/commit/8a982c61c01909e7540ff1be9f019df07c3f0624)
- Fix: 服务器端 DOM 解析完成时释放资源
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/634)
- Fix: 仅在返回 OK 响应时沿 `<link rel="alternate">` 查询
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/633)
- Fix: 修复邮件未应用样式的问题

## 2024.8.0

### General
- Enhance: 版主可查看所有用户的关注和关注者列表
- Enhance: 记录账户删除的管理日志
- Enhance: 可使用管理员权限删除不当页面、图库、Play
- Fix: 修复远程用户将关注、关注者列表设为不公开时仍可查看的问题

### Client
- Enhance: 在“我的 Play”页面可一眼看出 Play 是否不公开
- Enhance: 可举报不当页面、图库、Play
- Fix: 修复编辑 Play 时可见性重置为“公开”的问题
- Fix: 修复页面跳转有时失败的问题
- Fix: 减少 iOS 中用户名等被错误识别为链接的情况
- Fix: 修复使用 mCaptcha 时 bot 防护警告仍不消失的问题
- Fix: 修复用户管理页面中，用户名包含点号时被显示为系统账户的问题
- Fix: 修复特定条件下未显示帖子删除按钮的问题

### Server
- Enhance: 查询时，若 URL 为 html 且 head 标签中含有 `rel="alternate"`, `type="application/activity+json"` 的 `link` 标签，可沿该链接继续查询
- Enhance: 不显示已冻结账户的关注请求
- Fix: 修复 WS 的 `readAllNotifications` 消息没有 `body` 时不工作的问题 #14374
  - 修复打开通知页面或通知列(Deck)时，新通知未被标为已读的问题。
  - 同时修复在上述条件下启用推送通知的环境中，每次都会触发推送通知的问题。
- Fix: 修复 Play 各端点的返回值未包含 `visibility` 的问题
- Fix: 修复获取服务器信息时有时无法获取仅版主可见的信息的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/582)
- Fix: 不使用直接可见的帖子生成用户活动图表
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/679)
- Fix: ActivityPub 实体类型判断收到未知类型时继续处理
  - 可能改善队列处理堵塞
- Fix: 修复黑白棋对局设置的更改未生效的问题
- Fix: 修复可以无限连接流频道的问题
- Fix: 修复更改基础角色策略时未记录管理日志的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/700)
- Fix: Prevent memory leak from memory caches (#14310)
- Fix: More reliable memory cache eviction (#14311)

## 2024.7.0

### Note
- 由于 Deck UI 在 v2024.5.0 新增了用声音通知新帖的功能，移除客户端设置中此前已不工作的“天线接收”“频道通知”声音。
- Streaming API 收到不正确输入时会忽略该消息。 #14251

### General
- Feat: 收到举报或解决举报时，可向预先注册的目标发送通知(mail or webhook) #13705
- Feat: 可通过角色设置用户是否允许更改头像/横幅
  - 即使不允许更改，仍可清除已设置的图片并恢复默认图片
- Feat: 创建用户时可发送 SystemWebhook #14281
- Feat: 实现媒体静默 #13842
  - 媒体静默服务器中账户的所有文件都会被视为敏感，同时无法使用自定义表情符号。
- Enhance: 可在管理页面显示、编辑已归档公告
- Fix: 修复无法查看已停止投递的实例列表的问题
- Fix: 修复启动 Docker 容器时，安装 `pnpm` 有时卡住的问题
- Fix: 修复默认主题输入无效主题代码后 UI 无法使用的问题
- 更新翻译
- 更新依赖

### Client
- Feat: 可从用户页面“搜索该用户的帖子” (#14128)
- Feat: 搜索页面现在接受查询参数 (#14128)
- Enhance: 改善搜索页面 UI (#14128)
- Enhance: 改善内置 API 文档的设计和性能
- Enhance: 添加未登录时前往其他服务器的操作
- Enhance: 改善未登录时精选 TL 的设计
- Enhance: 改善前端无障碍支持
  (Based on https://github.com/taiyme/misskey/pull/226)
- Enhance: 改善服务器信息页面和联系我们页面
  (Cherry-picked from https://github.com/taiyme/misskey/pull/238)
- Enhance: 将 AiScript 更新至 0.19.0
- Enhance: Allow negative delay for MFM animation elements (`tada`, `jelly`, `twitch`, `shake`, `spin`, `jump`, `bounce`, `rainbow`)
- Enhance: 打开敏感媒体时可显示确认对话框
- Enhance: 帖子/用户搜索输入以 `#` 开头的字符串时，可显示该话题标签的帖子/用户列表页面
- Enhance: 帖子/用户搜索输入包含空白时不进行查询
- Enhance: 帖子/用户搜索显示确认对话框，询问是否进行查询或显示话题标签的帖子/用户列表页面
- Enhance: 帖子/用户搜索输入以 `@` 开头的字符串（如 `@user@host`）时，可查询该用户
- Enhance: 无需拖动即可移动网盘文件和文件夹
  (Cherry-picked from https://github.com/nafu-at/misskey/commit/b89c2af6945c6a9f9f10e83f54d2bcf0f240b0b4, https://github.com/nafu-at/misskey/commit/8a7d710c6acb83f50c83f050bd1423c764d60a99)
- Enhance: 可从 Deck 的天线、列表选择页面分别新建天线、列表
- Enhance: 可使用浏览器上下文菜单
- Enhance: 联合的“联合中”“订阅中”“投递中”不包含已屏蔽或停止投递的服务器
- Fix: 修复 `/about#federation` 等页面未显示各实例图表的问题
- Fix: 用户页面附加信息的标签使用发帖者服务器的表情符号显示 (#13968)
- Fix: 修复黑白棋对局有时无法正确分享的问题
- Fix: 修复在控制面板编辑基础角色策略后，UI 未反映更改的问题
- Fix: 在天线编辑页面按钮之间添加间距
- Fix: 修复无法查看主题预览的问题
- Fix: 修复快捷键可连按的问题
  (Cherry-picked from https://github.com/taiyme/misskey/pull/234)
- Fix: 从 MkSignin.vue 的 credentialRequest 移除 Reactivity（避免将 Proxy 传入 Passkey 认证处理）
- Fix: 修复开启“不播放动画图片”时服务器横幅和背景图片仍播放动画的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/574)
- Fix: 修复 Twitch 嵌入无法打开的问题
- Fix: 修复子菜单高度有时超出窗口的问题
- Fix: 修复对话框形式的个人公告未立即显示的问题
- Fix: 修复部分图片设为敏感时，页面有时没有显示任何内容的问题
- Fix: 修复回应用户列表中的用户名溢出的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/672)
- Fix: 修复 `/share` 页面无法打开表情符号选择器的问题
- Fix: 修复 deck ui 通知声音重叠的问题 (#14029)
- Fix: 修复直接帖子“删除并编辑”未保留收件人的问题
- Fix: 修复通过在发帖表单粘贴 URL 进行的引用未保存到草稿的问题
- Fix: 修复“删除并编辑”及草稿中，回应接受设置未保留/保存的问题
- Fix: 修复查询以 `#` 开头的字符串并显示话题标签页面时，仅输入 `#` 会显示“没有与指定 URL 对应的页面”的问题
- Fix: 修复查询以 `@` 开头的字符串并查询用户时，仅输入 `@` 会显示“发生问题”的问题
- Fix: 修复在发帖表单粘贴帖子 URL 并“作为引用附加”后，无法通过清空正文变为 Renote 的问题
- Fix: 修复关注用户的“在 TL 中包含对其他人的回复”设置难以理解的问题
- Fix: 修复打开时间线页面时，关闭 `在 TL 中包含对其他人的回复` 后无法开启 `仅含文件` 的问题
- Fix: 修复 deck ui 切换时间线时 TL 设置项未更新，导致 `在 TL 中包含对其他人的回复` 开关未显示的问题
- Fix: 修复小组件时间线选择栏显示已禁用时间线的问题
- Fix: 修复使用网盘音频作为声音时，一旦该音频无法播放就无法更改设置的问题

### Server
- Feat: 触发速率限制时返回 `Retry-After` 标头 (#13949)
- Enhance: 端点 `clips/update` 的必填项仅保留 `clipId`
- Enhance: 端点 `admin/roles/update` 的必填项仅保留 `roleId`
- Enhance: 端点 `pages/update` 的必填项仅保留 `pageId`
- Enhance: 端点 `gallery/posts/update` 的必填项仅保留 `postId`
- Enhance: 端点 `i/webhook/update` 的必填项仅保留 `webhookId`
- Enhance: 端点 `admin/ad/update` 的必填项仅保留 `id`
- Enhance: 可从环境变量读取 `default.yml` 中的 `url`, `db.db`, `db.user`, `db.pass`
- Enhance: 端点 `api/meta` 新增 `noteSearchableScope` 属性，返回 `string` 值 `local` 或 `global`
- Fix: 修复生成图表时仍引用已被 instance.suspensionState 取代的 instance.isSuspended 的问题
- Fix: 在用户 Feed 页面将 MFM 展开为 HTML (#14006)
- Fix: 修复天线、摘录、列表、webhook 可比角色策略上限多创建一个的问题 (#14036)
- Fix: 修复在 notRespondingSince 实现前就无法连接的实例未自动停止投递的问题 (#14059)
- Fix: 修复启用 FTT 时，时间线端点的 `sinceId` 比缓存最旧项更旧时未正确返回结果的问题
- Fix: 修复有时可看见他人摘录内帖子数量的问题
- Fix: 为空字符串回应使用回退值
- Fix: 不允许回应转发
- Fix: 去掉用户名前后的空白字符
- Fix: 修复编辑个人资料时名称可仅含空白字符的问题
- Fix: 调整用户名建议的内容和顺序（按以下顺序） #14149
  1. 已关注且活跃的用户
  2. 已关注且不活跃的用户
  3. 未关注且活跃的用户
  4. 未关注且不活跃的用户

  同时，现在也会推荐自己的账户。
- Fix: 修复普通用户看到的用户徽章列表有时包含未公开徽章的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/652)
- Fix: 修复用户回应列表中静音/屏蔽未生效的问题
- Fix: 修复启用 FTT 时远程用户的帖子被缓存到 HTL 的问题
- Fix: 修复部分通知被发送给本地记录中的远程用户的问题
- Fix: 修复错误消息的错别字 (#14213)
- Fix: 修复社交时间线未显示本地时间线中出现的对自己的回复的问题
- Fix: 修复转发静音有时需较长时间才生效的问题
  (Cherry-picked from https://github.com/Type4ny-Project/Type4ny/commit/e9601029b52e0ad43d9131b555b614e56c84ebc1)
- Fix: 修复 Steaming API 收到不正确数据时行为不稳定的问题 #14251
- Fix: 修复 `users/search` 收到以 `@` 开头的字符串时未正确处理的问题
  - 现在也能搜索名称或自我介绍中包含以 `@` 开头文字的用户
- Fix: 修复无法从部分非 Misskey 软件接收文件的问题
  (Cherry-picked from https://github.com/Secineralyr/misskey.dream/pull/73/commits/652eaff1e8aa00b890d71d2e1e52c263c1e67c76)
  - NOTE: `drive_file` 的 `url`, `uri`, `src` 上限从 512 改为 1024
	  Migration 仅更改列定义。
		服务器管理员可按各服务器需要，重新创建 `drive_file` `("uri")` 的索引，可能使 DB 查询更稳定。详情可在 [GitHub](https://github.com/misskey-dev/misskey/pull/14323#issuecomment-2257562228) 查看
- Fix: 修复对自己的关注者可见帖子的回复，有时在首页时间线不可见的问题
- Fix: 修复对未关注用户发布的关注者可见帖子的回复，有时在社交时间线显示的问题

### Misskey.js
- Feat: 支持 `/drive/files/create` 请求（支持 `multipart/form-data`）
- Feat: 修正 `/admin/role/create` 的角色策略类型

## 2024.5.0

### Note
- 控制面板中摘要代理的设置位置从安全更改为常规。
- 修复可接收到恶意第三方冒充远程用户所发活动的问题。详情请参阅 [GitHub security advisory](https://github.com/misskey-dev/misskey/security/advisories/GHSA-2vxv-pv3m-3wvj)。
- 管理员权限 `read:admin:show-users` 已合并至 `read:admin:show-user`。请按需重新发布 API 令牌。

### General
- Feat: 现在可使用 Sentry 跟踪错误
- Enhance: 可设置是否启用 URL 预览 #13569
- Enhance: 天线可排除 Bot 的帖子
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/545)
- Enhance: 显示摘录帖子数量
- Enhance: 添加以下条件角色的条件 (#13667)
  - 是否为猫用户
  - 是否为 bot 用户
  - 是否为已暂停用户
  - 是否为锁定账户用户
  - 是否启用“使账户更容易被发现”
- Enhance: 自动停止向未返回 Gone 就停止运营的服务器投递
  - 若从此类服务器收到投递，则自动恢复投递
- Enhance: 显示停止投递的原因
- Enhance: 现在可设置服务器联系 URL
- Fix: 修复创建 Play 时设置的可见性未生效的问题
- Fix: 修复收到的联合 html 包含未规范化 hashtag 时，该 hashtag 未正确恢复为 hashtag 的问题
- Fix: 修复发现页面的投票栏包含频道投票的问题

### Client
- Feat: 上传文件的名称可设为随机字符串
- Feat: 可通过链接跳转到单条公告
  (Based on https://github.com/MisskeyIO/misskey/pull/639)
- Enhance: 可从自己帖子的附件直接进入文件详情页面
- Enhance: 广告与 Misskey 使用相同域名时，通过 Router 跳转
- Enhance: 显示回应和点赞总数
- Enhance: 回应接受设置为“仅点赞”时，不显示回应表情符号列表
- Enhance: 可从设置>插件页面查看插件的简易日志及错误
  - 由于实现限制，插件一旦发生１个错误就会立即停止
- Enhance: 更改页面设计
- Enhance: 改善 2 因素认证（一次性密码）输入栏
- Enhance: 可手动重新加载“今天生日的已关注用户”小组件
- Enhance: 可使用浏览器原生播放器播放视频、音频
- Enhance: 在视频、音频播放菜单中添加“播放速度”“循环播放”“画中画”
- Enhance: 播放视频、音频时可使用键盘快捷键
- Enhance: 可从帖子回应的“更多！”打开回应列表
- Enhance: 回复包含引用时，即使文字为空也可发帖
  - 可复制要引用帖子的 URL，粘贴至回复发帖页面并附加来实现
- Enhance: 可显示是否关注的确认对话框
- Enhance: 可手动重新加载 Play
- Enhance: 点击举报评论中的链接时在窗口中打开
- Enhance: 可为 `Ui:C:postForm` 和 `Ui:C:postFormButton` 设置 `localOnly` 和 `visibility`
- Enhance: 将 AiScript 更新至 0.18.0
- Enhance: 普通帖子也可转发到收藏的频道
- Enhance: 粘贴较长文本时，可选择是否作为文本文件附加
- Enhance: 在 deck UI 添加声音通知新帖的功能
- Enhance: 可从控制面板快捷操作查询文件
- Enhance: 可从控制面板快捷操作进行普通查询
- Fix: 修复部分页面内链接未正确工作的问题
- Fix: 修复周年成就未考虑闰年的问题
- Fix: 修复本地 URL 的预览弹出框显示在左上角的问题
- Fix: 修复不支持 WebGL2 的浏览器启用“根据季节显示页面效果”时，Misskey 无法启动的问题
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/459)
- Fix: 修复页面标题无法区分本地和远程用户的问题
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/528)
- Fix: 从 CDN 获取代码块语法高亮所用定义文件 #13177
  - 若要随 Misskey 本体打包而非从 CDN 获取，请修改 `pacakges/frontend/vite.config.ts`。
- Fix: 修复部分时区中“今天生日的已关注用户”小组件未正常工作的问题
- Fix: 修复仅含 CW 的引用转发在详情页被错误地视为纯转发的问题
- Fix: 修复帖子详情页面的含 CW 引用转发中，CW 按钮标签未包含“引用”的问题
- Fix: 修复对话框输入超过字符限制时仍可按 Enter 键的问题
- Fix: 修复直接帖子的收件人未保存的问题
- Fix: 修复离开 Play 页面时 Play 未正常初始化的问题
- Fix: 修复页面 OGP URL 错误的问题
- Fix: 修复黑白棋对局有时无法正确分享的问题
- Fix: 修复通知分组时人数有时未正确显示的问题
- Fix: 修复无法读写禁用联合状态的问题
- Fix: 修复 `/share` 中含日语等字符的 url 未进行 url 编码的问题
- Fix: 修复附加 5 个以上文件但无文字时帖子未折叠的问题

### Server
- Enhance: 端点 `antennas/update` 的必填项仅保留 `antennaId`
- Enhance: 引入 misskey-dev/summaly@5.1.0（提高预览生成效率）
- Enhance: 网盘文件是否为 NSFW 的信息按文件分别联合 (#13756)
  - 在可能的情况下，按文件判断帖子附件是否敏感
- Fix: 对远程投递的活动执行 JSON-LD compaction
- Fix: 创建关注请求时删除现有请求
  (Cherry-picked from https://activitypub.software/TransFem-org/Sharkey/-/merge_requests/440)
- Fix: 改善端点 `notes/translate` 的错误
- Fix: CleanRemoteFilesProcessorService report progress from 100% (#13632)
- Fix: 修复部分音频文件被视为视频文件的问题
- Fix: 修复仅含回复的引用转发及仅含 CW 的引用转发被错误视为纯转发的问题
- Fix: 注册必须验证邮箱时，不允许删除已注册的邮箱
  (Cherry-picked from https://github.com/MisskeyIO/misskey/pull/606)
- Fix: Add Cache-Control to Bull Board
- Fix: 修复通过 nginx 向 /files/ 发送 Range 请求时未正确响应的问题
- Fix: 修复部分时间线流中实例静音未生效的问题
- Fix: 修复全局时间线有时未显示回复的问题
- Fix: 修复已静音转发的用户，其帖子被转发时该转发也被静音的问题
- Fix: 不再将 AP Link 等作为附件处理等 (#13754)
- Fix: 修复启用 FTT 且仅指定 sinceId 时，返回响应按反序排列的问题
- Fix: 修复 `/i/notifications` 指定 `includeTypes` 或 `excludeTypes` 时，有时明明存在通知却返回空数组的问题
- Fix: 修复指定多个 id 的 `users/show` 有时返回无关用户的问题
- Fix: 禁止搜索引擎索引 `/tags` 和 `/user-tags`
- Fix: 之前以非敏感状态联合的文件，后来以敏感状态联合时，将该文件视为敏感
  - 以敏感状态联合过的文件，即使再以非敏感状态联合，也会被视为敏感

## 2024.3.1

### General
-

### Client
- Fix: 修复表情符号相关问题 (#13485)
  - 历史记录中 or 已置顶的表情符号从控制面板删除后，无法显示回应面板
  - Unicode 表情符号存在于历史记录中 or 已置顶时，无法显示回应面板
- Fix: 自定义表情符号图片加载失败时，显示替代图片而非文字 #13487

### Server
-

## 2024.3.0

### General
- Enhance: 可根据发帖者角色，设置单条帖子中提及用户和直接帖子收件人的人数上限
  * 默认提及上限为 20 个账户。（管理员可在基础角色设置中更改。）
  * 实现中，提及不回应联合查询的服务器上的远程用户，不计入人数上限。
- Enhance: 通知现在考虑静音、冻结状态
- Enhance: 可按服务器留下管理笔记
- Enhance: 在条件角色条件中添加“分配到手动角色”
- Enhance: 在通知接收设置中添加“已关注或关注者”
- Enhance: 可重置通知历史
- Fix: 直接可见的帖子只能以直接可见方式回复

### Client
- Enhance: 调整发帖页面附件菜单的分隔线位置
- Fix: 修复从 syuilo/misskey 时代存在的实例被误识别为修改版本的问题
- Fix: 修复 MFM 自动补全有时未在应显示时显示的问题
- Fix: 修复图表标签消失的问题
- Fix: 修复页面显示后第一次音频播放有时音量过大的问题
- Fix: 修复创建设置备份未输入名称时，本地化异常的问题
- Fix: 修复 `/admin/emojis` 页面表情符号编辑对话框添加“可用作回应的角色”时，未作选择就按 OK 导致页面卡住的问题
- Fix: 修复表情符号建议排序中，标签匹配优先于表情符号名称匹配的问题
- Fix: 修复用户信息弹出卡片有时无法关闭的问题

### Server
- Enhance: 端点 `flash/update` 除 `flashId` 外的参数不再必填
- Fix: 修复 nodeinfo 缺少 enableMcaptcha 和 enableTurnstile 的问题
- Fix: 不向客户端发送损坏的通知
	* 可能改善通知栏无限重新加载的问题
- Fix: 修复含禁用关键词的帖子被加入 Delayed Queue 并重新处理的问题
- Fix: 修复有时可查看未关注账户的关注者可见帖子的问题
- Fix: 修复时间线关闭“显示转发”时，未收到仅含投票的引用转发的问题
- Fix: 修正端点 `admin/emoji/update` 的各项问题
  - 必填参数仅为 `id` 或 `name` 之一
  - 可不用 `id`，改用 `name` 指定表情符号（同时指定 `id`、`name` 时，仍按原有行为更改 `name`）
  - 修复未指定 `category` 或 `licence` 时被自动覆盖为 null 的行为
- Fix: 修复通知接收设置中的“互相关注”未正确工作的问题

## 2024.2.0

### Note
- 从外部网站安装插件的路径由 `/install-extentions` 改为 `/install-extensions`。旧路径会自动重定向，但建议更改为新路径。

### General
- Feat: 添加 [mCaptcha](https://github.com/mCaptcha/mCaptcha) 支持
- Feat: Add support for TrueMail
- Feat: 添加防止意外违反 AGPLv3 许可证的功能
	- 管理员可更改 repositoryUrl 或选择直接分发源码
	- 修改本体源码时显示符合许可证要求的说明
- Enhance: 版主可查看所有用户的回应列表
- Fix: 修复列表时间线“显示转发”未正确工作的问题
- Fix: 修复所有远程用户的回应列表均可见的问题
  * 使所有远程用户的回应列表不可见
- Fix: 添加设置项，可在帖子包含特定关键词或匹配正则表达式的字符串时返回错误 #13207
  * 默认为空，因此行为与应用前相同

### Client
- Feat: 添加新游戏
- Feat: 添加音频、视频播放器
- Feat: 添加表情符号详情对话框
- Feat: 添加绘制边框的 MFM `$[border.width=1,style=solid,color=fff,radius=0 ...]`
  - 默认隐藏超出边框的部分。要恢复最初行为，需要 `$[border.noclip`
- Feat: 可通过滑动切换标签
- Enhance: 在 MFM 等代码块添加复制全文按钮
- Enhance: 输入话题标签时，如果正文最后一行为空，不再添加新空格
- Enhance: 可从帖子菜单置顶频道帖子
- Enhance: 管理员可在 API token 发布页面授予管理功能相关权限
- Enhance: 将 AiScript 更新至 0.17.0　[CHANGELOG](https://github.com/aiscript-dev/aiscript/blob/bb89d132b633a622d3cb0eff0d0cc7e476c0cfdd/CHANGELOG.md)
  - 请注意，禁止向数组越界或非整数索引赋值
- Enhance: 表情符号选择器、自动补全优先显示完全匹配的表情符号
- Enhance: Play 说明栏可使用 MFM
- Enhance: 频道帖子可从详情页查看其前后的帖子
- Enhance: 季节页面效果可在南半球使用
- Enhance: 可保留所有时间线过滤器设置
	- 此前“在 TL 中包含对其他人的回复”设置会暂时重置
- Enhance: 在时间线过滤器添加“显示含敏感文件的帖子”
- Enhance: 可从发帖页面附件菜单直接删除文件
- Enhance: MFM 属性可使用自动补全 #12735
- Enhance: 表情符号编辑对话框改为窗口显示，而非模态显示
- Enhance: 可从远程用户菜单直接在远程服务器显示
- Enhance: 不对与远程引用转发相同的链接显示链接预览
- Enhance: 可对代码语法高亮应用主题
- Enhance: 没有回应权限时，不再回退为爱心，而是在回应选择器等处禁止使用
  - 尝试对远程用户使用仅本地的自定义表情符号回应时
  - 尝试对不接受敏感回应的用户使用敏感自定义表情符号回应时
  - 尝试使用需要角色的表情符号回应时
- Enhance: 页面跳转时关闭 Player
- Enhance: 点击举报页面的用户时在窗口中打开该用户
- Enhance: 举报帖子时，即使是远程帖子，也包含自己实例上的帖子链接
- Enhance: 改善离线状态设计并支持多语言
- Fix: 避免原生模式的表情符号变为单色
- Fix: 修复 v2023.12.0 新增的“版主可清除用户头像或横幅图片”功能在管理页面未正确显示的问题
- Fix: 修复 v2023.12.0 对 AiScript 的 `readline` 函数有时返回无效值的修正未应用到 Play 以外位置的问题
- Fix: 修复 v2023.12.1 新增的 `$[clickable ...]` 和 `onClickEv` 未正确工作的问题
- Fix: 修复 Renote 键盘快捷键未生效的问题
- Fix: 修复发帖表单指定投票日期时间后重新加载，截止日期未恢复的问题
- Fix: 修复对有投票的帖子“删除并编辑”时未继承投票截止日期而将其重置的问题
- Fix: 修复创建 Deck 配置时名称可为空的问题
- Fix: 修复创建主题时名称为空仍可创建的问题
- Fix: 修复插件使用 `Plugin:register_note_post_interruptor` 后无法发帖的问题
- Fix: 修复 iOS 无法转换并上传大图片的问题
- Fix: 修复开启“不播放动画图片”或“数据节省（头像）”后头像装饰动画仍未停止的问题
- Fix: 修复裁剪图片后分辨率异常低的问题
- Fix: 修复裁剪图片无法正常完成的问题
- Fix: 修复裁剪说明文字为空的图片时，说明文字变为 null 字符串的问题
- Fix: 修复编辑个人资料后，重新加载前未生效的问题
- Fix: 修复设置错误图片 URL 后清除时未显示默认图片的问题
- Fix: 修复 MkCodeEditor 中行不断错位的问题
- Fix: 修复使用 Summaly proxy 时播放器有时不工作的问题 #13196

### Server
- Enhance: 超过联合服务器的速率限制时重试
- Enhance: 在 ActivityPub Deliver queue 中预处理 Body (#12916)
- Enhance: 可导出摘录
- Enhance: 可对 `/files` 的文件执行 HTTP Range 请求
- Enhance: 将 `api.json` 的 OpenAPI Specification 更新至 3.1.0
- Enhance: 减轻向联合投递帖子的负担 #13192
- Fix: 修复 `drive/files/update` 文件名验证未生效的问题
- Fix: `notes/create` 中，`text` 仅由空白组成或为 `null`，且请求仅包含 `text` 时，响应改为 400
- Fix: `notes/create` 中，`text` 仅由空白组成且请求包含转发、文件或投票时，响应 `text` 由 `""` 改为 `null`
- Fix: 修复 ipv4 和 ipv6 均可用且配置 allowedPrivateNetworks 的环境中未验证 private ip 的问题
- Fix: properly handle cc followers
- Fix: 修正任务相关设置的名称 relashionshipJobPerSec -> relationshipJobPerSec
- Fix: 控制面板->内容管理->“允许任何人注册”的初始值由 ON 改为 OFF #13122
- Fix: 修复远程用户恢复后仍因缓存无法接收该用户 Activity 的问题 #13273

## 2023.12.2

### General
- 修复 v2023.12.1 无法使用 Docker 启动服务器的问题

### Client
- Enhance: 可在搜索页面按 Enter 键搜索

## 2023.12.1

### Note
- 访问令牌权限重新整理，部分 API 无法继续使用旧 API 令牌。\
  若权限不足，请重新设置权限并重新生成。

### General
- Enhance: 更新本地化
- Fix: 修复自己的 direct note 未加入 user list timeline 的问题

### Client
- Feat: 添加 AiScript 专用 MFM 语法 `$[clickable.ev=EVENTNAME ...]`。向 `Mk:C:mfm` 的选项 `onClickEv` 传入函数后，点击时以 `EVENTNAME` 为参数调用
- Enhance: 可在发帖表单显示 MFM 输入辅助按钮 #12787
- Fix: 修复部分管理日志（logYellow 的显示对象）显示颜色未改变的问题
- Fix: 修复 `fg`/`bg` MFM 指定较长单词时未处理溢出而超出范围的问题

### Server
- Enhance: 敏感词设置也应用于热门话题标签
- Enhance: 端点 `oauth/token` 支持 CORS
- Fix: 修复 1702718871541-ffVisibility.js 的 down 损坏的问题
- Fix:修复设置“仅非敏感（远程仅点赞）”后仍可用敏感自定义表情符号回应的问题
- Fix: 修复分配角色时的通知中，角色图标未缩小显示的问题
- Fix: 修复第三方应用可无条件访问 Websocket API 的问题
- Fix: 修复第三方应用无需用户许可即可查看私密信息的问题

## 2023.12.0

### Note
- 随着更新依赖，Node.js 20.10.0 成为最低要求
- 如已安装表情符号附加词典，请重新安装
- 表情符号选择器中的置顶设置分为“回应”和“表情符号输入”。旧设置将用于“回应”。

	**影响：**
	因此，发帖表单打开的表情符号选择器中，置顶表情符号可能看起来被重置（因为它使用新增的“置顶（通用）”设置）。
	要将发帖置顶表情符号恢复到更新前状态，请执行以下步骤。

	1. 打开“设置”菜单，选择“表情符号选择器”标签。
	2. 选择“置顶（通用）”标签。
	3. 点击“从回应设置覆盖”按钮，即可恢复更新前状态。

### General
- Feat: 邮箱验证可使用 verifymail.io (cherry-pick from https://github.com/TeamNijimiss/misskey/commit/971ba07a44550f68d2ba31c62066db2d43a0caed)
- Feat: 添加版主可清除用户头像或横幅图片的功能 (cherry-pick from https://github.com/TeamNijimiss/misskey/commit/e0eb5a752f6e5616d6312bb7c9790302f9dbff83)
- Feat: 添加使帖子从 TL 隐藏的关键词静音，即硬静音
- Enhance: 可拒绝指定域名的邮箱注册
- Enhance: 分配到公开角色时创建通知
- Enhance: 可设置多个头像装饰
- Enhance: 可微调头像装饰位置
- Enhance: 可分别设置关注/关注者关系的可见性 #12072
- Enhance: 更新本地化
- Enhance: 更新依赖
- Fix: 修复向 MFM `$[unixtime ]` 输入无效值时发生的各种错误

### Client
- Feat: 添加列出今天生日的已关注用户的小组件
- Feat: 可在屏幕上显示下雪效果
- Enhance: 为 MFM 动画元素（`tada`, `jelly`, `twitch`, `shake`, `spin`, `jump`, `bounce`, `rainbow`）添加 `delay` 选项
- Enhance: 隐藏被判断为敏感的网站缩略图
  - 判断网站是否敏感的机制不工作，因此不使用 summalyProxy 就无法生效。
- Enhance: 发帖表单使用与回应时相同的表情符号选择器 #12336 #12560
- Enhance: 可分别设置回应置顶表情符号和发帖输入用置顶表情符号 #12560
- Enhance: 增强表情符号自动补全 #12364
- Enhance: 恢复显示用户 Raw 数据的页面
- Enhance: 可在选择回应时播放声音
- Enhance: 可使用网盘文件作为声音
- Enhance: 在导航栏添加“清理缓存”项目
- Enhance: Share 页面完成发帖后，向父窗口（父框架）发送 postMessage
- Enhance: 在频道、摘录、页面、Play、图库添加复制 URL 的按钮 #11305
- Enhance: 帖子预览反映“隐藏内容”设置
- Enhance: 数据节省模式可减少代码高亮加载
- Enhance: 可单独设置数据节省模式的应用范围
	- 旧的数据节省模式设置会被重置
- Enhance: 可从时间线标签跳转到列表、天线、频道管理页面
- Enhance: 用户名、个人资料、公告、页面编辑页可使用 MFM 和表情符号自动补全
- Enhance: 个人资料、公告编辑页可显示 MFM 预览
- Enhance: 增加表情符号详情页面显示的信息
- Enhance: 可设置回应显示宽度限制
- Enhance: 支持 Unicode 15.0
- Enhance: 使用代码块高亮功能时必须显式指定语言
	- 在 MFM 中使用代码块时不再发生意外高亮
	- 相应地，若希望在 MFM 中使用代码高亮，必须显式指定语言
	（例: ` ```js ` → Javascript, ` ```ais ` → AiScript）
-	Enhance: 表情符号等自动补全中，按 Shift+Tab 可选择上一项
- Enhance: 频道有新帖子时显示徽标
- Enhance: 在声音设置中添加“不输出声音”“仅 Misskey 活跃时输出声音”
- Enhance: 可在管理页面设置不在热门话题中显示的标签
- Enhance: 表情符号选择器分类中包含“/”时，可按文件夹分组显示
- Fix: 修复“设置备份”中部分项目未包含在备份的问题
- Fix: 修复任务队列小组件未适应声音播放方式更改的问题 #12367
- Fix: 修复代码编辑器未正确显示的问题
- Fix: 修正个人资料“文件”中包含敏感图片时的设计
- Fix: 修复一次收到大量通知时通知声音失真的问题
- Fix: 不支持分享功能的浏览器隐藏分享按钮 #11305
- Fix: 修复通知分组设置更改后，重新加载前显示未改变的问题 #12470
- Fix: 修复频道名称较长时发帖表单布局错乱的问题
- Fix: 为提高安全性，禁用 AiScript 的 `Mk:apiExternal`
- Fix: 修复点击帖子中的表情符号并通过“回应”进行回应时未播放回应声音的问题
- Fix: 微调帖子回应的显示 #12650
- Fix: 修复 AiScript 的 `readline` 有时返回无效值的问题
- Fix: 修复仅含投票/图片的引用 RN 在通知栏被判定为普通 RN 的 bug
- Fix: 修复带 CW 的引用 RN 被视为普通 RN 的 bug。
- Fix: 修复“仅 1 张图片的媒体列表高度”设为“默认”以外值时，无法查看 CW 等处附件图片的 bug
- Fix: 修复 DeepL Translation 的 Pro account 开关未显示的问题
- Fix: 修复无法通过 twitter 嵌入卡片内链接打开目标的问题
- Fix: “始终保持设备屏幕开启”功能也可在 WebKit 浏览器生效
- Fix: 修复页面列表页在移动环境中布局错乱的问题
- Fix: 修复 MFM 注音中的文本未进行 nyaize 的问题

### Server
- Enhance: MFM `$[ruby ]` 可与其他软件联合
- Enhance: 启用 Meilisearch 的搜索考虑用户静音和屏蔽
- Enhance: 改善导入自定义表情符号时的行为
- Enhance: 尽可能更新 json-schema（用作 OpenAPI 返回值的 schema 定义） #12311
- Fix: 修复重新启用因时间经过而停用的天线时，服务器重启前状态未生效的问题 #12303
- Fix: 修复角色时间线未保存的问题
- Fix: 改善 api.json 生成逻辑 #12402
- Fix: 修复邀请码可重复使用的问题
- Fix: 修复特定条件下频道或用户帖子列表不再显示最新帖子的问题
- Fix: 修复访问未发布任何帖子的用户 Feed 时发生错误的问题
- Fix: 修复列表时间线中某些情况下静音未生效及频道帖子通过流传入的问题 #10443
- Fix: 修复“发现”中出现已静音用户的问题 #12383
- Fix: 修复 Social/Local/Home Timeline 中实例静音未生效的问题
- Fix: 修复用户帖子列表中实例静音未生效的问题
- Fix: 修复频道帖子列表中实例静音未生效的问题
- Fix: 修复“发现”在跨年时失效的问题
- Fix: 修复屏蔽账户后，自己用户页面的帖子仍显示给对方的问题
- Fix: 修正为版主不可查看管理日志
- Fix: 修正话题标签热门排除设置，使其立即生效
- Fix: 修复 HTTP Digest 标头算法部分仅可使用大写 "SHA-256" 的问题

## 2023.11.1

### Note
- 修复可接收到恶意第三方冒充远程用户所发任意活动的问题。详情请参阅 [GitHub security advisory](https://github.com/misskey-dev/misskey/security/advisories/GHSA-3f39-6537-3cgc)。

### General
- Feat: 管理员可从控制面板查询邮箱
- Enhance: 更新本地化
- Enhance: 更新依赖

### Client
- Enhance: 可在 MFM 中添加注音
	- 例: `$[ruby 三須木 みすき]`
- Enhance: 可在 MFM 中指定 UNIX 时间显示日期时间
	- 例: `$[unixtime 1701356400]`
- Enhance: 增强插件发生错误时的处理
- Enhance: 细微完善 UI
- Fix: 修复播放音效时，设备上正在播放的视频或音频停止的问题 #12339
- Fix: 修复切换 Deck 所显示频道的目标频道后未立即生效的问题 #12236
- Fix: 修复插件无法改写帖子显示的问题
- Fix: 修复头像装饰有时被裁切的问题
- Fix: 修复按“包含/不包含所有已关注用户的回复”按钮时确认未生效的问题
- Fix: 未登录时不显示“添加笔记” #12309
- Fix: 修复表情符号选择器搜索未更新的问题
- Fix: 修复特定条件下帖子未进行 nyaize 的问题

### Server
- Enhance: 可设置是否将 FTT 回退到数据库处理
- Fix: 卸载没有令牌的插件时不报错
- Fix: 即使启用发帖通知，直接帖子也不通知用户
- Fix: 修复用户时间线选择“帖子”时有时混入转发的问题 #12306
- Fix: 修复 LTL 在特定条件下混入频道帖子的问题
- Fix: ActivityPub: 修复附加信息的自定义表情符号未包含在用户信息 tag 中的问题
- Fix: 提高 ActivityPub 相关安全性
- Fix: 不允许回复私密帖子

## 2023.11.0

### Note
- 若使用低于 iOS 16.4 的版本，请更新至 iOS 16.4 以上

### General
- Feat: 头像装饰功能
	- 可在头像上叠加服务器提供的图片
	- 图片模板见: https://misskey-hub.net/brand-assets/
		- 建议将装饰最大范围限制在黄色区域内。
		- 建议图片尺寸为 512x512px。
- Feat: 在频道设置添加是否允许转发/引用转发的项目
- Enhance: 账户注册邮箱验证设置 30 分钟有效期
  - 有效期结束后，可重新使用注册时的邀请码。
  - 解决用户输入错误邮箱时邀请码失效的问题。
- Enhance: 可将所有已关注用户的回复加入 TL
- Enhance: 可显示未读通知数
- Enhance: 可创建不发送通知且无需确认的公告(silence)
- Enhance: 更新本地化
- Enhance: 更新依赖
- Change: 使用 CW 时不再允许注释为空

### Client
- Feat: 现在可从外部网站直接安装插件和主题
	- 需要外部网站实现支持。详情请参阅 Misskey Hub
	  https://misskey-hub.net/docs/for-developers/publish-on-your-website/
- Feat: 分组显示通知的选项（默认启用，可退出）
- Feat: 实现 Misskey 基础教程
- Feat: 可滑动重新加载时间线
	- PC 也可使用右上角按钮重新加载
- Enhance: 可禁用时间线自动更新
- Enhance: 代码语法高亮引擎改为 Shiki
  - 支持 AiScript 语法高亮
  - 在 MFM 中高亮 AiScript 时，请将代码块开头设为 ` ```is ` 或 ` ```aiscript `
- Enhance: 启用数据节省模式时停止播放动画头像
- Enhance: 删除插件时同时删除其使用的访问令牌
- Enhance: 插件使用 `Plugin:register_note_view_interruptor` 返回 null 代替 note 时，可隐藏帖子
- Enhance: 添加 AiScript 函数 `Mk:nyaize()`
- Enhance: 信息→工具 移至导航栏，作为独立的“工具”项目
- Enhance: 可点击帖子中的表情符号进行复制和回应
- Enhance: 其他细微完善
- Fix: 修复发帖表单切换用户未反映到预览的问题
- Fix: 修复用户页面 帖子 > 含文件 标签显示回复的问题
- Fix: 修复“搜索”MFM 中部分搜索关键词未正确识别的问题
- Fix: 修复部分语言导致 Misskey Web 崩溃的问题
- Fix: 修复频道创建、更新失败时未显示任何内容的问题 #11983
- Fix: 修复个人卡片 emoji 显示为电池的问题
- Fix: 修复可使用与标准主题相同 ID 安装主题的问题
- Fix: 修复表情符号选择器显示多个电池表情符号的问题 #12197
- Fix: 修复回应次数达到 11 以上时，提示中显示的回应数比实际多 1 的问题 #12174
- Fix: 修复静默状态下可选择公开可见性的问题 #12224
- Fix: In deck layout, replies option is not saved after refresh
- Fix: 修复已归档公告仍显示在控制面板的问题
- Note: 更新后声音相关设置会初始化

### Server
- Feat: Registry API 可由第三方使用
- Enhance: 可关闭 Redis 中 TL 缓存(FTT)
- Enhance: 改善取消关注频道或重新关注频道后，状态反映到时间线的间隔
- Enhance: 个人资料自我介绍中的 MFM 现在可联合
	- 对方必须使用 Misskey v2023.11.0 或以上版本
- Enhance: 提高获取频道时的性能
- Enhance: AP: 将 Application 类型账户视为 isBot
- Fix: 修复列表 TL 未包含自己的关注者可见帖子的问题
- Fix: 修复本地时间线未包含发帖者对自己帖子的回复的问题
- Fix: 修复已关注用户对未关注用户的 visibility: followers 帖子的回复通过流传入的问题
- Fix: 修复启用 Redis TL 缓存时 HTL/LTL/STL 有时为空的问题
- Fix: 修复 STL 获取未关注频道的问题
- Fix: 修复 `hashtags/trend` 无法从 Redis 获取热门信息时发生 Internal Server Error 的问题
- Fix: 修复重新加载或回溯 HTL 时未包含已关注频道帖子的问题 #11765 #12181
- Fix: 修复可转发转发的问题
- Fix: 修复删除访问令牌后有时无法获取通知的问题
- Fix: 修复自己的无收件人直接帖子未通过流传入的问题
- Fix: 修正从服务器端发送测试通知的功能
- Fix: 修复 GTL 的“显示转发”选项未生效的问题 #12233

## 2023.10.2

### General
- Feat: 天线可仅收集本地帖子
- Feat: 添加服务器静默功能
- Enhance: 添加默认将新关注用户的回复加入 TL 的选项
- Enhance: HTL/LTL/STL 可回溯到 2023.10.0 更新前
- Enhance: 关注/取消关注时，过去 HTL 中包含的帖子也会相应更新
- Enhance: 更新本地化
- Enhance: 更新依赖

### Client
- Enhance: 保存 TL 回复显示选项
- Enhance: 更直观地显示帖子已发布较长时间

### Server
- Enhance: 提高获取时间线时的性能
- Enhance: 提高流 API 性能
- Fix: 修复 users/notes 从 DB 读取时仅获取频道帖子的问题
- Fix: 修复控制面板设置项无法正确保存的问题
- Fix: 修复拥有管理员权限角色时有时仍无法使用部分 API 的问题
- Change: 即使用户 isCat 为 true，服务器也不再执行 nyaize
  - isCat 时建议由客户端执行 nyaize 处理

## 2023.10.1
### General
- Enhance: 可设置本地时间线、社交时间线是否包含回复

### Client
- Fix: 修复表情符号选择器中较宽的自定义表情符号被裁切的问题

### Server
- Fix: 修复已关注用户对自己帖子的回复未包含在时间线中的问题
- Fix: 修复 users/notes 有时包含敏感频道帖子的问题

## 2023.10.0
### NOTE
- 由于难以实现高质量实现，撤回 2023.9.2 引入的帖子编辑功能
- 更新后时间线将暂时重置
	- 也包括天线内的帖子
- 软静音设置改为保存在服务器而非客户端，因此更新后软静音设置将重置

### Changes
- API: users/notes、notes/local-timeline 不再支持指定 fileType
- API: 与其他 API 一样，notes/featured 的分页现在使用 untilId

### General
- Feat: 可按用户设置是否在时间线包含对其他用户的回复
- Feat: 可按用户列表内的成员设置是否在用户列表时间线包含对其他用户的回复
- Feat: 按用户显示精选
- Feat: 可指定隐私政策、运营者信息（Impressum）
	- 服务器注册时会要求同意隐私政策
- Feat: 时间线实时更新时可插入广告
	- 默认禁用
	- 可在控制面板设置频率。请参考运营中服务器的 TL 流速设置合适的值。
- Enhance: 合并软关键词静音与硬关键词静音
- Enhance: 增强管理日志功能
- Enhance: 更新本地化
- Enhance: 更新依赖
- Fix: 修复直接帖子可被转发的问题
- Fix: 修复用户列表 TL 包含频道帖子的问题

### Client
- Feat: 添加“文件详情”页面
	- 可放大预览网盘文件
	- 可显示附有该文件的帖子列表
- Enhance: 双因素认证备用码列表可作为文本文件下载
- Enhance: 视频播放的默认音量设为 30%
- Fix: 修复回应用户列表 UI 偶尔残留在左上角的问题

### Server
- Enhance: drive/files/attached-notes 支持分页
- Enhance: 大幅提高获取时间线时的性能
- Enhance: 大幅提高获取精选时的性能
- Enhance: 大幅提高获取热门话题标签时的性能
- Enhance: 提高大量 WebSocket 连接时的性能
- Enhance: 删除不必要的 PostgreSQL 索引以提高性能
- Fix: 修复为禁用联合的投票投票时，Update 仍投递到远程的问题
- Fix: 修复 nodeinfo 未设置 CORS 标头的问题
- Fix: 修复无法建立同类型 TL 的多个流连接的问题
- Fix: 修复天线 TL 有时分页到中途无法继续的问题
- Fix: 修复“仅含文件”的 TL 收到无文件的新帖的问题
- Fix: 修复进程无法结束或耗时过长的问题

## 2023.9.3
### General
- Enhance: 可通过角色设置是否允许使用帖子翻译功能

### Client
- Enhance: 在 AiScript 添加引用主机地址的常量 `SERVER_URL`
- Enhance: 增强管理日志功能
- Enhance: 更新本地化

### Server
- Fix: 修复 Redis 残留旧版缓存时，在缓存失效前无法收到通知的问题
- Fix: 修正向后兼容性

## 2023.9.2

### General
- Feat: 可编辑帖子
	- 可通过角色设置是否允许编辑
- Feat: 每类通知可选择接收来源：所有人/仅已关注用户/仅关注者/仅互相关注/仅指定列表成员/不接收
- Enhance: 添加从时间线排除 Renote 的选项
- Enhance: 用户页面帖子列表可排除 Renote
- Enhance: 添加时间线仅显示附有文件的帖子的选项
- Enhance: 增强管理日志功能
- Enhance: 更新依赖
- Enhance: 更新本地化

### Client
- Enhance: Plugin:register_post_form_action 可用于获取和更改 CW
- Enhance: admin/ad/list 可筛选正在展示的广告
- Enhance: 为 AiScript 添加调用远程服务器 API 的函数（`Mk:apiExternal`）

### Server
- Enhance: 可写出 Master 进程的 PID
- Enhance: admin/ad/create 返回响应 200 及已设置的广告信息

## 2023.9.1

### General
- Enhance: 增强管理日志功能

### Client
- Fix: 修复帖子菜单的“详情”按钮在登录/退出状态下显示不一致的问题

### Server
- Fix: 修复公告分页未生效的问题
- Fix: 修复切换“用户新帖”通知设置时发生服务器内部错误的问题

## 2023.9.0

### Note
- 使用 meilisearch 时需要 v1.2 以上版本

### General
- Feat: 支持 OAuth 2.0
- Feat: 增强公告功能
	- 可创建用户个人公告
	- 可将公告显示为横幅或对话框
	- 可设置公告图标
- Feat: 现在可将频道标记为敏感
	- 敏感频道 Note 的 ReNote 默认进入 Home TL
	- 敏感频道帖子不显示在用户个人资料中
- Feat: 现在可生成双因素认证备用码
	- ref. https://github.com/MisskeyIO/misskey/pull/121
- Feat: 双因素认证支持通行密钥
- Feat: 可在指定用户发帖时通知
- Feat: 个人资料链接验证
- Feat: 管理日志功能
- Feat: 可测试通知
- Feat: 可设置 PWA 图标
- Enhance: 可设置服务器名称简称
- Enhance: 为天线接收来源添加排除指定用户的选项
- Enhance: 增强设置双因素认证时的安全性
	- 执行需要密码的操作时，若已启用双因素认证，也需要输入验证码
- Enhance: 可覆盖 manifest.json
- Enhance: 更新依赖
- Enhance: 更新本地化

### Client
- Feat: 可将任意用户列表置顶在时间线页面
	- 可从设置->客户端设置->常规进行设置
- Feat: 可在 Play 中直接嵌入发帖表单(`Ui:C:postForm`)
- Feat: 添加防止客户端运行时设备屏幕自动关闭的选项
- Feat: 添加新成就
- Enhance: 在帖子详情页添加转发列表、回应列表标签
	- 帖子菜单不再包含这些项目
- Enhance: 添加突出显示敏感媒体的设置
- Enhance: 可在个人资料显示用户创建的 Play 列表
- Enhance: 改善菜单开关行为
- Enhance: 将表情符号选择器搜索结果数量增加至 100
- Enhance: 保存发帖表单预览的显示状态
- Enhance: 可在用户菜单用开关将用户加入/移出用户列表
- Enhance: 改善自己所作回应的设计
- Enhance: 为帖子搜索添加仅搜索本地的选项
- Enhance: 可举报 Renote 本身
- Enhance: 增强数据节省模式
- Enhance: 可用管理员权限删除 Renote
- Enhance: 即使禁用动态 MFM，也可使用 `$[rainbow ]` 语法
- Enhance: 可从 API 控制台发布用于操作 Play 的 API Token
- Enhance: 可将回应显示尺寸调得更大
- Enhance: 将 AiScript 更新至 0.16.0
- Enhance: 取消从 AiScript 调用 Misskey 服务器 API 的限制
- Enhance: AiScript 可通过 `LOCALE` 获取当前设置语言
- Enhance: Mk:api 失败时返回错误类型值（AiScript 0.16.0 新增）
- Enhance: Scratchpad 中 Async: 系列函数、按钮回调等错误也会显示对话框（实验性，因此尚未在 Play 等处实现）
- Enhance: 提高帖子详情页面加载性能
- Enhance: 改善时间线中选择列表/天线时的性能
- Enhance: 可本地化“Moderation note”“Add moderation note”
- Enhance: 可确认、复制插件源码
- Enhance: 细微调整设计
- Fix: 修复服务器信息页面(`/instance-info/{domain}`)无法屏蔽的问题
- Fix: 修复点击或轻触未读公告的“知道了”后，该按钮未立即消失的问题
- Fix: 修复 iOS 旋转屏幕时文字尺寸改变的问题
- Fix: word mute for sub note is not applied
- Fix: 修复时间线向下滚动、前往帖子页面再返回后丢失原滚动位置的问题
- Fix: 修复安装 Misskey 插件时 AiScript 版本检查不支持 0.14.0 以上版本的问题
- Fix: 修复向其他服务器用户“发送消息”时初始文字中的提及不正确的问题
- Fix: 修复部分环境无法打开 Misskey Web 的问题
- Fix: 修复无法查看插件权限列表的问题
- Fix: 修复多层菜单轻触时间较短时有时未正常工作的问题
- Fix: 修复关闭动画时手机无法选择子菜单的问题
- Fix: 修复抽屉菜单鼠标悬停父菜单项时仍显示子菜单的问题
- Fix: 修复 AiScript 的 Mk:api 可与外部通信的问题

### Server
- Change: cacheRemoteFiles 初始值设为 false
- Enhance: 改善上传文件等操作中修正文件扩展名函数(correctFilename)的行为
- Enhance: Webhook 载荷包含服务器 url
- Enhance: Webhook 设置中的 secret 可留空
- Enhance: 可设置自动停用未使用的天线
- Enhance: 支持 nodeinfo 2.1
- Enhance: 提高获取对自己的提及列表时的性能
- Enhance: 在 Docker 环境使用 jemalloc 减少内存使用量
- Enhance: 新增 ID 生成方式 aidx，并设为默认
- Enhance: Add address bind config option (outgoingAddress)
- Fix: 修复指定 MK_ONLY_SERVER 选项时崩溃的问题
- Fix: 修复 notes/reactions 分页未生效的问题
- Fix: 帖子搜索 `notes/search` 指定 host 时反映到搜索结果
- Fix: 修复无法查询部分 featured note 的问题
- Fix: 修复通过 api 获取 user list timeline 时 mute 未生效的问题
- Fix: 修复可绕过任务队列管理页面认证的问题
- Fix: 修正部分服务器内部错误，使其不返回堆栈跟踪
- Fix: 修复无法关注部分远程用户的问题

## 13.14.2

### Client
- 列表 TL 添加、删除用户时，不再初始化 TL
- 将获取 URL 的变量改为函数　CURRENT_URL -> Mk:url()
- Fix: 修复移动显示时页面底部被导航栏遮挡的问题
- Fix: 修复部分模态对话框无法滚动的问题
- Fix: Selecting all emojis in Custom emoji is impossible
- Fix: 修复 PhotoSwipe 导致的内存泄漏

### Server
- Fix: 修复 API offset 损坏导致“加载更多”无法加载更多的问题
- Fix: 修复外部服务器帖子有时未显示在时间线的问题

## 13.14.1

### General
- 改善邀请功能
  * 现在可查看过去发布的邀请码
  * 可按角色设置邀请码发布数量限制、限制时间范围和有效期
  * 可查看创建和使用邀请码的用户
- 角色限时分配给用户时，可在用户管理页面确认截止时间
- 可禁用 identicon 生成以提高性能
- 可禁用服务器机器信息公开以提高性能

### Client
- 可从 deck UI 列菜单打开天线和列表编辑页面
- 可在网盘文件菜单裁剪图片
- 可像视频一样方便地隐藏图片
- Enhance: 帖子嵌入可显示多张图片和视频
- 不保留原始图片上传时，以 webp 上传（Safari 除外）
- 启用简略显示已看过 Renote 时，省略自己 note 的 renote
- 使用开发者模式时，也可复制文件夹和文件的 ID
- 通过“加载更多”展开引用目标后，可用“关闭”折叠
- 添加复制个人资料 URL 的按钮 #11190
- 可用 `CURRENT_URL` 获取当前显示的 URL(AiScript)
- 在用户 ContextMenu 添加“加入天线”按钮
- 打开未关注或收藏的频道时，显示概览页面
- 轻触图片查看器时，像鼠标点击一样关闭查看器
- 在离线页面添加重新加载按钮
- Renote 时应用默认可见性设置
- 添加 Deck 访问非根页面时不以简易 UI 显示的设置
- 可在角色设置页面确认角色 ID
- 改善显示上下文菜单时的性能
- 改善关注/关注者不公开时的显示
- 正文含 MFM 时自动折叠的功能，也应用到回复对象和引用 RN
  - position 不再包含在内
- 将 AiScript 更新至 0.15.0
- Fix: 修复服务器指标倾斜 90 度的问题
- Fix: 修复未登录访问需要凭据的页面时发生错误的问题
- Fix: 修复在 sparkle 中放入链接后无法点击的问题
- Fix: 修复 ZenUI 弹出框显示位置不正确的问题
- Fix: 修复页面跳转未保留滚动位置的问题
- Fix: 修复文件夹分页未生效的问题 #11180
- Fix: 修复发布长文时预览超出屏幕的问题
- Fix: 修复系统字体设置未正确生效的问题
- Fix: 修复投票结束时推送通知未正确显示的问题
- Fix: 不仅 MasterVolume 为 0，各通知音量设置为 0 时也不执行 HTMLAudioElement.play

### Server
- 减少 JSON.parse 次数以提高流性能
- 互斥加载 nsfwjs 模型，避免重复加载增加内存使用量
- 提高联合投递任务的性能（调整锁机制、利用 Redis 缓存）
- 减少 featured 帖子的 signedGet 次数
- 将 ActivityPub 签名密钥长度改为 2048bit，提高性能（仅新账户）
- 添加仅禁用远程服务器敏感文件缓存的选项
- 可设置在 Meilisearch 中 Index 的帖子范围
- Export notes with file detail
- Add unix socket support
- 可在配置文件指定 ioredis 的所有选项
- Fix: 修复导出的自定义表情符号 zip 较大时无法读取的问题
- Fix: 修复有时向远程服务器发送无意义 ActivityPub 投递的问题
- Fix: Remove Meilisearch index when notes are deleted
- Fix: 修正非英语环境的 PostgreSQL 错误处理
- Fix: 修正实例图标为 base64 时的行为
- Fix: 修复解析指向本地 `Person` 的 `acct` URI 时的 bug
- Fix: 修复已停用天线有时未重新启用的问题

## 13.13.2

### General
- 服务器管理员可设置错误或项目不存在等情况下的图标图片
- 可将已分配角色的用户列表设为不公开
- 由于服务器负担极高，移除用户统计显示功能

### Client
- Fix: 标签页处于后台时也不再断开 stream

### Server
- Fix: 防止缓存持续堆积

## 13.13.1

### Client
- Fix: 标签页活跃期间不再断开 stream

### Server
- Fix: 修复 api/meta 发生 `TypeError: JSON5.parse is not a function` 错误的问题

## 13.13.0

### General
- 可按自定义表情符号设置能够将其用作回应的角色
- 可按自定义表情符号设置是否联合
- 可按自定义表情符号设置敏感标记
- 可设置不接受敏感自定义表情符号回应
- 不再将时间线是否包含已关注用户对他人的回复的设置保存在账户中
	- 今后在 API 调用和流连接时设置
- 现在可公开列表

### Client
- 取消/更改回应时显示确认对话框
- 添加开发者模式
- 将 AiScript 更新至 0.13.3
- 使用 Deck UI 时，访问 `/` 以外页面将用 Zen UI 显示
	- 解决未放置主列时的问题
- 在话题标签帖子列表页添加用该标签发帖的按钮
- 在账户初始设置向导添加返回按钮
- 在账户初始设置向导添加稍后按钮
- 改善服务器自定义表情符号种类较多时的性能
- Fix: 修正 URL 预览无法获取信息时的行为
- Fix: 修正 Safari、Firefox 注册时将邮箱保存到密码管理器的行为
- Fix: 修复角色时间线被禁用时仍收到帖子的问题
- Fix: 修复角色时间线收到所有帖子的问题
- Fix: 修复“管理访问令牌”页面未显示应用信息的问题
- Fix: 修复 Firefox 中表情符号选择器的 Tab 键焦点问题
- Fix: 修复关注按钮在某些主题配色下难以辨认的问题
  - 新增属性 `fgOnWhite`

### Server
- 将 bull 升级至 bull-mq，改善任务队列性能
- 改善流性能
- Fix: 访问已停用天线时重新启用
- Fix: 修复公告图片 URL 无法清空的问题
- Fix: 修复 i/notifications 的 sinceId 未生效的问题
- Fix: 修复无法取消 page 置顶的问题

## 13.12.2

## NOTE
Meilisearch 设置现在需要 `index`。建议使用 Misskey 服务器的主机名作为值（仅可用字母、连字符、下划线）。例: `misskey-io`
此前创建的 `notes` 索引需要重命名为 `<index名>---notes`。例: `misskey-io---notes`

### General
- 添加减少所发内容被 AI 学习的选项

### Client
- 可指定用户搜索帖子
- 在账户初始设置向导添加隐私设置
- 在留存率图表添加折线图
- Fix: 修复启用模糊效果时负担过高的问题
- Fix: 修复 Page 图片块无法设置图片的问题
- Fix: 修复颜色条未显示在回复上的问题
- Fix: 修复频道内搜索框行为异常的问题
- Fix: 修正留存图表渲染
- Fix: 修复回应效果渲染问题

### Server
- 注册敏感词时可使用 And、正则表达式。
- Fix: 修复多个 Misskey 服务器无法使用同一 Meilisearch 服务器的问题

## 13.12.1

### Client
- 调整个人资料页面中的管理笔记显示
- Fix: 修复部分对话框未显示的问题
- Fix: 修复 MkUserInfo 的关注按钮位置异常的问题

### Server
- Fix: 修复远程服务器信息无法更新的问题
- Fix: 修复未经过 13.11 就更新到 13.12 时，用户个人资料相关图片丢失的问题

## 13.12.0

### NOTE
- 需要 Node.js 18.16.0 以上版本

### General
- 支持账户迁移（转移关注者）
- 现在可使用 Meilisearch 进行全文搜索
  * “仅关注者”帖子不会显示在搜索结果中。
- 添加服务器规则功能，可在注册前向用户显示简短规则
- 用户个人笔记功能
  * 可为用户添加仅自己可见的笔记。
    （也可为自己添加笔记。）
  * 可从用户菜单添加。
    （桌面显示时也可从 username 右侧按钮添加）
- 现在可为频道设置颜色。各帖子会显示所设颜色的指示条。
- 现在可归档频道。
	* 归档后不再显示在频道列表或搜索结果中，也无法新增发帖。
- 现在可导出、导入天线
- 现在可按角色选择是否显示角色时间线。
	* 默认关闭，如要显示角色时间线请开启。
- 为角色添加强制标记 NSFW 的策略
	* 请注意，已上传文件不会变为 NSFW。
- 现在也可从用户个人资料页面查看和编辑管理笔记。
- 现在可为多个自定义表情符号批量设置许可证。
- 管理员可设置保留用户名。
- Fix: 修复关注请求通知残留的问题

### Client
- 创建账户时显示初始设置向导
- 可在频道内搜索
- 频道搜索可获取、显示全部频道
- 可自定义通知显示
- 可从网盘文件列表直接发帖
- 可从帖子菜单查看 Renote 用户列表
- 控制面板自定义表情符号页面和 about 的自定义表情符号搜索输入框，可通过如 `:emojiname1::emojiname2:` 的方式搜索表情符号
  * 可从表情符号选择器输入
- 添加数据节省模式
  * 所有图片将以隐藏状态显示
- 标记为敏感的图片即使显示，也能看出其敏感状态
- 版主可直接在帖子附件图片上设置 NSFW
- 仅 1 张图片的媒体列表根据图片将宽高比调整为纵向
- 个人资料设置的“附加信息”项目可删除、排序
- 添加新成就
- 将 AiScript 更新至 0.13.2
- Fix: 修复 AiScript API 的 Mk:dialog 没有返回值的问题，使其返回 NULL
- Fix: 修复非 1:1 图片的回应通知徽标偏左或偏上，将其居中
- Fix: 修复悬停回应时用户列表中的猫耳被裁切的问题
- Fix: 修复 NSFW 媒体上显示的“加载更多”按钮难以按下的问题

### Server
- channel/search 的 query 为空时，返回所有频道
- 可通过环境变量 MISSKEY_CONFIG_YML 将配置文件从 default.yml 更改为其他文件
- Fix: 修复有时无法获取其他服务器信息的问题
- Fix: 修复导出数据的扩展名变为 unknown 的问题
- Fix: 修复解析 Content-Disposition 发生错误时下载无法完成的问题
- Fix: API: 修复 i/update 的 avatarId、bannerId 传入 null 时图片未重置的问题
- Fix: 修复 .wav、.flac 无法播放的问题（仅对新上传文件生效）
- Fix: 修复已冻结用户包含在部分 API 响应中的问题
- Fix: 内存使用量由 `used - buffers - cached` 改为用 `total - available` 计算（部分环境此前无法正确测量）

## 13.11.3

### General
- 添加仅显示具有指定角色用户帖子的角色时间线
	- 也可添加为 Deck 列
- 改善自定义表情符号相关功能
  * 帖子等包含的 emojis（populateEmoji 结果）指向原始 URL，而非经过代理的 URL
  * MFM 指定 x3/x4 或 scale.x/y 为 2.5 以上时，使用原始质量表情符号
- 修复有时无法使用自定义表情符号回应的问题

### Client
- 修复频道置顶帖子顺序不正确的问题

### Server
- 对导入关注等大量关注操作进行排队 #10544 @nmkj-io
- 改善 Misskey Web 的服务器端错误页面
- 记录 Misskey Web 服务器端错误日志
- 改善创建帖子时加入天线的性能
- 使天线和角色 TL 的 until/since 属性生效

## 13.11.2

### Note
- 从 13.11.0 或 13.11.1 更新到 13.11.2 以上时，需要清除 Redis 中自定义表情符号缓存（参阅 https://github.com/misskey-dev/misskey/issues/10502#issuecomment-1502790755 ）

### General
- 添加频道搜索页面

### Client
- 添加始终可查看广告的选项
- 修复用户页面图片列表未显示的问题
- 修复 webhook、关联应用列表重复显示内容的问题
- 修复 iPhone 表情符号选择器布局错乱的问题
- 修复 iPhone 小组件抽屉中“编辑小组件”难以按下的问题
- 调整发帖表单设计
- 修复图库热门帖子无限分页的问题

### Server
- 添加 channels/search Endpoint API
- API 参数大小上限由 32kb 放宽至 1mb
- 改善发送推送通知时的性能
- 修复本地自定义表情符号缓存未生效的问题
- 修复天线帖子、频道帖子、通知有时无法正常创建的问题
- 修复流 LTL 频道在服务器端记录错误日志的问题

### Service Worker
- 恢复“通知标为已读时删除推送通知”
  * 更改“推送通知已更新”的行为（显示主机和版本，不再在一段时间后删除）
- 推送通知支持获得成就 (achievementEarned)
- 修正通过推送通知操作打开现有客户端发帖表单时的行为
- 关闭多个推送通知时，不再按通知数量调用 notifications/mark-all-as-read

## 13.11.1

### General
- 频道帖子可向过去回溯

### Client
- 调整 PWA 中表情符号选择器位置，避免与 Home bar 重叠
- 修复列表管理页面无限加载列表的问题
- 修复自己的摘录无限加载的问题
- 修复频道收藏无限加载的问题
- 修复发现中的本地用户（置顶）无限生成的问题
- 修复无法新建频道的问题
- 修复用户预览未显示的问题

### Server
- 修复加载通知有时发生错误的问题
- 修复有时无法回应的问题
- 修复 ID 设为 aid 以外方式时的问题
- 修复联合实例有时意外停止全部投递的问题

## 13.11.0

### NOTE
- 此版本开始需要 Redis 7.x。
- 更新后会重置全部通知和天线帖子。

### General
- 可收藏频道
  - 时间线中的天线选择等处会显示收藏天线，而非已关注天线。要收藏频道，请在对应频道页面→概览点击 ⭐️ 按钮。
- 可在频道置顶帖子

### Client
- 改善发帖表单设计
- 搜索页面输入 URL 时，行为与查询相同
- 添加放大显示帖子回应的选项
- 图库列表像媒体显示一样反映 NSFW 设置（悬停显示）
- 使对象存储设置页面更易理解
- 避免注册时广告、公告重复增殖
-　更改启用“喵啊啊啊啊啊啊啊啊啊啊啊啊啊！！！！！！！！！！！！” (`isCat`) 时头像猫耳的行为
  - “在 UI 使用模糊效果” (`useBlurEffect`) 将启用以下行为
	  - 用模糊遮罩显示头像内部的猫耳部分，使其更像猫耳
	- 开启“减少 UI 动画” (`reduceAnimation`) 后不可抚摸猫耳
- Add Minimizing ("folding") of windows
- 添加“数据节省”模式
- 修复隐藏非 NSFW 媒体时仍显示“敏感内容”的问题

### Server
- 支持 PostgreSQL 副本
	- 可在配置文件的 `dbReplications` 和 `dbSlaves` 中设置
- 可将事件用 Redis 分离到另一台服务器
- 可将任务队列用 Redis 分离到另一台服务器
- 提高服务器整体性能
- 提高创建帖子时的性能
- 提高获取天线时间线时的性能
- 提高获取频道时间线时的性能
- 提高通知整体性能
- 修复 webhook 以 content-type text/plain;charset=UTF-8 发送的问题

## 13.10.3

### Changes
- 必须指定对象存储区域
  - 无区域要求的服务请设置 us-east-1
  - 值为空时尝试使用配置文件或环境变量
    - e.g. ~/aws/config, AWS_REGION

### General
- 为条件角色添加“发帖数不高于～”“发帖数不低于～”条件
- 将不支持回应的 AP 实现发送的 Like 活动由解释为 👍 改为 ♥

### Client
- 可将摘录按钮加入帖子操作
- 修复敏感词列表显示置顶用户 ID 的问题

### Server
- 添加禁用远程用户图表生成的选项
- 添加禁用远程服务器图表生成的选项
- 网盘图表仅为本地用户生成
- 修复可创建空天线的问题

## 13.10.2

### Server
- 修复编辑表情符号后有时无法保存的问题

### Client
- 修复网盘文件菜单未正常工作的问题

## 13.10.1

### Client
- 修复按 Misskey Play 的 Play 按钮时发生错误的问题

## 13.10.0

### General
- 可按用户静音 Renote
- 可按帖子设置是否接受表情符号回应
- 可收藏摘录
- 可通过角色控制是否允许使用帖子搜索（默认关闭）
- 可设置角色排序
- 可为自定义表情符号添加许可证信息
- 可将含指定字符串帖子的可见性设为首页
- 未使用天线会自动停止

### Client
- 可从设置确认自己的角色
- 添加广告列表页面
- 添加网盘清理工具
- 创建 DM 时也包含提及
- 改善关注请求按钮设计
- 可设置便签小组件高度
- 分离输入并获取 AP 对象的功能与用户/帖子搜索功能
- 可在导航栏添加“个人资料”项目
- 可通过拖放自定义导航栏
- 可一键重试任务队列
- 将 AiScript 更新至 0.13.1
- 可预览支持 oEmbed 的网站
	- 通过 oEmbed 加载 YouTube，点击预览的分享按钮时显示 OS 分享页面
	- （存在 [Firefox 打开 Spotify 预览时只能播放预览长度而非完整版的问题](https://bugzilla.mozilla.org/show_bug.cgi?id=1792395) ）
	- （浏览器已缓存的链接仍使用此前预览行为。此时请清除浏览器缓存再试。）
- 修复无法删除个人资料所设信息的问题
- 修复角色禁用广告后 admin/ads 未显示预览的问题
- 修复访问 /api-console 页面返回 404 的问题
- 修复 Safari 有多个插件时未正确加载的问题
- 修复 Bookwyrm 用户个人资料页面点击“在远程显示”没有反应的问题
- 修正未登录时“关于 Misskey”的显示
- 修复 PC 版连续点击“设置”“控制面板”链接 2 次以上时显示空白页面的问题

### Server
- 恢复 OpenAPI 端点
- 服务器端将 WebP/AVIF/JPEG 的 web 公开图片转换为 WebP 而非 JPEG
- 为动画图片生成缩略图
- 扩大活跃用户数图表的记录上限
- 将 Play 源码字符数上限扩大为 2 倍
- 目标服务器返回 410 Gone 时自动停止投递
- 将 avatarBlurHash/bannerBlurHash 的类型限制为 string
- 改善获取时间线时的性能
- SMTP Login id length is too short
- 修复通过 API 将 `visibility` 设为 `followers` 后 renote，在联合和删除时发生的问题
- 修复从 AWS S3 删除文件发生 NoSuchKey 错误后无法继续的问题
- 修复设置 `disableCache: true` 时表情符号管理操作发生错误的问题
- 修复留存分析有时未正常工作的问题
- 修正为不允许创建空天线
- 修复特定条件下无法查看举报的问题
- 修复表情符号名称可使用任意字符的问题

## 13.9.2 (2023/03/06)

### Improvements
- 在摘录、频道页面添加分享按钮
- 添加频道时间线顶部是否显示发帖表单的选项
- 从浏览器媒体代理(/proxy)保存文件时，尽量保留原始文件名
- 网盘“从 URL 上传”时，若 content-disposition 含 filename，则以其为文件名
- 使本地和远程 Identicon 相同
  - 此前 Identicon 的图片会改变
- 改善服务器性能

### Bugfixes
- 修复角色权限中无法立即设置“普通用户”角色的问题
- 适当换行显示用户页面徽章 @arrow2nd
- fix(client): 修复发现中的角色列表包含条件角色的问题
- 修复 macOS 中 Dev Container 无法工作的问题 @RyotaK

## 13.9.1 (2023/03/03)

### Bugfixes
- 修复帖子附件文件有时未显示的问题

## 13.9.0 (2023/03/03)

### Improvements
- 限时角色
- 天线也搜索 CW
- 添加仅悬停时显示帖子操作的选项
- 添加声音
- enhance(client): MFM 含 x2、scale、position 时折叠帖子
- 改善服务器性能

### Bugfixes
- 修复使用外部媒体代理时无法裁剪头像的问题
- fix(server): 修复更新邮箱时验证未正确执行的问题
- fix(server): 修复频道静音未正确工作的问题
- 修复推送通知无法显示自定义表情符号回应的问题

## 13.8.1 (2023/02/26)

### Bugfixes
- 修复移动端未显示抽屉菜单的问题

## 13.8.0 (2023/02/26)

### Improvements
- 频道内精选
- 改善首页时间线性能
- 改善 renote 时的显示
- 后台经过一定时间后不再更新分页项目
- enhance(client): 使 MkUrlPreview 关闭按钮更易看清
- Add dialog to remove follower
- enhance(client): improve clip menu ux
- 合并搜索页面
- enhance(client): 可从帖子菜单打开用户菜单
- 显示 photoswipe 时执行返回操作不再回到前一页面

### Bugfixes
- 修复 Windows 环境使用 swc 时无法正确构建的问题
- fix(client): 修复 Android Chrome 无法安装为 PWA 的问题
- 未知用户被 deleteActor 时跳过处理
- fix(server): notes/create 中 fileIds 与找到文件数量不同时返回错误
- fix(server): 修复 notes/create 验证未生效的问题
- fix(server): 不返回错误堆栈跟踪

## 13.7.5 (2023/02/24)

### Note
从 13.7.0 以前直接更新到此版本时，全部通知**不会被删除。**

### Improvements
- 为避免混淆，将可见性“仅本地”选项名称改为“不联合”
- Frontend: 手机、平板不再自动聚焦频道发帖表单

### Bugfixes
- 修复全部通知被删除的问题

## 13.7.3 (2023/02/23)

### Note
~~从 13.7.0 以前直接更新到此版本时，全部通知**不会被删除。**~~

### Improvements

### Bugfixes
- Client: 修复“清理缓存”后本地自定义表情符号不再显示的问题
- Client: 修复通知设置页面中此前已启用群组邀请时，通知显示失败的问题
- Client: 修复通知设置页面残留旧开关的问题

## 13.7.2 (2023/02/23)

### Note
从 13.7.0 以前更新时，全部通知将被删除。

### Improvements
- enhance: make pwa icon maskable
- chore(client): tweak custom emoji size

### Bugfixes
- 修复迁移有时失败的问题

## 13.7.1 (2023/02/23)

### Improvements
- pnpm build 使用 swc

### Bugfixes
- 修复 NODE_ENV=production 时无法构建的问题

## 13.7.0 (2023/02/22)

### Changes
- 移除聊天功能

### Improvements
- Server: URL 预览（summaly）通过代理
- Client: 改善 2FA 设置 UI
- 可更改安全密钥名称
- enhance(client): add quiz preset for play
- 可设置广告开始时间
- 可在发现中查看公开角色列表及成员
- enhance(client): MFM 含 x3、x4 时折叠帖子
- enhance(client): make possible to reload page of window

### Bugfixes
- 修复用户搜索对话框无法仅搜索本地用户的问题
- fix(client): 修复 MkHeader 及 Deck 列选择频道列表时最多仅显示 5 个的问题
- 管理页面广告可显示 10 个以上
- 修复 Moderation note 无法保存的问题
- 修复用户话题标签搜索未生效的问题

## 13.6.1 (2023/02/12)

### Improvements
- 减少动画设置启用时，禁用 MkPageHeader 标签动画
- Backend: 添加标头，避免 activitypub 信息被 cors 阻止
- enhance: 速率限制可设为 0%
- 可在频道内 Renote

### Bugfixes
- Client: 修复用户页面无法查看活动的问题

## 13.6.0 (2023/02/11)

### Improvements
- 全面更改 MkPageHeader
  * 移动端页头分为上下两部分，下方显示标签
  * iconOnly 标签激活时显示标签标题
  * 主时间线不显示标题
  * 移动端主时间线点击左上角头像时打开账户菜单
- 将用户页面帖子列表分离为标签
- 条件角色也可显示为徽章
- enhance(client): 可更方便地分配角色
- enhance(client): 简略显示已看过帖子的 Renote
- enhance(client): 发布可能造成打扰的帖子前显示警告
- 改善回应数量较多时的显示
- 将部分 MFM 语法设为 opt-out

### Bugfixes
- Client: 避免用户页面标签几乎不可见

## 13.5.6 (2023/02/10)

### Improvements
- 未登录访问 MiAuth 时显示其为 MiAuth
- 更新 /auth/ UI
- 调整同意使用条款的 UI
- 使裁剪时的问题更易理解

### Bugfixes
- fix: prevent clipping audio plyr's tooltip

## 13.5.4 (2023/02/09)

### Improvements
- Server: UI HTML（帖子等特殊页面除外）缓存时间由 15 秒改为 30 秒
- 放宽 i/notifications 速率限制

### Bugfixes
- fix(client): validate url to improve security
- fix(client): 修复 date 初始值有时未正确设置的问题

## 13.5.3 (2023/02/09)

### Improvements
- Client: 在 Deck 添加频道列

## 13.5.2 (2023/02/08)

### Changes
- Revert: perf(client): do not render custom emojis in user names

### Bugfixes
- Client: register_note_view_interruptor not working
- Client: 修复无法重新生成登录令牌的问题

## 13.5.0 (2023/02/08)

### Changes
- perf(client): do not render custom emojis in user names

### Improvements
- Client: 将 disableShowingAnimatedImages 默认值设为 prefers-reduced-motion
- enhance(client): tweak medialist style

### Bugfixes
- fix docker health check
- Client: 修复 MkEmojiPicker 中 Chrome 搜索对话框确认输入法转换时直接进行搜索的问题
- fix(mfm): default degree not used in rotate
- fix(server): validate urls from ap to improve security

## 13.4.0 (2023/02/05)

### Improvements
- 可为角色设置图标并显示在用户名旁
- feat: timeline page for non-login users
- 调整“纯属幸运”成就的获取概率
- Add Thai language support

### Bugfixes
- fix(server): 修复收藏自己的帖子也会获得成就的问题
- fix(server): clean up file in FileServer
- fix(server): Deny UNIX domain socket
- fix(server): validate filename and emoji name to improve security
- fix(client): validate input response in aiscript
- fix(client): add webhook delete button
- fix(client): tweak notification style
- fix(client): 换行显示行内代码

## 13.3.3 (2023/02/04)

### Bugfixes
- Server: improve security

## 13.3.2 (2023/02/04)

### Improvements
- 增强外部媒体代理支持
  创建外部媒体代理的 Fastify 实现
  https://github.com/misskey-dev/media-proxy
- Server: improve performance

### Bugfixes
- Client: validate urls to improve security

## 13.3.1 (2023/02/04)

### Bugfixes
- Client: 修复自定义表情符号未应用“不播放动画图片”设置的问题
- Client: 修复自动补全中 Unicode 表情符号被显示为自定义表情符号的问题
- Client: Fix Vue-plyr CORS issue
- Client: validate urls to improve security

## 13.3.0 (2023/02/03)
### Changes
- 移除 twitter/github/discord 关联功能
- 移除各话题标签图表
- 移除 syslog 支持

### Improvements
- 角色启用隐藏广告时，从一开始就隐藏广告

## 13.2.6 (2023/02/01)
### Changes
- 将 docker-compose.yml 改为 docker-compose.yml.example。请复制为 docker-compose.yml 后使用。

### Improvements
- 改善表情符号选择器性能
- 将 AiScript 更新至 0.12.4

### Bugfixes
- Server: 修复无法与中继通信的问题
- Client: 使用 classic 模式时，若因 window 尺寸改为 default，在 window 尺寸恢复后改回 classic #9669
- Client: 修复 Chrome 搜索对话框确认输入法转换时直接进行搜索的问题

## 13.2.4 (2023/01/27)
### Improvements
- 改善远程自定义表情符号显示性能
- Default to `animation: false` when prefers-reduced-motion is set
- 回应历史公开时，未登录也可显示
- tweak blur setting
- tweak custom emoji cache

### Bugfixes
- fix aggregation of retention
- 修复仪表盘未显示在线用户数的问题
- 修复通知中的关注请求、关注按钮消失的问题

## 13.2.3 (2023/01/26)
### Improvements
- 实时反映自定义表情符号更新

### Bugfixes
- turnstile-failed: missing-input-secret

## 13.2.2 (2023/01/25)
### Improvements
- 改善服务器性能

### Bugfixes
- 修复登录时有时应用错误速率限制的问题
- 修复 MFM 的 position、rotate、scale 无法使用小数的问题

## 13.2.1 (2023/01/24)
### Improvements
- 调整设计
- 改善服务器性能

## 13.2.0 (2023/01/23)

### Improvements
- 恢复 onlyServer / onlyQueue 选项
- 查看他人成就时不显示获取条件
- 启用减少动画选项时禁用回应动画
- 改善自定义表情符号列表性能

### Bugfixes
- Aiscript: button is not defined

## 13.1.7 (2023/01/22)

### Improvements
- 添加新成就
- 在 MFM 添加 scale 标签

## 13.1.4 (2023/01/22)

### Improvements
- 添加新成就

### Bugfixes
- Client: 修复更新本地化时有时反复重新加载的问题

## 13.1.3 (2023/01/22)

### Bugfixes
- Client: 修复回应自定义表情符号的显示问题

## 13.1.2 (2023/01/22)

### Bugfixes
- Client: 修复回应自定义表情符号的显示问题

## 13.1.1 (2023/01/22)

### Improvements
- 改善显示本地自定义表情符号时的性能
- Client: 改善瞬间获得大量成就时的行为

### Bugfixes
- Client: 修复更新时本地化数据有时未更新的问题

## 13.1.0 (2023/01/21)

### Improvements
- 成就功能
- 添加 Play 预设
- 放宽 Play script 字符数限制
- 增强 AiScript GUI
- 可显示回应列表详情对话框
- 以文字显示不存在的自定义表情符号
- Alt text in image viewer
- 分离任务队列进程与 Web 服务器进程

### Bugfixes
- 修复没有删除 play 方法的问题
- The … button on notes does nothing when not logged in
- 修复关联 twitter 时发生 autwh is not a function 的问题

## 13.0.0 (2023/01/16)

### TL;DR
- New features (Role system, Misskey Play, New widgets, New charts, 🍪👈, etc)
- Rewriten backend
- Better performance (backend and frontend)
- Various usability improvements
- Various UI tweaks

### Notable features
- 角色功能
	- 可比以前更灵活地管理用户策略。例如可实现“实例赞助者可创建最多 30 个天线”“默认不可查看 LTL，但允许的用户可查看”“邀请制实例，但所有用户均可邀请他人”等运营方式；也可组合多个条件自动分配角色，如“本地用户且账户创建不足 1 天不可公开发帖”。
- Misskey Play
	- 替代原有动态 Pages 的新平台。专注于动态内容（应用程序），可创建比 Pages 更灵活的应用。

### Changes
#### For server admins
- Node.js 18.x or later is required
- PostgreSQL 15.x is required
	- Misskey not using 15 specific features at 13.0.0, but may do so in the future.
	- Docker 环境更新 PostgreSQL 的指南: https://github.com/misskey-dev/misskey/pull/9641#issue-1536336620
- 移除 Elasticsearch 支持
	- 计划实现可设置任意搜索提供方的机制。通过该机制也可像以前一样使用 Elasticsearch
- 从 Yarn 迁移到 pnpm
  corepack 建议启用: `sudo corepack enable`
- 实例屏蔽也应用于子域名
- 随着引入角色，部分功能合并至角色
	- 版主合并至角色。原有版主信息会丢失，请预先记录版主列表，更新后创建版主角色并重新分配。
	- 静默合并至角色。此前被静默的用户将解除静默，建议预先记录静默列表。
	- 按用户设置网盘容量的功能合并至角色。
	- 实例默认网盘容量设置合并至角色。更新后请在基础角色或条件角色中编辑网盘容量。
	- LTL/GTL 开放状态合并至角色。
- Docker 不再以 root 运行。使用 Docker 且未使用对象存储时，请执行 `chown -hR 991.991 ./files`。
  https://github.com/misskey-dev/misskey/pull/9560

#### For users
- 移除帖子关注功能
- 投票收到投票时不再创建通知
- 移除帖子公式嵌入
- 不再能新建动态 Pages
	- 改为实现 Misskey Play，可使用 AiScript 更灵活地创建动态内容。
- AiScript 已更新至 0.12.2
	- 0.12.x 变更见 https://github.com/syuilo/aiscript/blob/master/CHANGELOG.md#0120
	- 无法加载低于 0.12.x 的插件
- 不再支持 iOS15 以下设备
- 不再支持 Firefox110 以下版本
  - 109 也可通过启用 ContainerQueries 标记正常使用

#### For app developers
- API: meta 响应不再包含 `emojis` 属性
	- 要获取自定义表情符号列表信息，请请求 `emojis` 端点
- API: 自定义表情符号实体不再包含 `url` 属性
	- 要显示表情符号图片，请请求 `<instance host>/emoji/<emoji name>.webp`，会返回图片。
	- e.g. `https://p1.a9z.dev/emoji/misskey.webp`
	- remote: `https://p1.a9z.dev/emoji/syuilo_birth_present@mk.f72u.net.webp`
- API: `user` 和 `note` 实体不再包含 `emojis` 属性
- API: `user` 实体不再包含 `avatarColor` 和 `bannerColor` 属性
- API: `instance` 实体不再包含 `latestStatus`、`lastCommunicatedAt`、`latestRequestSentAt` 属性
- API: `instance` 实体的 `caughtAt` 改名为 `firstRetrievedAt`

### Improvements
- Role system @syuilo
- Misskey Play @syuilo
- Introduce retention-rate aggregation @syuilo
- Make possible to export favorited notes @syuilo
- Add per user pv chart @syuilo
- Push notification of Antenna note @tamaina
- AVIF support @tamaina
- Add Cloudflare Turnstile CAPTCHA support @CyberRex0
- 可按用户调整速率限制 @syuilo
- 即使不是版主，获分配具有权限角色的用户也可发布实例邀请码 @syuilo
- 即使不是版主，获分配具有权限角色的用户也可新增、编辑、删除自定义表情符号 @syuilo
- 可设置摘录及摘录内帖子的可创建数量 @syuilo
- 可设置用户列表及列表内用户的可创建数量 @syuilo
- 可设置硬关键词静音的最大字符数 @syuilo
- 可设置 Webhook 的可创建数量 @syuilo
- 可设置帖子置顶数量 @syuilo
- Server: signToActivityPubGet is set to true by default @syuilo
- Server: improve syslog performance @syuilo
- Server: Use undici instead of node-fetch and got @tamaina
- Server: Judge instance block by endsWith @tamaina
- Server: improve note scoring for featured notes @CyberRex0
- Server: 放宽投票选项字符数限制 @syuilo
- Server: 放宽个人资料字符数限制 @syuilo
- Server: add rate limits for some endpoints @syuilo
- Server: improve stats api performance @syuilo
- Server: improve nodeinfo performance @syuilo
- Server: delete outdated notifications regularly to improve db performance @syuilo
- Server: delete outdated hard-mutes regularly to improve db performance @syuilo
- Server: delete outdated notes of antenna regularly to improve db performance @syuilo
- Server: improve activitypub deliver performance @syuilo
- Client: use tabler-icons instead of fontawesome to better design @syuilo
- Client: Add new gabber kick sounds (thanks for noizenecio)
- Client: Add link to user RSS feed in profile menu @ssmucny
- Client: Compress non-animated PNG files @saschanaz
- Client: YouTube window player @sim1222
- Client: show readable error when rate limit exceeded @syuilo
- Client: enhance dashboard of control panel @syuilo
- Client: Vite is upgraded to v4 @syuilo, @tamaina
- Client: HMR is available while yarn dev @tamaina
- Client: Implement the button to subscribe push notification @tamaina
- Client: Implement the toggle to or not to close push notifications when notifications or messages are read @tamaina
- Client: show Unicode emoji tooltip with its name in MkReactionsViewer.reaction @saschanaz
- Client: OpenSearch support @SoniEx2 @chaoticryptidz
- Client: Support remote objects in search @SoniEx2
- Client: user activity page @syuilo
- Client: Make widgets of universal/classic sync between devices @tamaina
- Client: add user list widget @syuilo
- Client: Add AiScript App widget
- Client: add profile widget @syuilo
- Client: add instance info widget @syuilo
- Client: Improve RSS widget @tamaina
- Client: add heatmap of daily active users to about page @syuilo
- Client: introduce fluent emoji @syuilo
- Client: add new theme @syuilo
- Client: add new mfm function (position, fg, bg) @syuilo
- Client: show fireworks when visit user who today is birthday @syuilo
- Client: show bot warning on screen when logged in as bot account @syuilo
- Client: 可从 AiScript 获取自定义表情符号列表 @syuilo
- Client: improve overall performance of client @syuilo
- Client: ui tweaks @syuilo
- Client: clicker game @syuilo

### Bugfixes
- Server: Fix @tensorflow/tfjs-core's MODULE_NOT_FOUND error @ikuradon
- Server: 修复引用中的文字被 nyaize 的问题 @kabo2468
- Server: Bug fix for Pinned Users lookup on instance @squidicuzz
- Server: Fix peers API returning suspended instances @ineffyble
- Server: trim long text of note from ap @syuilo
- Server: 将 Ap inbox 最大载荷限制为 64kb @syuilo
- Server: 添加天线创建数量上限 @syuilo
- Server: 修复 pages/like 错误 ID 重复的问题 @syuilo
- Server: 修复 pages/update 在某些参数下未更新 summary 值的问题 @syuilo
- Server: Escape SQL LIKE @mei23
- Server: 修复部分 PNG 图片上传失败的问题 @usbharu
- Server: 修复私密摘录 URL 仍渲染 OGP 的问题 @syuilo
- Server: 修复天线时间线（流）收到未关注用户的关注者可见帖子的问题 @syuilo
- Server: follow request list api pagination @sim1222
- Server: 修复超出网盘容量时未正确响应错误的问题 @syuilo
- Client: 修复密码管理器等无法自动补全用户名的问题 @massongit
- Client: 修复日期格式字符串等被显示为自定义表情符号的问题 @syuilo
- Client: case insensitive emoji search @saschanaz
- Client: 修复页面宽度较小时没有关闭小组件抽屉的方法的问题 @syuilo
- Client: 修复 InApp 窗口有时无法操作的问题 @tamaina
- Client: use proxied image for instance icon @syuilo
- Client: 修复 Webhook 编辑页面无法保存内容的问题 @m-hayabusa
- Client: 修复 Page 编辑时无法移动块的问题 @syuilo
- Client: update emoji picker immediately on all input @saschanaz
- Client: 修复图表提示有时残留在屏幕上的问题 @syuilo
- Client: fix wrong link in tutorial @syuilo

### Special thanks
- All contributors
- All who have created instances for the beta test
- All who participated in the beta test

## 12.119.1 (2022/12/03)
### Bugfixes
- Server: Mitigate AP reference chain DoS vector @skehmatics

## 12.119.0 (2022/09/10)

### Improvements
- Client: Add following badge to user preview popup @nvisser
- Client: mobile twitter url can be used as widget @caipira113
- Client: Improve clock widget @syuilo

### Bugfixes
- 修复迁移失败的问题
- Server: 修复可能将他人通知标为已读的问题 @syuilo
- Client: 修复访问令牌管理、账户管理页面无法显示的问题 @futchitwo

## 12.118.1 (2022/08/08)

### Bugfixes
- Client: can not show some setting pages @syuilo

## 12.118.0 (2022/08/07)

### Improvements
- Client: 设置备份/恢复功能
- Client: Add vi-VN language support
- Client: Add unix time widget @syuilo

### Bugfixes
- Server: 修正远程用户屏蔽，使其正确工作 @xianonn
- Client: 修复打开现有 webhook 设置页面时页面冻结的问题 @syuilo
- Client: 修复 MiAuth 认证页面未工作的问题 @syuilo
- Client: 修复有时无法从部分应用拖放文件到发帖表单的问题 @m-hayabusa

## 12.117.1 (2022/07/19)

### Improvements
- Client: 完善 UI @syuilo

### Bugfixes
- Server: 修复文件上传有时失败的问题 @acid-chicken
- Client: 修复回应选择器显示在应用内窗口后面的问题 @syuilo
- Client: 修正获取用户信息的重试 @xianonn
- Client: 修正 MFM 速查表的行为 @syuilo
- Client: 修复无法更改“接收实例公告”设置的问题 @syuilo

## 12.117.0 (2022/07/18)

### Improvements
- Client: 可最大化窗口 @syuilo
- Client: 按住 Shift 点击链接时，在应用内窗口打开 @syuilo
- Client: 使用 Deck 时，按住 Ctrl 点击链接可强制页面跳转 @syuilo
- Client: 完善 UI @syuilo

## 12.116.1 (2022/07/17)

### Bugfixes
- Client: 修复 Deck UI 中“在页面显示”按钮未工作的问题 @syuilo
- Error During Migration Run to 12.111.x

## 12.116.0 (2022/07/16)

### Improvements
- Client: registry editor @syuilo
- Client: 完善 UI @syuilo

### Bugfixes
- Error During Migration Run to 12.111.x
- Server: TypeError: Cannot convert undefined or null to object @syuilo

## 12.115.0 (2022/07/16)

### Improvements
- Client: 更方便地切换 Deck 配置 @syuilo
- Client: 完善 UI @syuilo

## 12.114.0 (2022/07/15)

### Improvements
- RSS 跑马灯可随机排列显示顺序 @syuilo

### Bugfixes
- 修复客户端有时无法启动的问题 @syuilo

## 12.113.0 (2022/07/13)

### Improvements
- Support <plain> syntax for MFM

### Bugfixes
- Server: Fix crash at startup if TensorFlow is not supported @mei23
- Client: 修正 URL 编码的路由

## 12.112.3 (2022/07/09)

### Improvements
- Make active email validation configurable

### Bugfixes
- Server: Fix Attempts to update all notifications @mei23

## 12.112.2 (2022/07/08)

### Bugfixes
- Fix Docker doesn't work @mei23
  Still not working on arm64 environment. (See 12.112.0)

## 12.112.1 (2022/07/07)
same as 12.112.0

## 12.112.0 (2022/07/07)

### Known issues
- 目前 arm64 环境无法安装。计划在下个版本修复。

### Changes
- 精选合并至发现
- 自定义表情符号页面合并至实例信息页面
- 联合页面合并至实例信息页面
- 提及列表页面合并至通知列表页面
- 直接帖子列表页面合并至通知列表页面
- 移除从菜单显示天线时间线的方法，改为通过时间线顶部图标访问
- 移除从菜单显示列表时间线的方法，改为通过时间线顶部图标访问

### Improvements
- Server: Allow GET method for some endpoints @syuilo
- Server: Auto NSFW detection @syuilo
- Server: Add rate limit to i/notifications @tamaina
- Client: Improve control panel @syuilo
- Client: Show warning in control panel when there is an unresolved abuse report @syuilo
- Client: Statusbars @syuilo
- Client: Add instance-cloud widget @syuilo
- Client: Add rss-ticker widget @syuilo
- Client: Removing entries from a clip @futchitwo
- Client: Poll highlights in explore page @syuilo
- Client: Improve deck UI @syuilo
- Client: Word mute also checks content warnings @Johann150
- Client: 可从菜单重新加载页面 @syuilo
- Client: Improve emoji picker performance @syuilo
- Client: For notes with specified visibility, show recipients when hovering over visibility symbol. @Johann150
- Client: Make widgets available again on a tablet @syuilo
- 可为用户留下管理笔记 @syuilo
- Make possible to delete an account by admin @syuilo
- Improve player detection in URL preview @mei23
- Add Badge Image to Push Notification #8012 @tamaina
- Server: Improve performance
- Server: Supports IPv6 on Redis transport. @mei23
  IPv4/IPv6 is used by default. You can tune this behavior via `redis.family`.
- Server: Add possibility to log IP addresses of users @syuilo
- Add additional drive capacity change support @CyberRex0

### Bugfixes
- Server: Fix GenerateVideoThumbnail failed @mei23
- Server: Ensure temp directory cleanup @Johann150
- favicons of federated instances not showing @syuilo
- Admin: The checkbox for blocking an instance works again @Johann150
- Client: Prevent access to user pages when not logged in @pixeldesu @Johann150
- Client: Disable some hotkeys (e.g. for creating a post) for not logged in users @pixeldesu
- Client: Ask users that are not logged in to log in when trying to vote in a poll @Johann150
- Instance mutes also apply in antennas etc. @Johann150

## 12.111.1 (2022/06/13)

### Bugfixes
- some fixes of multiple notification read @tamaina
- some GenerateVideoThumbnail failed @Johann150
- Client: 修复 Deck 小组件信息未保存的问题 @syuilo
- Client: 修复尝试打开图库帖子时显示编辑页面的问题 @futchitwo

## 12.111.0 (2022/06/11)
### Note
- Node.js 16.15.0 or later is required

### Improvements
- Supports Unicode Emoji 14.0 @mei23
- 推送通知支持多个账户 #7667 @tamaina
- 为推送通知设置点击和 action #7667 @tamaina
- 添加网盘上传图片文件时丢弃原始图片、仅保留 webpublic 的选项 @tamaina
- Server: always remove completed tasks of job queue @Johann150
- Client: 可在头像设置中裁剪图片 @syuilo
- Client: make emoji stand out more on reaction button @Johann150
- Client: display URL of QR code for TOTP registration @tamaina
- Client: render quote renote CWs as MFM @pixeldesu
- API: notifications/read 也接受数组 #7667 @tamaina
- API: 用户搜索中，若 query 满足 username 条件，也对 username 进行 LIKE 搜索 @tamaina
- MFM: Allow speed changes in all animated MFMs @Johann150
- The theme color is now better validated. @Johann150
  Your own theme color may be unset if it was in an invalid format.
  Admins should check their instance settings if in doubt.
- Perform port diagnosis at startup only when Listen fails @mei23
- Rate limiting is now also usable for non-authenticated users. @Johann150 @mei23
  Admins should make sure the reverse proxy sets the `X-Forwarded-For` header to the original address.

### Bugfixes
- Server: keep file order of note attachement @Johann150
- Server: fix missing foreign key for reports leading to reports page being unusable @Johann150
- Server: fix internal in-memory caching @Johann150
- Server: prevent crash when processing certain PNGs @syuilo
- Server: Fix unable to generate video thumbnails @mei23
- Server: Fix `Cannot find module` issue @mei23
- Federation: Add rel attribute to host-meta @mei23
- Federation: add id for activitypub follows @Johann150
- Federation: use `source` instead of `_misskey_content` @Johann150
- Federation: ensure resolver does not fetch local resources via HTTP(S) @Johann150
- Federation: correctly render empty note text @Johann150
- Federation: Fix quote renotes containing no text being federated correctly @Johann150
- Federation: remove duplicate br tag/newline @Johann150
- Federation: add missing authorization checks @Johann150
- Client: fix profile picture height in mentions @tamaina
- Client: fix abuse reports page to be able to show all reports @Johann150
- Client: fix settings page @tamaina
- Client: fix profile tabs @futchitwo
- Client: fix popout URL @futchitwo
- Client: correctly handle MiAuth URLs with query string @sn0w
- Client: 修正帖子详情页显示新帖功能的行为 @xianonn
- MFM: more animated functions support `speed` parameter @futchitwo
- MFM: limit large MFM @Johann150

## 12.110.1 (2022/04/23)

### Bugfixes
- Fix GOP rendering @syuilo
- Improve performance of antenna, clip, and list @xianonn

## 12.110.0 (2022/04/11)

### Improvements
- Improve webhook @syuilo
- Client: Show loading icon on splash screen @syuilo

### Bugfixes
- API: parameter validation of users/show was wrong
- Federation: 修复直接帖子无法送达远程实例的问题 @syuilo

## 12.109.2 (2022/04/03)

### Bugfixes
- API: admin/update-meta was not working @syuilo
- Client: 修复切换或加载主题后 meta[name="theme-color"] 的 content 变为 undefined 的问题 @tamaina

## 12.109.1 (2022/04/02)

### Bugfixes
- API: 修复无法 Renote 的问题

## 12.109.0 (2022/04/02)

### Improvements
- Webhooks @syuilo
- 集成 Bull Dashboard，可检查和操作任务队列 @syuilo
  - 第一次打开 Bull Dashboard 前，需要退出登录后用管理员权限账户重新登录
- Check that installed Node.js version fulfills version requirement @ThatOneCalculator
- Server: overall performance improvements @syuilo
- Federation: avoid duplicate activity delivery @Johann150
- Federation: limit federation of reactions on direct notes @Johann150
- Client: 改善触控板、触摸屏的 Deck 操作体验 @tamaina

### Bugfixes
- email address validation was not working @ybw2016v
- API: fix endpoint endpoint @Johann150
- API: fix admin/meta endpoint @syuilo
- API: improved validation and documentation for endpoints that accept different variants of input @Johann150
- API: `notes/create`: The `mediaIds` property is now deprecated. @Johann150
  - Use `fileIds` instead, it has the same behaviour.
- Client: 修复 URI 编码异常导致 decodeURIComponent 失败后无法显示 URL 的问题 @tamaina

## 12.108.1 (2022/03/12)

### Bugfixes
- 修复中继未工作的问题 @xianonn
- 修复使用 ulid 时未工作的问题 @syuilo
- 修复无法从外部正确获取 OGP 的问题 @syuilo
- instance can not get the files from other instance when there are items in allowedPrivateNetworks in .config/default.yml @ybw2016v

## 12.108.0 (2022/03/09)

### NOTE
此版本开始需要 Node v16.14.0 以上

### Changes
- 移除设置帖子最大字符数的功能，默认统一为 3000 字符 @syuilo
- Misskey can no longer terminate HTTPS connections. @Johann150
  - If you did not use a reverse proxy (e.g. nginx) before, you will probably need to adjust
    your configuration file and set up a reverse proxy. The `https` configuration key is no
    longer recognized!

### Improvements
- 可设置实例默认主题 @syuilo
- 可为静音设置期限 @syuilo
- 投票结束时创建通知 @syuilo
- 个人资料附加信息可保存最多 16 项 @syuilo
- 在联合图表添加 Pub&Sub @syuilo
- 在联合图表添加 Active @syuilo
- 默认中断耗时达到 10 秒以上的数据库查询 @syuilo
	- 可在配置文件 `db.extra` 中设置 `statement_timeout` 来更改超时时间
- Client: 启动画面显示实例图标 @syuilo

### Bugfixes
- Client: 修复回应选择器高度降低后有时无法恢复的问题 @syuilo
- Client: 修复用户名自动补全未正确工作的问题 @syuilo
- Client: 修复触控操作时小组件难以编辑的问题 @xianonn
- Client: 修复 register_note_view_interruptor() 未工作的问题 @syuilo
- Client: 修复 iPhone X 以后(?)无法完整显示页面内容的问题 @tamaina
- Client: fix image caption on mobile @nullobsi

## 12.107.0 (2022/02/12)

### Improvements
- 客户端: 添加主题 @syuilo

### Bugfixes
- API: 修复 stats API 发生内部错误的问题 @syuilo
- 客户端: 修复软静音有时匹配全部内容的问题 @tamaina
- 客户端: 考虑设备屏幕安全区域 @syuilo
- 客户端: 修复部分环境侧栏发帖按钮未显示的问题 @syuilo

## 12.106.3 (2022/02/11)

### Improvements
- 客户端: 调整手机间距 @syuilo

### Bugfixes
- 客户端: 修复帖子详情未显示的问题 @syuilo

## 12.106.2 (2022/02/11)

### Bugfixes
- 客户端: 修复已删除帖子未自动从时间线消失的问题 @syuilo
- 客户端: 修复回应数有时不正确的问题 @syuilo
- 修复部分环境迁移未工作的问题 @syuilo

## 12.106.1 (2022/02/11)

### Bugfixes
- 客户端: 修复关键词静音无法保存的问题 @syuilo

## 12.106.0 (2022/02/11)

### Improvements
- Improve federation chart @syuilo
- 客户端: 可设置回应选择器尺寸 @syuilo
- 客户端: 放宽回应选择器宽、高限制 @syuilo
- Docker: Update to Node v16.13.2 @mei23
- Update dependencies

### Bugfixes
- validate regular expressions in word mutes @Johann150

## 12.105.0 (2022/02/09)

### Improvements
- 可设置实例主题颜色 @syuilo

### Bugfixes
- 修复部分环境迁移失败的问题 @syuilo

## 12.104.0 (2022/02/09)

### Note
构建前请执行 `yarn clean`。

此版本迁移规模较大，部分实例迁移可能耗时较长。
如果迁移无法结束，也可删除所有以 `__chart__` 开头的表的**记录**（请勿删除表本身）后重试，但图表信息将被重置。

### Improvements
- 增强图表引擎 @syuilo
	- 减小表大小
	- 在 notes/instance/perUserNotes 图表添加附有附件的帖子数量
	- 在 activeUsers 图表添加新项目
	- 在 federation 图表添加新项目
	- 添加 apRequest 图表
	- 移除 network 图表
- 客户端: 可在自己实例的信息页面查看图表 @syuilo
- 客户端: 可手动指定设备类型 @syuilo
- 客户端: 更新 UI 图标 @syuilo
- 客户端: 自行托管 UI 图标 @syuilo
- 调整 NodeInfo 用户数和帖数内容 @xianonn

### Bugfixes
- Client: 修复切换时间线类型时“有新帖子”提示残留的问题 @tamaina
- Client: 修复 UI 尺寸异常的问题 @tamaina
- Client: Setting instance information of notes to always show breaks the timeline @Johann150
- Client: 修复部分环境回复时光标位置不正确的问题 @syuilo
- Client: 修复控制面板用户、文件页面中实例显示范围切换未生效的问题 @syuilo
- Client: 修复未显示更新通知对话框的问题 @syuilo
- Client: Follows/Followers Visibility changes won't be saved unless clicking on an other checkbox @Johann150
- API: Fix API cast @mei23
- add instance favicon where it's missing @solfisher
- 修复图表定期 resync 未工作的问题 @syuilo

## 12.103.1 (2022/02/02)

### Bugfixes
- 客户端: 修复提示显示位置不正确的问题

## 12.103.0 (2022/02/02)

### Improvements
- 客户端: 可从联合实例页面重新获取实例信息

### Bugfixes
- 客户端: 修复显示帖子 NSFW 图片后更新回应会重新隐藏图片的问题
- 客户端: 修复“摘录”页面无法打开的问题
- 客户端: 修复热门小组件未工作的问题
- 客户端: 修复联合小组件未工作的问题
- 客户端: 修复回应设置无法打开表情符号选择器的问题
- 客户端: 修复 DM 页面包含提及的问题
- 客户端: 修复发帖表单话题标签保留字段未工作的问题
- 客户端: 修复侧视图未工作的问题
- 客户端: ensure that specified users does not get duplicates
- Add `img-src` and `media-src` directives to `Content-Security-Policy` for
  files and media proxy

## 12.102.1 (2022/01/27)
### Bugfixes
- 修复聊天无法显示的问题

## 12.102.0 (2022/01/27)

### NOTE
更新后部分自定义表情符号可能无法显示。此时请先从表情符号管理页面批量导出，再从控制面板批量导入即可恢复。
⚠ 不兼容 12.102.0 以前导出的 zip。请更新后再导出。

### Changes
- 移除 Room 功能
  - 计划日后以独立仓库恢复
- 移除黑白棋功能
  - 计划日后以独立仓库恢复
- 移除 Chat UI
- 帖子附件数量增加至 16
- 自定义表情符号使用 SVG 时，转换为 PNG 显示

### Improvements
- 自定义表情符号批量编辑功能
- 自定义表情符号批量导入
- 可在发帖表单临时切换发帖账户
- Unifying Misskey-specific IRIs in JSON-LD `@context`
- 提高客户端性能
- 提高安全性

### Bugfixes
- 修正上传错误时的处理

## 12.101.1 (2021/12/29)

### Bugfixes
- 修复 SVG 表情符号无法显示的问题
- 修复导出表情符号扩展名有时变为 false 的问题

## 12.101.0 (2021/12/29)

### Improvements
- 客户端: 改善帖子预览准确性
- 客户端: 改善 MFM sparkle 效果
- 客户端: 调整设计
- 提高安全性

### Bugfixes
- 客户端: 修复部分组件被遮挡的问题
- fix html blockquote conversion

## 12.100.2 (2021/12/18)

### Bugfixes
- 客户端: 修复 Deck 列的增减在重新加载页面前未正确生效的问题
- 客户端: 修复部分组件被遮挡的问题
- 客户端: 修复自定义表情符号列表页面负担较高的问题

## 12.100.1 (2021/12/17)

### Bugfixes
- 客户端: 调整设计

## 12.100.0 (2021/12/17)

### Improvements
- 客户端: 改善移动端各种菜单和回应选择器显示

### Bugfixes
- 客户端: 修复部分组件被遮挡的问题

## 12.99.3 (2021/12/14)
### Bugfixes
- 客户端: 修复自动补全被对话框遮挡的问题

## 12.99.2 (2021/12/14)

## 12.99.1 (2021/12/14)

## 12.99.0 (2021/12/14)

### Improvements
- Added a user-level instance mute in user settings
- 在关注导出中添加排除已静音用户的选项
- 在关注导出中添加排除未使用账户的选项
- 自定义表情符号导出功能
- 改善图表性能
- 可退出群组

### Bugfixes
- 客户端: 修复触摸显示器上使用鼠标时部分功能未工作的问题
- 客户端: 修复无法编辑摘录设置的问题
- 客户端: 修复菜单等被窗口遮挡的问题

## 12.98.0 (2021/12/03)

### Improvements
- API: /antennas/notes API 可按日期筛选
- 客户端: 投票时显示确认对话框
- 客户端: 可从 Renote 帖子详情页跳转到原帖页面
- 客户端: 图片弹出框可点击关闭
- 客户端: 调整设计
- 解除关注者的功能

### Bugfixes
- 客户端: 修复 LTL、GTL 禁用后 UI 仍显示标签的问题
- 客户端: 修复登录密码错误时错误消息未正确显示的问题
- 客户端: 修正回应提示、Renote 提示中的用户排序
- 客户端: 修复声音主音量未正确保存的问题
- 客户端: 修复部分环境显示通知后无法操作的问题
- 客户端: 修复移动端轻触时显示提示的问题
- 客户端: 修复回复远程实例帖子时，若原帖提及该远程实例用户，有时会在回复文字中继承为本地用户提及的问题
- 客户端: 修复图片查看器完整显示时，部分图片仅显示上方区域的问题
- API: 修复获取用户在某些条件下发生内部错误的问题

### Changes
- 客户端: 不再在帖子显示版主徽章

## 12.97.0 (2021/11/19)

### Improvements
- 客户端: 回复对象和 Renote 也可自动折叠
- 客户端: 改善长讨论串显示
- 客户端: 对翻译也应用 MFM，保留原文换行等格式
- 客户端: 删除账户时显示确认对话框

### Bugfixes
- 客户端: 修复用户搜索“全部”未工作的问题
- 客户端: 修正回应列表、Renote 列表提示样式

## 12.96.1 (2021/11/13)
### Improvements
- 提高 npm script 兼容性

## 12.96.0 (2021/11/13)

### Improvements
- 可将关注/关注者设为不公开
- 实例个人资料渲染 ready
- 可悬停放大通知的回应图标
- 悬停 Renote 按钮显示 Renote 用户列表
- 回复时包含提及
- 收到举报时通过 E 邮件通知管理员
- 增强邮箱验证

### Bugfixes
- 修复账户删除处理导致高负担的问题
- 客户端: 修复长菜单超出屏幕的问题
- 客户端: 修复控制面板任务队列未显示单个任务的问题
- 客户端: fix missing i18n string
- fix html conversion issue with code blocks

### Changes
- 帖子不再包含是否通过手机发布的信息

## 12.95.0 (2021/10/31)

### Improvements
- 讨论串静音功能

### Bugfixes
- 修复发给中继的 Activity 被部分实现排除的问题
- 修复已删除帖子、用户被远程引用时有时恢复的问题
- 客户端: 修复编辑页面时下拉菜单等未工作的问题
- 客户端: 修复控制面板自定义表情符号标签看似无法切换的问题
- API: 修复用户信息 hasUnreadChannel 始终为 false 的问题

## 12.94.1 (2021/10/25)

### Improvements

### Bugfixes
- 客户端: 修复用户页面导航失败的问题

## 12.94.0 (2021/10/25)

### Improvements
- 客户端: 增强图片查看器
- 客户端: 在提及中显示用户头像
- 客户端: 调整设计
- 客户端: 自行托管 twemoji

### Bugfixes
- 客户端: 修复图片被 CW 隐藏时高度异常的问题

### NOTE
- 此版本开始不再支持低于 iOS 15 的版本。使用受影响版本的用户请更新 iOS。

## 12.93.2 (2021/10/23)

### Bugfixes
- 客户端: 修复无法添加小组件的问题

## 12.93.1 (2021/10/23)

### Bugfixes
- 客户端: 修复通知中未显示本地回应的问题

## 12.93.0 (2021/10/23)

### Improvements
- 客户端: 改善控制面板性能
- 客户端: 可查看自己的回应列表
	- 可通过设置向所有人公开回应列表
- 客户端: 增强用户搜索准确性
- 客户端: 添加新浅色主题
- 客户端: 添加新深色主题
- API: 添加获取用户回应列表的 users/reactions
- API: 增强 users/search 和 users/search-by-username-and-host
- 可导入静音和屏蔽
- 客户端: 可通过 /share 查询参数传递回复、文件等信息
- 每天 0 时自动执行图表 sync

### Bugfixes
- 客户端: 修复无法管理主题的问题
- API: 修复无法获取应用通知的问题
- 客户端: 修复远程帖子有时意外使用本地自定义表情符号的问题
- ActivityPub: 修复 not reacted 的 Undo.Like 滞留在 inbox 的问题

### Changes
- 由于发现联合处理等方面存在问题，取消不可屏蔽版主的规定
- 不再将日志保存到数据库
	- 如需持久保存日志，请使用 syslog

## 12.92.0 (2021/10/16)

### Improvements
- 添加注册账户必须设置邮箱的选项
- 客户端: 整体完善 UI
- 客户端: 实现 MFM 函数语法建议
- 客户端: 可在发帖表单预览帖子正文
- 客户端: 仅显示未读通知的功能
- 客户端: 通知页面按通知类型筛选
- 客户端: 扩大减少动画设置的应用范围
- 客户端: 添加新深色主题
- 客户端: 在主题编译器添加 hue 和 saturate 函数
- ActivityPub: 增强 HTML -> MFM 转换
- API: 实现退出群组的 users/groups/leave 端点
- API: 在 i/notifications 添加 unreadOnly 选项
- API: ap 系列端点要求登录并添加速率限制
- MFM: Add tag syntaxes of bold <b></b> and strikethrough <s></s>

### Bugfixes
- Fix createDeleteAccountJob
- admin inbox queue does not show individual jobs
- 客户端: 修复页头标签换行的问题
- 客户端: 修复页头已显示标签时点击标题仍显示标签选择的问题
- 客户端: 修复用户页面标签未工作的问题
- 客户端: 修复缺少置顶用户设置项的问题
- 客户端: 修复 Deck UI 中叠放列的一侧折叠后移到右侧，显示损坏的问题
- API: 修复可以屏蔽管理员和版主的问题
- MFM: Mentions in the link label are parsed as text
- MFM: Add a property to the URL node indicating whether it was enclosed in <>
- MFM: Disallows < and > in hashtags

### Changes
- 出于可维护性和易用性考虑，移除 Misskey 命令行选项。
	- 必要时可改用环境变量设置
- MFM: 出于性能、可维护性和减少语法误识别的考虑，移除旧函数语法支持。
	- 请勿使用旧语法(`[foo bar]`)，请使用现有语法(`$[foo bar]`)。

## 12.91.0 (2021/09/22)

### Improvements
- ActivityPub: 支持远程用户的 Delete 活动
- ActivityPub: add resolver check for blocked instance
- ActivityPub: 减少 deliver 队列内存使用量
- API: 实现管理员账户删除 API(/admin/accounts/delete)
	- 也可删除远程用户
- 账户被冻结时，显示冻结信息后退出登录
- 尝试登录已冻结账户时显示冻结信息
- 将列表、天线时间线分离为独立页面
- 改善 UI
- 在 MFM 添加 sparkles 效果
- 未登录时不显示更新对话框
- 客户端启动时如有可用更新，不显示错误和对话框

### Bugfixes
- 修复无法导出、导入账户数据的问题
- 修复天线无法标为已读的问题
- 修复以 popup 显示设置页面时无法访问账户删除页面的问题
- 修复“发生问题”窗口没有 ☓ 按钮导致无法关闭的问题

## 12.90.1 (2021/09/05)

### Bugfixes
- 修正 Dockerfile
- 修复帖子翻译未考虑可见性的问题

## 12.90.0 (2021/09/04)

### Improvements
- 蓝模式和蓝小组件
	- 可在客户端召唤蓝。
- 从 URL 上传、AP 附件、外部文件代理等操作将拒绝向 Private 地址等发送请求。
	- 运行于 development 时不应用此限制。
	- 使用 Proxy 时不应用此限制。
		使用 Proxy 时，如需相同限制，必须在 Proxy 侧配置。
	- 可在 `default.yml` 的 `allowedPrivateNetworks` 中添加 CIDR，指定目标网络不受此限制。
- 可上传、下载的文件大小应用硬限制。（约 250MB）
	- 可在 `default.yml` 更改 `maxFileSize` 调整限制值。

### Bugfixes
- 修复管理员首次注册页面未登录的问题
- 恢复保留 CW 的设置
- 修正客户端显示

## 12.89.2 (2021/08/24)

### Bugfixes
- 修复启用自定义 CSS 时发生错误的问题

## 12.89.1 (2021/08/24)

### Improvements
- 调整客户端设计

### Bugfixes
- 修复翻译未支持 DeepL Pro 账户的问题
- 修复实例设置中 DeepL Auth Key 显示为空的问题
- 提高安全性

## 12.89.0 (2021/08/21)

### Improvements
- 提高账户删除稳定性
- 调整表情符号自动补全行为
- 将 localStorage 的 accounts 保存于 indexedDB
- ActivityPub: 调整任务队列重试时间 (#7635)
- API: 添加 sw/unregister
- 添加关键词静音文档
- 调整客户端设计
- 更新依赖。

### Bugfixes
- 修复创建过频道后无法删除账户的问题
- 修复帖子“删除并编辑”后投票选项变为 [object Object] 的问题

## 12.88.0 (2021/08/17)

### Features
- 添加帖子翻译功能
  - 要启用此功能，服务器管理员需要注册 DeepL 免费账户，并将获得的认证密钥设置到“实例设置 > 其他 > DeepL Auth Key”。
- Misskey 更新时显示对话框
- 在任务队列小组件添加警报声音设置

### Improvements
- 调整屏蔽行为
	- 被屏蔽用户不再能对屏蔽方进行操作。详情请参阅文档。
- 调整 UI 设计
- 优化数据库索引
- 使用 Proxy 时支持 Keep-Alive
- DNS 缓存支持负缓存
- 更新依赖。

### Bugfixes
- 修复触控操作无法关闭窗口的问题
- 修复 Renote 时间被显示为发帖时间的问题
- 修正控制面板删除文件时的显示
- ActivityPub: 支持较长的用户名和自我介绍

## 12.87.0 (2021/08/12)

### Improvements
- 表情符号自动补全输入第一个字符时建议最近使用的表情符号
- 改善表情符号自动补全性能
- 在 about-misskey 页面添加文档链接
- Docker: 将 Node.js 更新至 16.6.2
- 更新依赖。
- 更新翻译。

### Bugfixes
- 修复 Misskey 更新时主题缓存导致样式异常的问题

## 12.86.0 (2021/08/11)

### Improvements
- 更新文档
	- 在文档添加 changelog
- 添加模糊效果选项
- 将 Vue 更新至 3.2.1
- 调整 UI

### Bugfixes
- 修复话题标签输入为空时附加 # 的问题
- 修正关注请求 E 邮件通知
