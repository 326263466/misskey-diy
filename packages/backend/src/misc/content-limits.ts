/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { IdentifiableError } from '@/misc/identifiable-error.js';

export const contentTooLongError = {
	message: 'The input exceeds the character limit.',
	code: 'CONTENT_TOO_LONG',
	id: '8c286d89-1942-42f1-b0bc-0d760c5eb103',
} as const;

export function isContentTooLong(value: string | null | undefined, limit: number, previous?: string | null): boolean {
	// 收紧限制后，修改其他字段仍可保留原有长文本。
	return value != null && value !== previous && Array.from(value).length > limit;
}

export function assertContentLength(value: string | null | undefined, limit: number, previous?: string | null): void {
	if (isContentTooLong(value, limit, previous)) throw new IdentifiableError(contentTooLongError.id, contentTooLongError.message);
}

export function* iteratePageBlocks(content: readonly unknown[], shouldDescend?: (block: Record<string, unknown>) => boolean): Generator<Record<string, unknown>> {
	const levels = [content.values()];
	while (levels.length > 0) {
		const next = levels[levels.length - 1].next();
		if (next.done) {
			levels.pop();
			continue;
		}
		if (typeof next.value !== 'object' || next.value == null || Array.isArray(next.value)) continue;
		const block = next.value as Record<string, unknown>;
		yield block;
		if (Array.isArray(block.children) && (shouldDescend == null || shouldDescend(block))) levels.push(block.children.values());
	}
}

export function collectPageText(content: readonly Record<string, unknown>[]): string {
	const texts: string[] = [];
	for (const block of iteratePageBlocks(content)) {
		if (typeof block.text === 'string') texts.push(block.text);
	}
	return texts.join('');
}

export function assertPageTextLength(content: readonly Record<string, unknown>[], limit: number, previous?: readonly Record<string, unknown>[]): void {
	const text = collectPageText(content);
	if (isContentTooLong(text, limit) && (previous == null || text !== collectPageText(previous))) {
		throw new IdentifiableError(contentTooLongError.id, contentTooLongError.message);
	}
}
