/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CONTENT_LIMITS } from 'misskey-js';
import { i18n } from '@/i18n.js';
import { isCoinAmount, toCoinUnits } from '@/utility/coins.js';

export const RED_PACKET_MESSAGE_MAX_LENGTH = CONTENT_LIMITS.redPacketGreeting;

export type RedPacketDraft = {
	kind: 'direct' | 'group';
	audience: 'public' | 'recipients' | 'room';
	roomId?: string;
	recipientIds: string[];
	mode: 'equal' | 'random';
	password?: string | null;
	coverId: 'classic' | 'lucky' | 'sunset';
	coverFileId?: string | null;
	coverUrl?: string | null;
	totalCoins: number;
	count: number;
	message: string;
	requestId: string;
};

export function createRedPacketDraft(kind: RedPacketDraft['kind'] = 'group', recipientIds: string[] = [], roomId?: string): RedPacketDraft {
	const recipients = [...new Set(recipientIds)];
	return { kind, roomId, audience: roomId ? 'room' : recipients.length > 0 || kind !== 'group' ? 'recipients' : 'public', recipientIds: recipients, coverId: 'classic', mode: kind === 'group' ? 'random' : 'equal', totalCoins: 0, count: kind === 'group' ? 0 : 1, message: '', requestId: crypto.randomUUID() };
}

const draftFields = new Set<string>([
	'kind', 'audience', 'roomId', 'recipientIds', 'mode', 'password', 'coverId', 'coverFileId', 'coverUrl',
	'totalCoins', 'count', 'message', 'requestId',
] satisfies (keyof RedPacketDraft)[]);

export type RedPacketValidationErrors = Partial<Record<'recipientIds' | 'count' | 'totalCoins' | 'password' | 'message' | 'form', string>>;

export function redPacketValidationErrors(draft: RedPacketDraft): RedPacketValidationErrors {
	const errors: RedPacketValidationErrors = {};
	if (Object.keys(draft).some(key => !draftFields.has(key))) errors.form = i18n.ts._redPacket.invalidDraft;
	if (!['direct', 'group'].includes(draft.kind) || !Array.isArray(draft.recipientIds) || draft.recipientIds.some(id => typeof id !== 'string' || !id)) return { form: i18n.ts._redPacket.invalidDraft };
	if (!['public', 'recipients', 'room'].includes(draft.audience) || (draft.audience === 'public' && (draft.kind !== 'group' || draft.recipientIds.length > 0))) errors.form = i18n.ts._redPacket.invalidDraft;
	if ((draft.audience === 'recipients' && draft.recipientIds.length === 0) || (draft.kind === 'direct' && draft.recipientIds.length !== 1)) errors.recipientIds = i18n.ts._redPacket.selectRecipient;
	if ((draft.audience === 'room' && (!draft.roomId || (draft.kind === 'group' ? draft.recipientIds.length > 0 : draft.password != null))) || (draft.audience !== 'room' && draft.roomId != null)) errors.form = i18n.ts._redPacket.invalidDraft;
	if (draft.kind !== 'group' && (draft.count !== 1 || (draft.password == null && draft.mode !== 'equal'))) errors.form = i18n.ts._redPacket.invalidDraft;
	if (draft.password != null && (typeof draft.password !== 'string' || draft.password.trim().length === 0 || Array.from(draft.password.trim()).length > CONTENT_LIMITS.redPacketPassword || draft.audience === 'public' || draft.mode !== 'random' || (draft.audience === 'recipients' && draft.recipientIds.length !== 1))) errors.password = i18n.ts._redPacket.passwordInvalid;
	if (!Number.isSafeInteger(draft.count) || draft.count < 1 || draft.count > 100) errors.count = i18n.ts._redPacket.invalidCount;
	else if (draft.audience === 'recipients' && draft.count > new Set(draft.recipientIds).size) errors.count = i18n.ts._redPacket.tooManyRecipients;
	if (!isCoinAmount(draft.totalCoins) || draft.totalCoins < 1 || draft.totalCoins > 1000 || toCoinUnits(draft.totalCoins) < draft.count) errors.totalCoins = i18n.ts._redPacket.invalidCoins;
	else if (!errors.count && draft.mode === 'equal' && toCoinUnits(draft.totalCoins) % draft.count !== 0) errors.totalCoins = i18n.ts._redPacket.equalNotDivisible;
	if (draft.mode !== 'equal' && draft.mode !== 'random') errors.form = i18n.ts._redPacket.invalidDraft;
	if (typeof draft.message !== 'string' || Array.from(draft.message).length > RED_PACKET_MESSAGE_MAX_LENGTH) errors.message = i18n.ts._redPacket.invalidDraft;
	if (!['classic', 'lucky', 'sunset'].includes(draft.coverId)) errors.form = i18n.ts._redPacket.invalidDraft;
	if (typeof draft.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draft.requestId)) errors.form = i18n.ts._redPacket.invalidDraft;
	return errors;
}

