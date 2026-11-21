# misskey.js
**Strongly-typed official Misskey SDK for browsers/Node.js.**

[![Test](https://github.com/misskey-dev/misskey.js/actions/workflows/test.yml/badge.svg)](https://github.com/misskey-dev/misskey.js/actions/workflows/test.yml)
[![codecov](https://codecov.io/gh/misskey-dev/misskey.js/branch/develop/graph/badge.svg?token=PbrTtk3nVD)](https://codecov.io/gh/misskey-dev/misskey.js)

[![NPM](https://nodei.co/npm/misskey-js.png?downloads=true&downloadRank=true&stars=true)](https://www.npmjs.com/package/misskey-js)

这是 JavaScript(TypeScript) 用的官方 MisskeySDK。可在浏览器/Node.js 上运行。

提供以下功能：
- 用户认证
- API 请求
- 流式通信
- 工具函数
- Misskey 各类类型定义

支持 Misskey 12 及以上版本。

## Install
```
npm i misskey-js
```

# Usage
像下面这样统一导入会比较方便。

``` ts
import * as Misskey from 'misskey-js';
```

为方便说明，后续代码示例均假定已按上述方式通过 `* as Misskey` 导入。

不过，这种导入方式无法进行 Tree-Shaking，因此在代码体积较重要的场景中，建议像下面这样单独导入。

``` ts
import { api as misskeyApi } from 'misskey-js';
```

## Authenticate
todo

## API request
使用 API 时，传入所用服务器的信息和访问令牌，初始化 `APIClient` 类的实例，然后调用该实例的 `request` 方法发送请求。

``` ts
const cli = new Misskey.api.APIClient({
	origin: 'https://misskey.test',
	credential: 'TOKEN',
});

const meta = await cli.request('meta', { detail: true });
```

`request` 的第一个参数传入要调用的端点名称，第二个参数传入参数对象。响应以 Promise 返回。

## Streaming
misskey.js 的流式通信提供两个类。
一个是管理流式连接本身的 `Stream` 类，另一个是表示流式连接中频道概念的 `Channel` 类。
使用流式通信时，先初始化 `Stream` 类的实例，再使用 `Stream` 实例的方法获取 `Channel` 类的实例。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });
const mainChannel = stream.useChannel('main');
mainChannel.on('notification', notification => {
	console.log('notification received', notification);
});
```

连接中断后会自动重连。

### 连接频道
使用 `Stream` 的 `useChannel` 方法连接频道。

不带参数：
``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });

const mainChannel = stream.useChannel('main');
```

带参数：
``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });

const chatChannel = stream.useChannel('chat', {
	other: 'xxxxxxxxxx',
});
```

### 断开频道
调用 `Channel` 的 `dispose` 方法。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });

const mainChannel = stream.useChannel('main');

mainChannel.dispose();
```

### 接收消息
`Channel` 类继承 EventEmitter，收到服务器消息后，会按收到的事件名 emit 载荷。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });
const mainChannel = stream.useChannel('main');
mainChannel.on('notification', notification => {
	console.log('notification received', notification);
});
```

### 发送消息
使用 `Channel` 的 `send` 方法向服务器发送消息。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });
const chatChannel = stream.useChannel('chat', {
	other: 'xxxxxxxxxx',
});

chatChannel.send('read', {
	id: 'xxxxxxxxxx'
});
```

### 连接建立事件
可以监听 `Stream` 的 `_connected_` 事件。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });
stream.on('_connected_', () => {
	console.log('connected');
});
```

### 连接断开事件
可以监听 `Stream` 的 `_disconnected_` 事件。

``` ts
const stream = new Misskey.Stream('https://misskey.test', { token: 'TOKEN' });
stream.on('_disconnected_', () => {
	console.log('disconnected');
});
```

### 连接状态
通过 `Stream` 的 `state` 属性查看。

- `initializing`: 连接建立前
- `connected`: 连接已建立
- `reconnecting`: 正在重新连接

---

<div align="center">
	<a href="https://github.com/misskey-dev/misskey/blob/develop/CONTRIBUTING.md"><img src="https://assets.misskey-hub.net/public/i-want-you.png" width="300"></a>
</div>
