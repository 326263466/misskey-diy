/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import type { entities } from 'misskey-js';
import MkRedPacket from '@/components/MkRedPacket.vue';
import MkRedPacketClaimDialog from '@/components/MkRedPacketClaimDialog.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({ api: vi.fn(), popup: vi.fn(), toast: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/os.js', () => ({ popup: mocks.popup, toast: mocks.toast }));
vi.mock('@/i.js', () => ({ $i: { id: 'recipient' } }));
vi.mock('@/events.js', () => ({ useGlobalEvent: vi.fn() }));
vi.mock('@/components/MkRedPacketCover.vue', () => ({ default: { template: '<span><slot/></span>' } }));
vi.mock('@/components/MkModal.vue', () => ({ default: { emits: ['click', 'esc', 'closed'], template: '<div><slot/></div>' } }));
vi.mock('@/components/MkButton.vue', () => ({ default: { template: '<button><slot/></button>' } }));
const packet = { id: 'packet', senderId: 'sender', kind: 'group', status: 'active', message: 'Greeting', totalCoins: 4, count: 2, remainingCount: 2, claimedCoins: null } as entities.RedPacketsCreateResponse;
const props = { redPacket: packet, redPacketId: packet.id, authorId: 'sender', author: { id: 'sender' } as entities.UserLite };

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

test('rendering a packet uses its supplied summary and clicks open only one cover', async () => {
	mocks.api.mockReturnValue(new Promise(() => {}));
	mocks.popup.mockReturnValue({ dispose: vi.fn() });
	const view = render(MkRedPacket, { props });
	const card = view.getByRole('button');
	await fireEvent.click(card);
	await fireEvent.click(card);
	expect(mocks.api).not.toHaveBeenCalled();
	expect(mocks.popup).toHaveBeenCalledExactlyOnceWith(MkRedPacketClaimDialog, expect.objectContaining({ redPacket: packet, returnFocusTo: card }), expect.anything());
});

test('pending and failed details do not hide the cover or allow premature claims', async () => {
	const pending = Promise.withResolvers<unknown>();
	mocks.api.mockReturnValueOnce(pending.promise);
	const view = render(MkRedPacketClaimDialog, {
		props,
		global: { stubs: { Mfm: { props: ['text'], template: '<span>{{ text }}</span>' }, MkAvatar: true, MkUserName: true } },
	});
	const claim = view.getByRole('button', { name: i18n.ts._redPacket.claim }) as HTMLButtonElement;
	expect(view.getByText('Greeting')).toBeTruthy();
	expect(claim.disabled).toBe(true);
	expect(view.queryByRole('progressbar')).toBeNull();
	pending.reject({ code: 'OFFLINE' });
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledOnce());
	expect(view.getByText('Greeting')).toBeTruthy();
	expect(claim.disabled).toBe(true);
	mocks.api.mockResolvedValueOnce({ ...packet, claims: [] });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(claim.disabled).toBe(false));
	expect(mocks.api.mock.calls.map(call => call[0])).toEqual(['red-packets/show', 'red-packets/show']);
});