export function redPacketValidation(draft: RedPacketDraft): string | null {
	return Object.values(redPacketValidationErrors(draft))[0] ?? null;
}

/** 红包/钱包错误转提示文案；未识别的错误码用 fallback，供消息发送等场景传入各自的兜底文案。 */
export function redPacketError(error: unknown, fallback: string = i18n.ts._redPacket.operationFailed): string {
	const code = (error as { code?: string } | null)?.code;
	switch (code) {
		case 'RED_PACKET_PASSWORD_REQUIRED': return i18n.ts._redPacket.passwordRequired;
		case 'RED_PACKET_NOT_STARTED': return i18n.ts._redPacket.scheduled;
		case 'INSUFFICIENT_WALLET_BALANCE':
		case 'INSUFFICIENT_BALANCE': return i18n.ts._redPacket.insufficientCoins;
		case 'RED_PACKET_EXPIRED': return i18n.ts._redPacket.expired;
		case 'RED_PACKET_EXHAUSTED': return i18n.ts._redPacket.exhausted;
		case 'RED_PACKET_CANCELLED': return i18n.ts._redPacket.cancelled;
		case 'ALREADY_CLAIMED': return i18n.ts._redPacket.alreadyClaimed;
		case 'NO_SUCH_NOTE':
		case 'NO_SUCH_RED_PACKET': return i18n.ts._redPacket.unavailable;
		case 'WALLET_BALANCE_LIMIT': return i18n.ts._wallet.balanceLimit;
		case 'RED_PACKET_REQUEST_CONFLICT':
		case 'REQUEST_CONFLICT': return i18n.ts._redPacket.requestConflict;
		case 'INVALID_RED_PACKET': return i18n.ts._redPacket.invalidDraft;
		case 'BLOCKED':
		case 'BLOCKING':
		case 'FORBIDDEN':
		case 'RED_PACKET_NOT_ALLOWED':
		case 'RED_PACKET_ACCESS_DENIED': return i18n.ts._redPacket.notAllowed;
		default: return fallback;
	}
}

export function redPacketRequestRejected(error: unknown): boolean {
	const code = (error as { code?: string } | null)?.code ?? '';
	return [
		'INSUFFICIENT_WALLET_BALANCE', 'INSUFFICIENT_BALANCE', 'INVALID_RED_PACKET', 'RED_PACKET_NOT_ALLOWED', 'INVALID_PARAM',
		'NO_SUCH_RENOTE_TARGET', 'CANNOT_RENOTE_TO_A_PURE_RENOTE', 'CANNOT_RENOTE_DUE_TO_VISIBILITY',
		'NO_SUCH_REPLY_TARGET', 'CANNOT_REPLY_TO_AN_INVISIBLE_NOTE', 'CANNOT_REPLY_TO_A_PURE_RENOTE',
		'CANNOT_REPLY_TO_SPECIFIED_VISIBILITY_NOTE_WITH_EXTENDED_VISIBILITY', 'CANNOT_CREATE_ALREADY_EXPIRED_POLL',
		'NO_SUCH_CHANNEL', 'CHANNEL_MEMBERSHIP_REQUIRED', 'YOU_HAVE_BEEN_BLOCKED', 'NO_SUCH_FILE', 'CANNOT_RENOTE_OUTSIDE_OF_CHANNEL',
		'CONTAINS_PROHIBITED_WORDS', 'CONTAINS_TOO_MANY_MENTIONS', 'RATE_LIMIT_EXCEEDED',
	].includes(code);
}
