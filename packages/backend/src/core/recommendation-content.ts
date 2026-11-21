/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash } from 'node:crypto';
import * as mfm from 'mfm-js';
import { ApiError } from '@/server/api/error.js';
import { searchTimeoutError } from '@/misc/search-query.js';

export type RecommendationContent = {
	kind: 'articles' | 'notes';
	id: string;
	userId: string;
	text: string | null;
	title?: string | null;
	summary?: string | null;
	tags?: readonly string[];
};

export type RecommendationContentInteraction = {
	content: RecommendationContent;
	interactedAt: number;
	weight: 0.5 | 1 | 2;
};

export type RecommendationTextQuery = { text: string; confidence: number; fallbackText?: string };
export type RecommendationTerm = { text: string; score: number; explicit: boolean };

const DAY = 24 * 60 * 60 * 1000;
export const RECOMMENDATION_TERMS_VERSION = 2;
const MAX_HISTORY = 18;
const TEXT_CHUNK_LENGTH = 4000;
const MAX_TEXT_CHUNKS = 12;
const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
const stopWords = new Set(`
	的 了 和 是 在 有 也 都 就 而 及 与 或 被 把 对 从 到 为 于 着 过 地 得 吗 呢 啊 吧 嗯 哦
	化 长 性 式 型 者 们 等
	很 太 更 最 不 没 才 又 再 还 只 先 却 便 仍 仍然 并 并且 都在 都是 也会 不会 不再 不了
	个 张 条 件 本 份 次 遍 块 台 辆 位 种 项 段 篇 句 枚 套 双 些 俩 仨 这么 那么 多少 几乎
	之 所 如 若 上 下 前 后 里 中 内 外 之中 里面 外面 哪儿 哪里 新 旧 大 小 多 少 好 坏 真 整 整整
	这 那 哪 每 各 某 另 其 此 谁 咱 咱们 您 它们 这种 那种 所有 任何 每个 每种 每位
	年 月 日 周 时 分 秒 年份 月份 时间 之前 之后 以前 以后 当时 后来 最近 近期 平时
	上午 下午 晚上 早上 中午 周末 刚刚 刚才 曾经 从前 一直 即将 马上 偶尔 常常 经常 总是
	有时 有时候 终于 至今 一会儿 会儿 今年 去年 明年 前年 后年 半年 每天 每周 每月 每年 每次
	用 用了 说 看 想 做 要 能 会 去 来 走 给 让 拿 放 买 卖 发 帖 回 问 找 换 留 删 改 试 带 接 选 开 关 掉 停 砍 第
	握 拆掉 删掉 去掉 留下 买了 卖了 变成 变得 感到 起来 下来 出来 进去 出去 回来 过去 过来
	继续 开始 结束 完成 学会 听说 看见 看起来 记得 忘记 决定 打算 尝试 坚持 再次 重新
	我 你 他 她 它 我们 你们 他们 自己 这个 那个 这些 那些 一些 一个 一种 一下 什么 怎么 为什么
	这样 那样 可以 可能 应该 需要 能够 不能 没有 不是 只是 还是 就是 但是 因为 所以 如果 然后
	已经 正在 现在 今天 昨天 明天 时候 这里 那里 其中 通过 进行 使用 关于 以及 还有 非常 比较
	其实 觉得 知道 看到 发现 介绍 分享 内容 文章 正文 标题 大家 一起 更多 相关 例如 比如 最后
	the a an and or of to in on at for by with is are was were be been being it its this that these those
	i you he she we they me my your our their as from not no yes but if then than so very more most some
	any all can could should would will have has had do does did about into also just using use used
`.trim().split(/\s+/u));
const technicalWords = new Set([
	'c++', 'c#', 'node.js', 'vue.js', 'next.js', 'nuxt.js', 'react.js', '.net',
	'typescript', 'javascript', 'postgresql', 'redis', 'meilisearch', 'kubernetes', 'docker',
	'python', 'rust', 'golang', 'graphql', 'webassembly', 'sqlite', 'mysql', 'nginx',
]);
// 这些词保留在词项缓存中，选正文主题时统一排除。
const queryModifierWords = new Set(`
	教程 入门 进阶 实战 指南 示例 技巧 方法 经验 记录 总结 学习 优化
	生活 日常 随笔 随想 杂谈 感想 效率 事情 东西 感觉 状态 情况 问题 过程 结果 效果 意义
	规则 入口 流程 步骤 普通 完整 实际 舒服 舒适 有趣 有用 方便 喜欢 重要 连续 正常 容易 认真 简单
	读 写 听 喝 吃
	tutorial introduction beginner beginners basic basics advanced guide example examples tips
	method methods notes summary learning optimization
`.trim().split(/\s+/u));
const grammaticalCharacters = new Set([...`
	我你他她它咱您谁自己们这那哪什么每各某此其之所而及与和或把被给让从向往对于为以如若
	是的地得了着过在有无不没别只也都就才又再还先却便很太更最仍并可会能该要已正
	上下前后里内外中
`.replace(/\s/gu, '')]);

