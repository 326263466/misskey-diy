/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { nextTick } from 'vue';
import type * as Misskey from 'misskey-js';
import { editNote } from '@/utility/edit-note.js';
import MkPostForm from '@/components/MkPostForm.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';

const mocks = vi.hoisted(() => ({
	post: vi.fn(), apiWithDialog: vi.fn(), popupMenu: vi.fn(), chooseFileFromPc: vi.fn(),
	chooseDriveFile: vi.fn(), toast: vi.fn(), confirm: vi.fn(), api: vi.fn(),
	uploadFiles: vi.fn(), form: vi.fn(),
	me: {
		id: 'self', username: 'self', name: 'Self', host: null, avatarUrl: '/avatar.png',
		avatarBlurhash: null, avatarDecorations: [], emojis: {}, onlineStatus: 'unknown',
		isSilenced: false, policies: { scheduledNoteLimit: 0 },
	},
}));
const uploader = vi.hoisted(() => ({ current: null as null | {
	items: import('vue').Ref<import('@/composables/use-uploader.js').UploaderItem[]>;
	addFiles: ReturnType<typeof vi.fn>;
	reset: ReturnType<typeof vi.fn>;
	abortAll: ReturnType<typeof vi.fn>;
} }));
vi.mock('@/os.js', () => mocks);
vi.mock('@/i.js', () => ({ $i: mocks.me, ensureSignin: () => mocks.me, incNotesCount: vi.fn(), notesCount: 0 }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/utility/drive.js', () => ({ chooseDriveFile: mocks.chooseDriveFile }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { animation: false, defaultNoteVisibility: 'public', defaultNoteLocalOnly: false, enableQuickAddMfmFunction: false } } }));
vi.mock('@/store.js', async () => {
	const { ref } = await import('vue');
	return { store: { s: { reactionAcceptance: 'likeOnly' }, r: { tips: ref({ postForm: true }) }, set: vi.fn() } };
});
vi.mock('@/plugin.js', () => ({ getPluginHandlers: () => [] }));
vi.mock('@/accounts.js', () => ({ getAccounts: vi.fn(), getAccountMenu: vi.fn() }));
vi.mock('@/utility/emoji-picker.js', () => ({ emojiPicker: { show: vi.fn() } }));
vi.mock('@/utility/achievements.js', () => ({ claimAchievement: vi.fn() }));
vi.mock('@/utility/autocomplete.js', () => ({ Autocomplete: class { attach() {} detach() {} } }));
vi.mock('@/utility/user-blocking.js', () => ({ isBlockedRelationError: () => false }));
vi.mock('@/composables/use-uploader.js', async () => {
	const { ref } = await import('vue');
	return { useUploader: () => {
		const items = ref<import('@/composables/use-uploader.js').UploaderItem[]>([]);
		const value = {
			items,
			addFiles: vi.fn((selected: File[]) => { items.value.push(...selected.map(file => ({ id: file.name, name: file.name, file, uploaded: null }) as import('@/composables/use-uploader.js').UploaderItem)); }),
			reset: vi.fn(() => { items.value = []; }), abortAll: vi.fn(),
			uploading: ref(false), readyForUpload: ref(true), allItemsUploaded: ref(true),
			events: { on: vi.fn() },
			removeItem: (item: import('@/composables/use-uploader.js').UploaderItem) => { items.value = items.value.filter(current => current.id !== item.id); },
			upload: mocks.uploadFiles,
		};
		uploader.current = value;
		return value;
	} };
});
vi.mock('@/components/MkPostFormInput.vue', async () => {
	const { defineComponent, h, ref } = await import('vue');
	return { default: defineComponent({
		props: { modelValue: String, textLength: Number }, emits: ['update:modelValue'],
		setup(props, { emit, expose }) {
			const input = ref<HTMLTextAreaElement | null>(null);
			expose({ inputElement: input, focus: () => input.value?.focus() });
			return () => h('textarea', { ref: input, value: props.modelValue, 'aria-label': 'Comment editor', onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLTextAreaElement).value) });
		},
	}) };
});
vi.mock('@/components/MkPostFormAttaches.vue', async () => {
	const { defineComponent, h } = await import('vue');
	return { default: defineComponent({
		props: { modelValue: Array, removable: Boolean }, emits: ['detach'],
		setup(props, { emit }) {
			return () => h('div', { 'data-testid': 'attachments', 'data-removable': props.removable }, (props.modelValue as Misskey.entities.DriveFile[]).map(file => h('button', { type: 'button', onClick: () => emit('detach', file.id) }, file.name)));
		},
	}) };
});
vi.mock('@/components/MkButton.vue', async () => {
	const { defineComponent, h } = await import('vue');
	return { default: defineComponent({ props: { disabled: Boolean, type: String, wait: Boolean }, setup: (props, { slots }) => () => h('button', { type: props.type ?? 'button', disabled: props.disabled || props.wait }, slots.default?.()) }) };
});
vi.mock('@/components/MkCommentComposer.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkPostFormTopics.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkPollEditorDialog.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkPoll.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkRedPacket.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkNoteSimple.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkInfo.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkRippleEffect.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkUploaderItems.vue', () => ({ default: { template: '<div/>' } }));

