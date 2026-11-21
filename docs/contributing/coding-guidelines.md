# Coding guidelines

面向实现者的通用规范和设计方针。特定领域的规范见 [Frontend](frontend.md)、[Backend](backend.md)。

[Contribution guide](../../CONTRIBUTING.md)

## Misskey 领域特有的概念使用 `Mi` 作为 prefix
这类似于 Google 将自家服务命名为 Google Map、Google Earth、Google Drive，而非 Map、Earth、Drive
在代码中，为 Misskey 领域特有的概念使用 `Mi` 作为 prefix，既能与其他领域的类似概念区分，也能避免名称冲突。
但如果上下文已明确指向 Misskey，且没有名称冲突风险，仅限临时局部变量可以省略 `Mi`。

## 注意 JSON 的 import
在 TypeScript 中 import json 时，tsc 编译会将该 json 文件一并输出到 dist 目录。这可能导致文件被意外改写，因此 import json 时需要确认该文件是否允许被改写。如果不希望被改写，应使用 `fs.readFileSync` 等函数读取，而不是通过 import 导入。

## 命名规则

即使原本是缩写，只要通常作为一个单词使用，就不按缩写处理。

### 例：IP address

Good: `ipAddress` / `IpAddress`

Bad: `IPAddress`

### 例：User ID

Good: `userId` / `UserId`

Bad: `userID` / `UserID`

### 例：XML 格式的 HTTP Request

Good: `xmlHttpRequest` / `XmlHttpRequest`

Bad: `XMLHttpRequest` / `XMLHTTPRequest`

## 提取函数的标准

通用性低（例如即使提取为函数，也只在原位置调用一次）、内容也很短（例如 10 行以下）的处理，不要提取为函数，因为这样反而会降低可读性。

即使需要提取为函数，如果调用仅限某个特定作用域，将函数限定在该作用域内有时会更清楚简洁（但这也会让函数能够访问父作用域中与该处理无关、原本不需要的变量和参数，因此并不一定让设计更合理，应按情况判断）。

Bad:

``` ts
function withBrankets(x) {
	return `(${x})`;
}

function formatPercent(x) {
	return `${x}%`;
}

function formatValue(x) {
	return withBrankets(formatPercent(x));
}

function showData(a, b) {
	console.log(formatValue(a));
	console.log(formatValue(b));
}
```

Good:

``` ts
function formatValue(x) {
	return `(${x}%)`;
}

function showData(a, b) {
	console.log(formatValue(a));
	console.log(formatValue(b));
}
```

or

``` ts
function showData(a, b) {
	function formatValue(x) {
		return `(${x}%)`;
	}

	console.log(formatValue(a));
	console.log(formatValue(b));
}
```

or

``` ts
function showData(a, b) {
	console.log(`(${a}%)`);
	console.log(`(${b}%)`);
}
```

## 不要使用 index 作为文件名
ESM 已取消目录导入，而且即使没有使用目录导入，文件名为 index 时，不知为何也会被部分库？当成目录导入而报错

## 思路
### 不要拘泥于 DRY
我们认为需要的是抽象化，而非泛化。
不要盲信，避免错误或不必要的共用；当重复更自然时，要有保留重复的勇气。

### 不增加 Misskey 复杂度的实现
我们认为，只要实现与 Misskey 特有的上下文和关注点分离（或实际上可以视为分离），无论该实现多么复杂，都不会影响 Misskey 代码库的复杂度。

这就像 Vue、AiScript 等 Misskey 所使用的库，无论内部实现多复杂，都不能因此认为“使用它们的 Misskey 实现很复杂”。

关注点与 Misskey 的领域知识分离后，考虑 Misskey 的实现时就不必顾及这些内部实现，因此不会增加认知负担。

另一个重要点是，考虑复杂度时，该实现位于 Misskey 仓库内部还是外部、由 Misskey 还是第三方维护，几乎都可以忽略。

当然，位于 Misskey 仓库中、需要由 Misskey 维护的实现，仍会产生维护成本。
但从 Misskey 本质的设计和实现来看，该实现实际上像外部库一样运作。
换句话说，它是“恰好由 Misskey 开发者中的同一批人维护、恰好放在 Misskey 仓库中的外部库”。

因此，尽量让实现独立于 Misskey 的领域知识，就能在不增加 Misskey 代码库复杂度的情况下实现功能，可谓有益。
当然，如果过于拘泥于此，连细小的实现也这样分离，反而可能增加认知负担或实现量，使弊大于利，因此仍需按情况判断。

### 编写不易被 AI 误解的代码

AI(LLM) 审查或辅助编码时，容易被 AI 误解或引起混淆的代码会成为幻觉的来源，因此应避免这样的代码，或留下注释。

便于 AI 理解的代码，最终也有助于让人理解。