function genericWord(term: string): boolean {
	return stopWords.has(term) ||
		// 量词不能参与任意拼接，否则会把“条件”等实词也当成虚词。
		[...term].every(character => grammaticalCharacters.has(character)) ||
		/^(?:这|那|哪|每|各|某|上|下|前|后|本)(?:一)?[个只张条件本份次遍块台辆位种项段篇句枚套双些把](?:事|话)?$/u.test(term) ||
		/^(?:的|这|那)[事话]$/u.test(term) ||
		/^(?:第|每)?[\d零〇一二三四五六七八九十百千万亿两半几]+(?:个)?(?:只|张|条|件|本|份|次|遍|块|台|辆|位|种|项|段|篇|句|枚|套|双|层|行|类|样|字|道|碗|盘|锅|根|颗|袋|盒|瓶|头|口|匹|趟|回|顿|批|组|对|包|首|封|座|棵|束|盏|支|点|天|周|星期|月|年|秒|分钟|小时)?(?:前|后|内)?$/u.test(term) ||
		/^(?:上|下|前|后|这|那|本|每)(?:个)?(?:星期|季度|周|月|年|天|次)$/u.test(term) ||
		/^(?:开|关|掉|停|砍|用|看|说|想|做|拿|放|握|买|卖|发|回|删|改|换|找|留|带|接|来|去|走|学|试|听|写|读|吃|喝|收)(?:了|着|过|起来|下来|出来|进去|出去|回来|下去|上|下|起|出|进|回|到|掉|好|完)$/u.test(term);
}

function compareCoreTerms(a: RecommendationTerm, b: RecommendationTerm): number {
	return b.score - a.score || Number(b.explicit) - Number(a.explicit) || Number(b.text.length > 1) - Number(a.text.length > 1);
}

export function checkRecommendationDeadline(deadline: number): void {
	if (Date.now() >= deadline) throw new ApiError(searchTimeoutError);
}

export function recommendationContentKey(content: RecommendationContent): string {
	const hash = createHash('sha256').update(JSON.stringify([
		content.title ?? '', content.summary ?? '', content.text ?? '',
		[...new Set(content.tags ?? [])].sort(),
	])).digest('hex');
	return `recommendation:terms:v${RECOMMENDATION_TERMS_VERSION}:${content.kind}:${hash}`;
}