const note = {
	id: 'comment', userId: 'self', user: { id: 'self', host: null },
	replyId: 'parent', renoteId: null, text: 'Original',
	reactions: { '\u2764\ufe0f': 12 }, repliesCount: 3, files: [{ id: 'file' }],
} as unknown as Misskey.entities.Note;

describe('note editing', () => {
	beforeEach(() => {
		vi.resetAllMocks();
	});

	test('fetches the latest content before opening the complete composer', async () => {
		const latest = { ...note, text: 'Changed elsewhere', files: [{ id: 'new-file' }] };
		mocks.apiWithDialog.mockResolvedValue(latest);
		await editNote(note);
		expect(mocks.apiWithDialog).toHaveBeenCalledExactlyOnceWith('notes/show', { noteId: note.id });
		expect(mocks.post).toHaveBeenCalledExactlyOnceWith({ editingNote: latest });
		expect(note.text).toBe('Original');
	});

	test.each([
		['a reply', { replyId: 'parent' }],
		['an ordinary post', { replyId: null }],
		['a channel post', { replyId: null, channelId: 'channel' }],
		['a quote', { replyId: null, renoteId: 'quoted' }],
	] as const)('opens %s with its original identity and relationships', async (_label, overrides) => {
		const original = { ...note, ...overrides };
		mocks.apiWithDialog.mockResolvedValue(original);
		await editNote(original);
		expect(mocks.apiWithDialog).toHaveBeenCalledExactlyOnceWith('notes/show', { noteId: original.id });
		expect(mocks.post).toHaveBeenCalledExactlyOnceWith({ editingNote: original });
		expect(original.repliesCount).toBe(3);
		expect(original.reactions).toEqual({ '\u2764\ufe0f': 12 });
		expect(original.files).toEqual([{ id: 'file' }]);
	});

	test('does not open a stale editor when loading the note fails', async () => {
		mocks.apiWithDialog.mockRejectedValue(new Error('Offline'));
		await editNote(note);
		expect(mocks.post).not.toHaveBeenCalled();
		expect(note.text).toBe('Original');
	});

	test('does not open the editor for a note deleted after its preview was loaded', async () => {
		mocks.apiWithDialog.mockResolvedValue({ ...note, isDeleted: true });
		await editNote(note);
		expect(mocks.post).not.toHaveBeenCalled();
	});

	test('does not offer writes for another author, a remote note or a pure renote', async () => {
		await editNote({ ...note, userId: 'other' });
		await editNote({ ...note, userId: 'other', channelId: 'channel' });
		await editNote({ ...note, user: { ...note.user, host: 'remote.test' } });
		await editNote({ ...note, replyId: null, renoteId: 'quoted', text: null, fileIds: [], files: [], poll: undefined });
		expect(mocks.post).not.toHaveBeenCalled();
		expect(mocks.apiWithDialog).not.toHaveBeenCalled();
	});
});

function attachment(id: string, type = 'image/png'): Misskey.entities.DriveFile {
	return {
		id, name: `${id}.${type === 'image/png' ? 'png' : 'txt'}`, type,
		createdAt: '2026-11-01T00:00:00.000Z', md5: id, size: 1, isSensitive: false,
		blurhash: null, properties: {}, url: `/files/${id}`, thumbnailUrl: null,
		comment: null, folderId: null, folder: null, userId: null, user: null,
	};
}

function composerNote(overrides: Partial<Misskey.entities.Note> = {}): Misskey.entities.Note {
	return {
		...note, createdAt: '2026-11-01T00:00:00.000Z', user: mocks.me as Misskey.entities.UserLite,
		visibility: 'public', localOnly: true, fileIds: [], files: [], reactionAcceptance: 'likeOnly',
		emojis: {}, reactionEmojis: {}, isPublishedReply: false, ...overrides,
	};
}

