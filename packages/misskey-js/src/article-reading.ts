/*
 * SPDX-FileCopyrightText: 2021-2026 syuilo and other contributors
 * SPDX-License-Identifier: MIT
 */

export const ARTICLE_READ_MIN_PROGRESS = 0.7;

/** 中日韩字符各计一单位，其他语言的词各计两单位；按每分钟 400 单位的四分之一估算有效停留。 */
export function getArticleReadThreshold(text: string): number {
	const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
	const characters = text.match(cjk)?.length ?? 0;
	const words = text.replace(cjk, ' ').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
	return Math.min(45_000, Math.max(8000, Math.ceil((characters + words * 2) * 37.5)));
}