function markdownText(text: string): string {
	return text
		.replace(/```[^\n]*\n[\s\S]*?```|~~~[^\n]*\n[\s\S]*?~~~/gu, ' ')
		.replace(/^\s{0,3}\[[^\]\n]+\]:[^\n]*$/gmu, ' ')
		.replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/gu, ' $1 ')
		.replace(/!?\[([^\]\n]*)\]\[[^\]\n]*\]/gu, ' $1 ')
		.replace(/https?:\/\/[^\s<>]+/giu, ' ')
		.replace(/<[^>\n]*>/gu, ' ')
		.replace(/&(?:amp|lt|gt|quot|apos|nbsp);/giu, ' ')
		.replace(/^\s{0,3}(?:#{1,6}|>|[-+*]|\d+\.)\s+/gmu, ' ')
		.replace(/[`*_~|]/gu, ' ');
}

function noteText(text: string): string {
	const result: string[] = [];
	const visit = (nodes: mfm.MfmNode[]) => {
		for (const node of nodes) {
			if (node.type === 'text') result.push(node.props.text);
			else if (node.type === 'hashtag') result.push(node.props.hashtag);
			else if (node.type === 'inlineCode') result.push(node.props.code);
			else if (node.children) visit(node.children);
		}
	};
	visit(mfm.parse(text));
	return result.join(' ');
}

function words(text: string): string[] {
	const technical: string[] = [];
	const normalized = text.normalize('NFKC').toLowerCase().replace(
		/(?<![\p{L}\p{N}_])(?:c\+\+|c#|(?:node|vue|next|nuxt|react)\.js|\.net)(?![\p{L}\p{N}_])/gu,
		term => { technical.push(term); return ' '; },
	);
	const tokens = [...segmenter.segment(normalized)]
		.filter(part => part.isWordLike)
		.map(part => part.segment);
	return [...technical, ...tokens].filter(term =>
		term.length <= 64 && /\p{L}/u.test(term) && !genericWord(term) &&
		(!/^[a-z]$/u.test(term) || term === 'r' || term === 'c'));
}

function textChunks(text: string): string[] {
	const count = Math.min(MAX_TEXT_CHUNKS, Math.max(1, Math.ceil(text.length / TEXT_CHUNK_LENGTH)));
	if (count === 1) return [text];
	if (text.length <= MAX_TEXT_CHUNKS * TEXT_CHUNK_LENGTH) {
		return Array.from({ length: count }, (_, index) => text.slice(index * TEXT_CHUNK_LENGTH, (index + 1) * TEXT_CHUNK_LENGTH));
	}
	// 长文均匀取段，末尾也参与选词；每次缺缓存的工作量保持有界。
	return Array.from({ length: count }, (_, index) => {
		const start = Math.floor(index * Math.max(0, text.length - TEXT_CHUNK_LENGTH) / (count - 1));
		return text.slice(start, start + TEXT_CHUNK_LENGTH);
	});
}

export function extractRecommendationTerms(content: RecommendationContent, deadline = Infinity): RecommendationTerm[] {
	const scores = new Map<string, RecommendationTerm>();
	const addField = (text: string, weight: number, explicit = false) => {
		checkRecommendationDeadline(deadline);
		const counts = new Map<string, number>();
		for (const term of words(text)) counts.set(term, (counts.get(term) ?? 0) + 1);
		const maximum = Math.log1p(Math.max(1, ...counts.values()));
		for (const [text, count] of counts) {
			const previous = scores.get(text);
			scores.set(text, {
				text,
				// 在字段内归一化词频，重复背景词不能压过标题和章节。
				score: (previous?.score ?? 0) + weight * Math.log1p(count) / maximum,
				explicit: explicit || technicalWords.has(text) || (previous?.explicit ?? false),
			});
		}
	};
	for (const tag of [...new Set(content.tags ?? [])].slice(0, 10)) addField(tag, 4, true);
	if (content.kind === 'articles') {
		// 标题中的主题优先于摘要和章节反复出现的流程用语。
		addField(markdownText((content.title ?? '').slice(0, 1000)), 6);
		addField(markdownText((content.summary ?? '').slice(0, 4000)), 2);
		const chunks = textChunks(content.text ?? '');
		const body: string[] = [];
		const headings: string[] = [];
		for (const chunk of chunks) {
			checkRecommendationDeadline(deadline);
			headings.push(...[...chunk.matchAll(/^\s{0,3}#{1,6}\s+(.+)$/gmu)].map(match => match[1]));
			body.push(markdownText(chunk));
		}
		addField(markdownText(headings.join(' ')), 3);
		addField(body.join(' '), 1);
	} else {
		const body: string[] = [];
		for (const chunk of textChunks(content.text ?? '')) {
			checkRecommendationDeadline(deadline);
			body.push(noteText(chunk));
		}
		addField(body.join(' '), 1);
	}
	checkRecommendationDeadline(deadline);
	return [...scores.values()].sort((a, b) => compareCoreTerms(a, b) || a.text.localeCompare(b.text))
		.slice(0, content.kind === 'articles' ? 24 : 12);
}

function ambiguousQueryTerm(term: RecommendationTerm): boolean {
	return /^(?:c\+\+|c#|[a-z])$/u.test(term.text);
}

function queryAnchors(core: readonly RecommendationTerm[]): RecommendationTerm[] {
	return core.filter(term => !genericWord(term.text) && !ambiguousQueryTerm(term) && !queryModifierWords.has(term.text));
}

function coreTerms(terms: readonly RecommendationTerm[]): RecommendationTerm[] {
	const useful = terms.filter(term => !genericWord(term.text) && !queryModifierWords.has(term.text)).sort(compareCoreTerms);
	if (useful.length < 2) return useful[0]?.explicit && queryAnchors(useful).length > 0 ? [useful[0]] : [];
	const threshold = useful[0].score * 0.65;
	const length = Math.max(2, Math.min(4, useful.filter(term => term.score >= threshold).length));
	const core = useful.slice(0, length);
	if (core.every(ambiguousQueryTerm)) {
		const companion = queryAnchors(useful)[0];
		return companion ? [...core.slice(0, 3), companion] : [];
	}
	return queryAnchors(core).length > 0 ? core : [];
}

function queryForCore(core: readonly RecommendationTerm[], confidence: number, preferredAnchors?: ReadonlySet<string>): RecommendationTextQuery {
	const query: RecommendationTextQuery = { text: core.map(term => term.text).join(' '), confidence };
	if (core.length < 3 || core.some(ambiguousQueryTerm)) return query;
	const fallback = queryAnchors(core).sort((a, b) =>
		Number(preferredAnchors?.has(b.text) ?? false) - Number(preferredAnchors?.has(a.text) ?? false) ||
		Number(b.explicit) - Number(a.explicit) || b.score - a.score,
	).slice(0, 2);
	if (fallback.length === 2) query.fallbackText = fallback.map(term => term.text).join(' ');
	return query;
}

export function sourceRecommendationQuery(terms: readonly RecommendationTerm[]): RecommendationTextQuery | null {
	const core = coreTerms(terms);
	return core.length > 0 ? queryForCore(core, 1) : null;
}

export function selectRecommendationHistory(interactions: readonly RecommendationContentInteraction[], now: number, viewerId: string | null) {
	const unique = new Map<string, { content: RecommendationContent; weight: number; interactedAt: number }>();
	for (const interaction of interactions) {
		if (interaction.content.userId === viewerId || !Number.isFinite(interaction.interactedAt)) continue;
		const age = Math.max(0, now - interaction.interactedAt) / DAY;
		if (age > 90 || ![0.5, 1, 2].includes(interaction.weight)) continue;
		const weight = interaction.weight * Math.pow(0.5, age / 30);
		const key = `${interaction.content.kind}:${interaction.content.id}`;
		if (weight > (unique.get(key)?.weight ?? 0)) unique.set(key, { content: interaction.content, weight, interactedAt: interaction.interactedAt });
	}
	const ordered = [...unique.values()].sort((a, b) => b.weight - a.weight || b.interactedAt - a.interactedAt || b.content.id.localeCompare(a.content.id));
	const selected: typeof ordered = [];
	const buckets = new Map<string, number>();
	for (const item of ordered) {
		const bucket = [...new Set(item.content.tags ?? [])].sort().slice(0, 2).join('\n') || item.content.userId;
		if ((buckets.get(bucket) ?? 0) >= 3) continue;
		buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
		selected.push(item);
		if (selected.length === MAX_HISTORY) return selected;
	}
	for (const item of ordered) {
		if (!selected.includes(item)) selected.push(item);
		if (selected.length === MAX_HISTORY) break;
	}
	return selected;
}

export function buildRecommendationTextQueries(history: readonly { terms: readonly RecommendationTerm[]; weight: number }[]): RecommendationTextQuery[] {
	const explicitConflict = (left: readonly RecommendationTerm[], right: readonly RecommendationTerm[]) => {
		const leftExplicit = left.filter(term => term.explicit && !queryModifierWords.has(term.text));
		const rightExplicit = right.filter(term => term.explicit && !queryModifierWords.has(term.text));
		return leftExplicit.length > 0 && rightExplicit.length > 0 &&
			!leftExplicit.some(term => right.some(other => other.text === term.text)) &&
			!rightExplicit.some(term => left.some(other => other.text === term.text));
	};
	const sameCore = (left: readonly RecommendationTerm[], right: readonly RecommendationTerm[]) =>
		left.length === right.length && left.every(term => right.some(other => other.text === term.text));
	const sharedAnchors = (left: ReadonlySet<string>, right: ReadonlySet<string>) => [...left].filter(term => right.has(term)).length;
	const groups: {
		core: RecommendationTerm[];
		members: RecommendationTerm[][];
		anchors: Set<string>;
		evidence: number;
		weight: number;
	}[] = [];
	for (const item of history) {
		const core = coreTerms(item.terms);
		if (core.length === 0) continue;
		// 同篇最多提供一份证据，收藏只影响代表内容的选择，不翻倍信心。
		const evidence = Math.min(1, Math.max(0, item.weight));
		if (!Number.isFinite(evidence) || evidence <= 0) continue;
		const anchors = new Set(queryAnchors(core).map(term => term.text));
		const group = groups.find(candidate =>
			(sameCore(candidate.core, core) || sharedAnchors(candidate.anchors, anchors) >= 2) &&
			candidate.members.every(member => !explicitConflict(member, core)),
		);
		if (group) {
			group.evidence += evidence;
			group.members.push(core);
			// 全组保留共同词，避免相邻内容分别重叠而把不同主题串在一起。
			group.anchors = new Set([...group.anchors].filter(term => anchors.has(term)));
			if (item.weight > group.weight) {
				group.core = core;
				group.weight = item.weight;
			}
		} else groups.push({ core, members: [core], anchors, evidence, weight: item.weight });
	}
	const selected: typeof groups = [];
	for (const group of groups.sort((a, b) => b.evidence - a.evidence)) {
		if (selected.some(previous => !previous.members.some(left => group.members.some(right => explicitConflict(left, right))) &&
			(sameCore(previous.core, group.core) || sharedAnchors(previous.anchors, group.anchors) >= 2))) continue;
		selected.push(group);
		if (selected.length === 3) break;
	}
	return selected.map(group => queryForCore(group.core, group.evidence / (group.evidence + 5), group.anchors));
}