async function renderComposer(props: { editingNote?: Misskey.entities.Note; reply?: Misskey.entities.Note; initialFiles?: Misskey.entities.DriveFile[] } = {}) {
	const view = render(MkPostForm, {
		props: { ...props, fixed: true, instant: true },
		global: { directives: { tooltip: () => {}, clickAnime: () => {} }, stubs: { I18n: true, MkAvatar: true, MkAcct: true, MkUserName: true, MkEllipsis: true, MkTime: true, MkTip: true } },
	});
	await nextTick();
	await nextTick();
	const input = view.getByRole('textbox', { name: 'Comment editor' });
	const selectSource = async (icon: string) => {
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.attachFile }));
		const menu = mocks.popupMenu.mock.lastCall![0] as { icon?: string; action: () => void | Promise<void> }[];
		await menu.find(item => item.icon === icon)!.action();
		await nextTick();
	};
	return { ...view, input, selectSource };
}

describe('comment attachment limits in the complete composer', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		mocks.api.mockResolvedValue([]);
		mocks.confirm.mockResolvedValue({ canceled: true });
		mocks.uploadFiles.mockImplementation(async () => {
			for (const item of uploader.current!.items.value) item.uploaded = attachment(item.name);
		});
	});
	afterEach(cleanup);

	test('editing a comment keeps the complete editor while filtering uploads to three images', async () => {
		const view = await renderComposer({ editingNote: composerNote() });
		const images = Array.from({ length: 5 }, (_, index) => new File(['image'], `image-${index}.png`, { type: 'image/png' }));
		mocks.chooseFileFromPc.mockResolvedValue([new File(['text'], 'notes.txt', { type: 'text/plain' }), ...images]);
		await view.selectSource('ti ti-upload');
		expect(mocks.chooseFileFromPc).toHaveBeenCalledExactlyOnceWith({ multiple: true, accept: 'image/*' });
		expect(uploader.current!.addFiles).toHaveBeenCalledExactlyOnceWith(images.slice(0, 3));
		expect(view.getByTestId('attachments').getAttribute('data-removable')).toBe('true');
		expect(view.getByRole('button', { name: i18n.ts.attachFile })).toHaveProperty('disabled', true);
	});

	test('a real reply uses single drive selection and counts queued uploads against the three-image limit', async () => {
		const view = await renderComposer({ reply: composerNote({ replyId: null }), initialFiles: [attachment('existing')] });
		mocks.chooseFileFromPc.mockResolvedValue([new File(['image'], 'pending.png', { type: 'image/png' })]);
		await view.selectSource('ti ti-upload');
		mocks.chooseDriveFile.mockResolvedValue([attachment('text', 'text/plain'), attachment('selected'), attachment('extra')]);
		await view.selectSource(navigationIcons.drive);
		expect(mocks.chooseDriveFile).toHaveBeenCalledWith({ multiple: false, signal: expect.any(AbortSignal) });
		expect(view.getByTestId('attachments').textContent).toContain('selected.png');
		expect(view.getByTestId('attachments').textContent).not.toContain('text.txt');
		expect(view.getByTestId('attachments').textContent).not.toContain('extra.png');
		expect(view.getByRole('button', { name: i18n.ts.attachFile })).toHaveProperty('disabled', true);
	});

	test.each(['paste', 'drop'] as const)('%s cannot bypass comment type and attachment limits', async source => {
		const view = await renderComposer({ editingNote: composerNote({ files: [attachment('existing')] }) });
		const images = Array.from({ length: 4 }, (_, index) => new File(['image'], `image-${index}.png`, { type: 'image/png' }));
		const selected = [new File(['text'], 'notes.txt', { type: 'text/plain' }), ...images];
		if (source === 'paste') {
			await fireEvent.paste(view.input, { clipboardData: { items: selected.map(file => ({ kind: 'file', getAsFile: () => file })), getData: () => '' } });
		} else {
			await fireEvent.drop(view.input, { dataTransfer: { files: selected, getData: () => '' } });
		}
		expect(uploader.current!.addFiles).toHaveBeenCalledOnce();
		expect(uploader.current!.addFiles.mock.calls[0][0].map((file: File) => file.type)).toEqual(['image/png', 'image/png']);
		expect(view.getByRole('button', { name: i18n.ts.attachFile })).toHaveProperty('disabled', true);
	});

	test('drive drag and drop filters ordinary files and duplicate images', async () => {
		const view = await renderComposer({ editingNote: composerNote({ files: [attachment('existing')] }) });
		const selected = [attachment('existing'), attachment('text', 'text/plain'), attachment('one'), attachment('one'), attachment('two'), attachment('extra')];
		await fireEvent.drop(view.input, { dataTransfer: { files: [], getData: (type: string) => type === 'misskey/drivefiles' ? JSON.stringify(selected) : '' } });
		expect(view.getByTestId('attachments').textContent).toBe('existing.pngone.pngtwo.png');
		expect(view.getByRole('button', { name: i18n.ts.attachFile })).toHaveProperty('disabled', true);
	});

	test('completing queued uploads saves the three images without losing reserved attachment slots', async () => {
		const current = composerNote({ files: [attachment('existing')], fileIds: ['existing'] });
		const view = await renderComposer({ editingNote: current });
		mocks.chooseFileFromPc.mockResolvedValue(Array.from({ length: 4 }, (_, index) => new File(['image'], `image-${index}.png`, { type: 'image/png' })));
		await view.selectSource('ti ti-upload');
		await fireEvent.update(view.input, 'Updated with images');
		mocks.apiWithDialog.mockResolvedValue({ ...current, text: 'Updated with images' });
		await fireEvent.click(view.getByTestId('post-form-submit'));
		await waitFor(() => expect(mocks.apiWithDialog).toHaveBeenCalledWith('notes/update', expect.objectContaining({ fileIds: ['existing', 'image-0.png', 'image-1.png'] })));
		expect(mocks.uploadFiles).toHaveBeenCalledOnce();
		expect(uploader.current!.items.value).toHaveLength(0);
	});

	test('legacy comment attachments can be retained without increasing the new selection limit', async () => {
		const files = Array.from({ length: 5 }, (_, index) => attachment(`existing-${index}`));
		const current = composerNote({ files, fileIds: files.map(file => file.id) });
		const view = await renderComposer({ editingNote: current });
		await fireEvent.update(view.input, 'Updated comment');
		const submit = view.getByTestId('post-form-submit');
		expect(submit).toHaveProperty('disabled', false);
		await fireEvent.click(view.getByRole('button', { name: 'existing-0.png' }));
		expect(view.getByRole('button', { name: i18n.ts.attachFile })).toHaveProperty('disabled', true);
		mocks.apiWithDialog.mockResolvedValue({ ...current, text: 'Updated comment', files: files.slice(1) });
		await fireEvent.click(submit);
		await waitFor(() => expect(mocks.apiWithDialog).toHaveBeenCalledWith('notes/update', expect.objectContaining({ noteId: current.id, text: 'Updated comment', fileIds: files.slice(1).map(file => file.id) })));
		expect(mocks.apiWithDialog.mock.calls[0][1]).not.toHaveProperty('publishReply');
		expect(mocks.uploadFiles).not.toHaveBeenCalled();
	});

	test('ordinary posts retain sixteen attachments and multiple drive selection', async () => {
		const view = await renderComposer({ editingNote: composerNote({ replyId: null }) });
		const files = Array.from({ length: 18 }, (_, index) => attachment(`file-${index}`, 'text/plain'));
		mocks.chooseDriveFile.mockResolvedValue(files);
		await view.selectSource(navigationIcons.drive);
		expect(mocks.chooseDriveFile).toHaveBeenCalledWith({ multiple: true, signal: expect.any(AbortSignal) });
		expect(view.getByTestId('attachments').children).toHaveLength(16);
		expect(view.getByTestId('attachments').getAttribute('data-removable')).toBe('false');
	});

	test('the author can change only the comment settings of a published root', async () => {
		const current = composerNote({ replyId: null, commentPolicy: 'everyone', commentMinFollowDays: 0 });
		const view = await renderComposer({ editingNote: current });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.other }));
		const menu = mocks.popupMenu.mock.lastCall![0] as { text?: string; action: () => Promise<void> }[];
		mocks.form.mockResolvedValue({ result: { commentPolicy: 'followers', commentMinFollowDays: 365 } });
		await menu.find(item => item.text === i18n.ts._commentPolicy.title)!.action();
		mocks.apiWithDialog.mockResolvedValue({ ...current, commentPolicy: 'followers', commentMinFollowDays: 365 });
		await fireEvent.click(view.getByTestId('post-form-submit'));
		await waitFor(() => expect(mocks.apiWithDialog).toHaveBeenCalledWith('notes/update', expect.objectContaining({ noteId: current.id, commentPolicy: 'followers', commentMinFollowDays: 365 })));
	});

	test('editing an existing reply does not expose a thread policy or send one to the server', async () => {
		const current = composerNote({ commentPolicy: 'closed', commentMinFollowDays: 0 });
		const view = await renderComposer({ editingNote: current });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.other }));
		const menu = mocks.popupMenu.mock.lastCall![0] as { text?: string }[];
		expect(menu.some(item => item.text === i18n.ts._commentPolicy.title)).toBe(false);
		await fireEvent.update(view.input, 'Correcting an earlier comment');
		mocks.apiWithDialog.mockResolvedValue(current);
		await fireEvent.click(view.getByTestId('post-form-submit'));
		await waitFor(() => expect(mocks.apiWithDialog).toHaveBeenCalled());
		expect(mocks.apiWithDialog.mock.calls[0][1]).not.toHaveProperty('commentPolicy');
	});
});
